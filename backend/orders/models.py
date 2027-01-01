import secrets
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q
from django.utils import timezone

from accounts.validators import indian_mobile_validator, indian_pin_validator


def generate_order_number():
    date_part = timezone.now().strftime('%Y%m%d')
    rand_part = secrets.token_hex(3).upper()
    return f'FM-{date_part}-{rand_part}'


class Order(models.Model):
    """Single-farmer, single-product agricultural order (listed or negotiated price)."""

    class Source(models.TextChoices):
        LISTED_PRICE = 'LISTED_PRICE', 'Listed Price'
        NEGOTIATED_PRICE = 'NEGOTIATED_PRICE', 'Negotiated Price'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        ACCEPTED = 'ACCEPTED', 'Accepted'
        REJECTED = 'REJECTED', 'Rejected'
        PACKING = 'PACKING', 'Packing'
        SHIPPED = 'SHIPPED', 'Shipped'
        DELIVERED = 'DELIVERED', 'Delivered'
        CANCELLED = 'CANCELLED', 'Cancelled'

    class PaymentStatus(models.TextChoices):
        UNPAID = 'UNPAID', 'Unpaid / Pending'

    TERMINAL_STATUSES = [Status.REJECTED, Status.CANCELLED, Status.DELIVERED]
    ALLOWED_TRANSITIONS = {
        Status.PENDING: {Status.ACCEPTED, Status.REJECTED, Status.CANCELLED},
        Status.ACCEPTED: {Status.PACKING},
        Status.PACKING: {Status.SHIPPED},
        Status.SHIPPED: {Status.DELIVERED},
        Status.REJECTED: set(),
        Status.CANCELLED: set(),
        Status.DELIVERED: set(),
    }

    order_number = models.CharField(max_length=32, unique=True, default=generate_order_number)

    consumer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='consumer_orders',
    )
    farmer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='farmer_orders',
    )
    product = models.ForeignKey(
        'products.Product',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='orders',
    )
    # OneToOne enforces at DB level that one agreed negotiation cannot spawn duplicate orders
    negotiation = models.OneToOneField(
        'negotiations.Negotiation',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='order',
    )

    # Immutable snapshots preserving historical order accuracy
    product_name_snapshot = models.CharField(max_length=150)
    category_name_snapshot = models.CharField(max_length=100, blank=True, default='')
    unit_snapshot = models.CharField(max_length=20, default='KG')
    unit_label_snapshot = models.CharField(max_length=30, default='kg')

    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )

    order_source = models.CharField(max_length=25, choices=Source.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNPAID,
    )

    # Delivery address & contact snapshot
    delivery_recipient_name = models.CharField(max_length=150)
    delivery_phone = models.CharField(max_length=10, validators=[indian_mobile_validator])
    delivery_address = models.TextField(max_length=400)
    delivery_city = models.CharField(max_length=120)
    delivery_district = models.CharField(max_length=120, blank=True, default='')
    delivery_state = models.CharField(max_length=120)
    delivery_pin_code = models.CharField(max_length=6, validators=[indian_pin_validator])

    consumer_notes = models.TextField(max_length=500, blank=True, default='')
    status_reason = models.TextField(max_length=500, blank=True, default='')

    # Idempotency guards preventing double stock deduction or double restoration
    stock_deducted = models.BooleanField(default=False)
    stock_restored = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    accepted_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'orders_order'
        verbose_name = 'Order'
        verbose_name_plural = 'Orders'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['consumer', 'status'], name='ord_consumer_status_idx'),
            models.Index(fields=['farmer', 'status'], name='ord_farmer_status_idx'),
            models.Index(fields=['order_number'], name='ord_number_idx'),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0), name='ord_positive_qty'),
            models.CheckConstraint(condition=Q(unit_price__gt=0), name='ord_positive_unit_price'),
            models.CheckConstraint(condition=Q(total_amount__gt=0), name='ord_positive_total'),
            models.CheckConstraint(
                condition=Q(order_source__in=['LISTED_PRICE', 'NEGOTIATED_PRICE']),
                name='ord_valid_source',
            ),
            models.CheckConstraint(
                condition=Q(
                    status__in=[
                        'PENDING',
                        'ACCEPTED',
                        'REJECTED',
                        'PACKING',
                        'SHIPPED',
                        'DELIVERED',
                        'CANCELLED',
                    ]
                ),
                name='ord_valid_status',
            ),
            models.CheckConstraint(
                condition=Q(payment_status__in=['UNPAID']),
                name='ord_valid_payment_status',
            ),
        ]

    def __str__(self):
        return f'{self.order_number} ({self.status})'


class OrderStatusHistory(models.Model):
    """Immutable chronological audit log for every order status change."""

    class ActorRole(models.TextChoices):
        CONSUMER = 'CONSUMER', 'Consumer'
        FARMER = 'FARMER', 'Farmer'
        SYSTEM = 'SYSTEM', 'System'

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='history')
    previous_status = models.CharField(max_length=20, blank=True, default='')
    new_status = models.CharField(max_length=20)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='order_actions',
    )
    actor_role = models.CharField(max_length=20, choices=ActorRole.choices)
    reason = models.TextField(max_length=500, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'orders_status_history'
        verbose_name = 'Order Status History'
        verbose_name_plural = 'Order Status Histories'
        ordering = ['created_at', 'id']

    def __str__(self):
        return f'{self.order.order_number}: {self.previous_status} -> {self.new_status}'


class OrderNotification(models.Model):
    """In-app notifications for order lifecycle events (separate to preserve Phase 6 alerts)."""

    class EventType(models.TextChoices):
        NEW_ORDER = 'NEW_ORDER', 'New Order Received'
        ORDER_ACCEPTED = 'ORDER_ACCEPTED', 'Order Accepted'
        ORDER_REJECTED = 'ORDER_REJECTED', 'Order Rejected'
        ORDER_CANCELLED = 'ORDER_CANCELLED', 'Order Cancelled'
        ORDER_PACKING = 'ORDER_PACKING', 'Order Packing'
        ORDER_SHIPPED = 'ORDER_SHIPPED', 'Order Shipped'
        ORDER_DELIVERED = 'ORDER_DELIVERED', 'Order Delivered'

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='order_notifications',
    )
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    event_type = models.CharField(max_length=30, choices=EventType.choices)
    title = models.CharField(max_length=150)
    message = models.TextField(max_length=400)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'orders_notification'
        verbose_name = 'Order Notification'
        verbose_name_plural = 'Order Notifications'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['recipient', 'is_read'], name='ord_notif_recip_read_idx'),
        ]

    def __str__(self):
        return f'OrderNotif #{self.id} -> User #{self.recipient_id} ({self.event_type})'
