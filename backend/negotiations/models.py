from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q


class Negotiation(models.Model):
    """Stores a price negotiation thread between a Consumer and a Farmer for a Product."""

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        COUNTEROFFER = 'COUNTEROFFER', 'Counteroffer Received'
        REVISED = 'REVISED', 'Revised Offer'
        AGREED = 'AGREED', 'Agreed'
        REJECTED = 'REJECTED', 'Rejected'
        WITHDRAWN = 'WITHDRAWN', 'Withdrawn'
        EXPIRED = 'EXPIRED', 'Expired'

    class Party(models.TextChoices):
        CONSUMER = 'CONSUMER', 'Consumer'
        FARMER = 'FARMER', 'Farmer'

    ACTIVE_STATUSES = [Status.PENDING, Status.COUNTEROFFER, Status.REVISED]
    CLOSED_STATUSES = [Status.AGREED, Status.REJECTED, Status.WITHDRAWN, Status.EXPIRED]

    # SET_NULL preserves agreed price & full history if the product is later deleted
    product = models.ForeignKey(
        'products.Product',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='negotiations',
    )
    consumer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='consumer_negotiations',
    )
    farmer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='farmer_negotiations',
    )

    # Immutable snapshots so records remain meaningful after product edits/deletions
    product_name_snapshot = models.CharField(max_length=150)
    category_name_snapshot = models.CharField(max_length=100, blank=True, default='')
    unit_snapshot = models.CharField(max_length=20, default='KG')
    unit_label_snapshot = models.CharField(max_length=30, default='kg')

    original_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    current_offered_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    requested_quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    agreed_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0.01'))],
    )

    last_offered_by = models.CharField(
        max_length=20,
        choices=Party.choices,
        default=Party.CONSUMER,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
    )
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'negotiations_negotiation'
        verbose_name = 'Negotiation'
        verbose_name_plural = 'Negotiations'
        ordering = ['-updated_at', '-id']
        indexes = [
            models.Index(fields=['consumer', 'status'], name='neg_consumer_status_idx'),
            models.Index(fields=['farmer', 'status'], name='neg_farmer_status_idx'),
            models.Index(fields=['expires_at'], name='neg_expires_at_idx'),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=['consumer', 'product'],
                condition=Q(status__in=['PENDING', 'COUNTEROFFER', 'REVISED'])
                & Q(product__isnull=False),
                name='uniq_active_neg_consumer_prod',
            ),
            models.CheckConstraint(
                condition=Q(original_price__gt=0),
                name='neg_positive_original_price',
            ),
            models.CheckConstraint(
                condition=Q(current_offered_price__gt=0),
                name='neg_positive_current_price',
            ),
            models.CheckConstraint(
                condition=Q(requested_quantity__gt=0),
                name='neg_positive_requested_qty',
            ),
            models.CheckConstraint(
                condition=Q(agreed_price__isnull=True) | Q(agreed_price__gt=0),
                name='neg_positive_agreed_price',
            ),
        ]

    @property
    def is_active(self):
        return self.status in self.ACTIVE_STATUSES

    @property
    def estimated_total(self):
        effective = self.agreed_price if self.agreed_price is not None else self.current_offered_price
        return (effective * self.requested_quantity).quantize(Decimal('0.01'))

    def __str__(self):
        return f'Negotiation #{self.id} — {self.product_name_snapshot} ({self.status})'


class NegotiationHistory(models.Model):
    """Chronological immutable audit log of every action in a negotiation."""

    class SenderRole(models.TextChoices):
        CONSUMER = 'CONSUMER', 'Consumer'
        FARMER = 'FARMER', 'Farmer'
        SYSTEM = 'SYSTEM', 'System'

    class Action(models.TextChoices):
        CREATED = 'CREATED', 'Offer Submitted'
        COUNTEROFFERED = 'COUNTEROFFERED', 'Counteroffer Sent'
        REVISED = 'REVISED', 'Revised Offer Sent'
        ACCEPTED = 'ACCEPTED', 'Offer Accepted'
        REJECTED = 'REJECTED', 'Offer Rejected'
        WITHDRAWN = 'WITHDRAWN', 'Negotiation Withdrawn'
        EXPIRED = 'EXPIRED', 'Negotiation Expired'

    negotiation = models.ForeignKey(
        Negotiation,
        on_delete=models.CASCADE,
        related_name='history',
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='negotiation_actions',
    )
    sender_role = models.CharField(max_length=20, choices=SenderRole.choices)
    action = models.CharField(max_length=20, choices=Action.choices)
    offered_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.DecimalField(max_digits=10, decimal_places=2)
    message = models.TextField(max_length=500, blank=True, default='')
    previous_status = models.CharField(max_length=20, blank=True, default='')
    new_status = models.CharField(max_length=20)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'negotiations_history'
        verbose_name = 'Negotiation History'
        verbose_name_plural = 'Negotiation Histories'
        ordering = ['created_at', 'id']

    def __str__(self):
        return f'History #{self.id} for Negotiation #{self.negotiation_id} ({self.action})'


class NegotiationNotification(models.Model):
    """In-app notifications for negotiation lifecycle events."""

    class EventType(models.TextChoices):
        NEW_OFFER = 'NEW_OFFER', 'New Negotiation Request'
        OFFER_ACCEPTED = 'OFFER_ACCEPTED', 'Offer Accepted'
        OFFER_REJECTED = 'OFFER_REJECTED', 'Offer Rejected'
        COUNTEROFFER = 'COUNTEROFFER', 'Counteroffer Received'
        REVISED_OFFER = 'REVISED_OFFER', 'Revised Offer Received'
        WITHDRAWN = 'WITHDRAWN', 'Negotiation Withdrawn'
        AGREED = 'AGREED', 'Negotiation Agreed'
        EXPIRED = 'EXPIRED', 'Negotiation Expired'

    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='negotiation_notifications',
    )
    negotiation = models.ForeignKey(
        Negotiation,
        on_delete=models.CASCADE,
        related_name='notifications',
    )
    event_type = models.CharField(max_length=30, choices=EventType.choices)
    title = models.CharField(max_length=150)
    message = models.TextField(max_length=400)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'negotiations_notification'
        verbose_name = 'Negotiation Notification'
        verbose_name_plural = 'Negotiation Notifications'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['recipient', 'is_read'], name='neg_notif_recip_read_idx'),
        ]

    def __str__(self):
        return f'Notification #{self.id} -> User #{self.recipient_id} ({self.event_type})'
