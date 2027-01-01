from decimal import Decimal

from django.core.paginator import Paginator
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from accounts.permissions import IsConsumer, IsFarmer
from negotiations.models import Negotiation
from products.models import Product

from .models import Order, OrderNotification, OrderStatusHistory, generate_order_number
from .permissions import IsOrderParticipant
from .serializers import (
    OrderCreateSerializer,
    OrderDetailSerializer,
    OrderFulfillmentStatusSerializer,
    OrderListSerializer,
    OrderNotificationSerializer,
    OrderReasonSerializer,
    OrderStatusHistorySerializer,
)


def _display_name(user):
    profile = getattr(user, 'profile', None)
    return profile.full_name if profile else user.get_full_name()


def _base_order_qs():
    return Order.objects.select_related(
        'product',
        'product__category',
        'negotiation',
        'consumer',
        'consumer__profile',
        'farmer',
        'farmer__profile',
        'farmer__farmer_profile',
    ).prefetch_related('history', 'history__actor', 'history__actor__profile')


def _notify(recipient, order, event_type, title, message):
    return OrderNotification.objects.create(
        recipient=recipient,
        order=order,
        event_type=event_type,
        title=title[:150],
        message=message[:400],
    )


def _create_unique_order_number():
    for _ in range(5):
        candidate = generate_order_number()
        if not Order.objects.filter(order_number=candidate).exists():
            return candidate
    return generate_order_number()


def _restore_stock_once(order):
    """Restore deducted stock atomically and idempotently on reject/cancel of PENDING order."""
    if not order.stock_deducted or order.stock_restored:
        return
    if order.product_id:
        product = Product.objects.select_for_update(of=('self',)).filter(pk=order.product_id).first()
        if product:
            product.available_quantity = product.available_quantity + order.quantity
            product.save(update_fields=['available_quantity', 'updated_at'])
    order.stock_restored = True


def _apply_list_filters(request, qs):
    params = request.query_params
    errors = {}

    q = (params.get('q') or '').strip()
    if len(q) > 100:
        errors['q'] = ['Search query cannot exceed 100 characters.']
    elif q:
        qs = qs.filter(
            Q(order_number__icontains=q)
            | Q(product_name_snapshot__icontains=q)
            | Q(consumer__profile__full_name__icontains=q)
            | Q(farmer__profile__full_name__icontains=q)
        )

    st = (params.get('status') or '').strip().upper()
    if st and st != 'ALL':
        valid_statuses = {c[0] for c in Order.Status.choices}
        if st not in valid_statuses:
            errors['status'] = ['Invalid order status filter.']
        else:
            qs = qs.filter(status=st)

    sort = (params.get('sort') or 'newest').strip()
    if sort == 'newest':
        qs = qs.order_by('-created_at', '-id')
    elif sort == 'oldest':
        qs = qs.order_by('created_at', 'id')
    else:
        errors['sort'] = ['Sort must be newest or oldest.']

    page_raw = (params.get('page') or '1').strip()
    page_size_raw = (params.get('page_size') or '10').strip()
    page_num = int(page_raw) if page_raw.isdigit() and int(page_raw) >= 1 else None
    page_size = int(page_size_raw) if page_size_raw.isdigit() and 1 <= int(page_size_raw) <= 50 else None
    if page_num is None:
        errors['page'] = ['Page must be a positive integer.']
    if page_size is None:
        errors['page_size'] = ['page_size must be between 1 and 50.']

    if errors:
        return None, Response(errors, status=status.HTTP_400_BAD_REQUEST)

    paginator = Paginator(qs, page_size)
    page_obj = paginator.page(paginator.num_pages) if (page_num > paginator.num_pages and paginator.count > 0) else paginator.get_page(page_num)
    return {
        'count': paginator.count,
        'page': page_obj.number,
        'page_size': page_size,
        'total_pages': paginator.num_pages if paginator.count > 0 else 0,
        'has_next': page_obj.has_next(),
        'has_previous': page_obj.has_previous(),
        'orders': OrderListSerializer(page_obj.object_list, many=True).data,
    }, None


class OrderCreateView(APIView):
    """POST /api/orders/ — Consumer places a listed-price or negotiated-price order."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data

        negotiation_id = vd.get('negotiation_id')

        with transaction.atomic():
            negotiation = None
            if negotiation_id is not None:
                negotiation = (
                    Negotiation.objects.select_for_update(of=('self',))
                    .select_related('consumer', 'farmer')
                    .filter(pk=negotiation_id, consumer=request.user)
                    .first()
                )
                if not negotiation:
                    return Response(
                        {'negotiation_id': ['Negotiation not found or does not belong to your account.']},
                        status=status.HTTP_404_NOT_FOUND,
                    )
                if negotiation.status != Negotiation.Status.AGREED or negotiation.agreed_price is None:
                    return Response(
                        {'negotiation_id': ['Only agreed negotiations can be converted into an order.']},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if Order.objects.filter(negotiation=negotiation).exists():
                    return Response(
                        {'detail': 'An order has already been placed for this agreed negotiation.'},
                        status=status.HTTP_409_CONFLICT,
                    )
                if not negotiation.product_id:
                    return Response(
                        {'detail': 'The product linked to this negotiation is no longer available.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                target_product_id = negotiation.product_id
                quantity = negotiation.requested_quantity
                unit_price = negotiation.agreed_price
                order_source = Order.Source.NEGOTIATED_PRICE
            else:
                target_product_id = vd['product_id']
                quantity = vd['quantity']
                order_source = Order.Source.LISTED_PRICE
                unit_price = None

            product = (
                Product.objects.select_for_update(of=('self',))
                .select_related('category', 'farmer', 'farmer__profile')
                .filter(pk=target_product_id)
                .first()
            )
            if (
                not product
                or not product.is_active
                or not product.category.is_active
                or not product.farmer.is_active
                or getattr(getattr(product.farmer, 'profile', None), 'role', None) != UserProfile.Role.FARMER
            ):
                return Response(
                    {'detail': 'This product is currently unavailable for ordering.'},
                    status=status.HTTP_404_NOT_FOUND,
                )

            if negotiation and product.farmer_id != negotiation.farmer_id:
                return Response(
                    {'detail': 'Product ownership does not match the agreed negotiation.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if product.farmer_id == request.user.id:
                return Response(
                    {'detail': 'Farmers cannot place orders on their own products.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if product.available_quantity <= Decimal('0'):
                return Response(
                    {'quantity': ['This product is currently out of stock.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if quantity > product.available_quantity:
                return Response(
                    {
                        'quantity': [
                            f'Insufficient stock. Only {product.available_quantity} {product.get_unit_display()} available.'
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Always compute unit_price and total_amount server-side using Decimal
            if order_source == Order.Source.LISTED_PRICE:
                unit_price = product.price_per_unit
            total_amount = (quantity * unit_price).quantize(Decimal('0.01'))

            # Atomic stock reservation / deduction
            product.available_quantity = product.available_quantity - quantity
            product.save(update_fields=['available_quantity', 'updated_at'])

            try:
                order = Order.objects.create(
                    order_number=_create_unique_order_number(),
                    consumer=request.user,
                    farmer=product.farmer,
                    product=product,
                    negotiation=negotiation,
                    product_name_snapshot=product.name,
                    category_name_snapshot=product.category.name,
                    unit_snapshot=product.unit,
                    unit_label_snapshot=product.get_unit_display(),
                    quantity=quantity,
                    unit_price=unit_price,
                    total_amount=total_amount,
                    order_source=order_source,
                    status=Order.Status.PENDING,
                    payment_status=Order.PaymentStatus.UNPAID,
                    delivery_recipient_name=vd['delivery_recipient_name'],
                    delivery_phone=vd['delivery_phone'],
                    delivery_address=vd['delivery_address'],
                    delivery_city=vd['delivery_city'],
                    delivery_district=vd.get('delivery_district', ''),
                    delivery_state=vd['delivery_state'],
                    delivery_pin_code=vd['delivery_pin_code'],
                    consumer_notes=vd.get('consumer_notes', ''),
                    stock_deducted=True,
                    stock_restored=False,
                )
            except IntegrityError:
                return Response(
                    {'detail': 'An order has already been placed for this agreed negotiation.'},
                    status=status.HTTP_409_CONFLICT,
                )

            OrderStatusHistory.objects.create(
                order=order,
                previous_status='',
                new_status=Order.Status.PENDING,
                actor=request.user,
                actor_role=OrderStatusHistory.ActorRole.CONSUMER,
                reason=vd.get('consumer_notes', ''),
            )

            _notify(
                recipient=product.farmer,
                order=order,
                event_type=OrderNotification.EventType.NEW_ORDER,
                title=f'New Order {order.order_number}',
                message=(
                    f'{_display_name(request.user)} placed a {order.get_order_source_display().lower()} '
                    f'order for {order.quantity} {order.unit_label_snapshot} of {order.product_name_snapshot} '
                    f'(Total: ₹{order.total_amount}).'
                ),
            )

        loaded = _base_order_qs().get(pk=order.pk)
        return Response(
            {
                'message': f'Order {order.order_number} placed successfully!',
                'order': OrderDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ConsumerOrderListView(APIView):
    """GET /api/orders/consumer/ — List authenticated consumer's orders."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def get(self, request):
        data, err = _apply_list_filters(request, _base_order_qs().filter(consumer=request.user))
        if err:
            return err
        return Response(data, status=status.HTTP_200_OK)


class FarmerOrderListView(APIView):
    """GET /api/orders/farmer/ — List incoming orders for authenticated farmer."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        data, err = _apply_list_filters(request, _base_order_qs().filter(farmer=request.user))
        if err:
            return err
        return Response(data, status=status.HTTP_200_OK)


class FarmerOrderSummaryView(APIView):
    """GET /api/orders/farmer/summary/ — All 8 status KPI counts for Farmer Dashboard."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        qs = Order.objects.filter(farmer=request.user)
        return Response(
            {
                'stats': {
                    'total': qs.count(),
                    'pending': qs.filter(status=Order.Status.PENDING).count(),
                    'accepted': qs.filter(status=Order.Status.ACCEPTED).count(),
                    'packing': qs.filter(status=Order.Status.PACKING).count(),
                    'shipped': qs.filter(status=Order.Status.SHIPPED).count(),
                    'delivered': qs.filter(status=Order.Status.DELIVERED).count(),
                    'rejected': qs.filter(status=Order.Status.REJECTED).count(),
                    'cancelled': qs.filter(status=Order.Status.CANCELLED).count(),
                }
            },
            status=status.HTTP_200_OK,
        )


class OrderDetailView(APIView):
    """GET /api/orders/<pk>/ — Order details (participants only)."""

    permission_classes = [IsAuthenticated, IsOrderParticipant]

    def get(self, request, pk):
        order = get_object_or_404(
            _base_order_qs().filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        self.check_object_permissions(request, order)
        return Response(
            {'order': OrderDetailSerializer(order, context={'request': request}).data},
            status=status.HTTP_200_OK,
        )


class OrderHistoryView(APIView):
    """GET /api/orders/<pk>/history/ — Chronological status history (participants only)."""

    permission_classes = [IsAuthenticated, IsOrderParticipant]

    def get(self, request, pk):
        order = get_object_or_404(
            Order.objects.filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        self.check_object_permissions(request, order)
        history = order.history.select_related('actor', 'actor__profile').all()
        return Response(
            {
                'order_id': order.id,
                'order_number': order.order_number,
                'history': OrderStatusHistorySerializer(history, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderConfirmationView(APIView):
    """GET /api/orders/<pk>/confirmation/ — Printable confirmation/invoice data (participants only)."""

    permission_classes = [IsAuthenticated, IsOrderParticipant]

    def get(self, request, pk):
        order = get_object_or_404(
            _base_order_qs().filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        self.check_object_permissions(request, order)
        return Response(
            {'confirmation': OrderDetailSerializer(order, context={'request': request}).data},
            status=status.HTTP_200_OK,
        )


class OrderAcceptView(APIView):
    """POST /api/orders/<pk>/accept/ — Farmer accepts a PENDING order (no duplicate stock deduction)."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def post(self, request, pk):
        serializer = OrderReasonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get('reason', '')

        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update(of=('self',)).select_related('consumer', 'farmer'),
                pk=pk,
                farmer=request.user,
            )
            if order.status != Order.Status.PENDING:
                return Response(
                    {'detail': f'Cannot accept an order with status "{order.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev = order.status
            order.status = Order.Status.ACCEPTED
            order.accepted_at = timezone.now()
            order.save(update_fields=['status', 'accepted_at', 'updated_at'])

            OrderStatusHistory.objects.create(
                order=order,
                previous_status=prev,
                new_status=Order.Status.ACCEPTED,
                actor=request.user,
                actor_role=OrderStatusHistory.ActorRole.FARMER,
                reason=reason,
            )

            _notify(
                recipient=order.consumer,
                order=order,
                event_type=OrderNotification.EventType.ORDER_ACCEPTED,
                title=f'Order Accepted — {order.order_number}',
                message=f'{_display_name(request.user)} accepted your order for {order.product_name_snapshot}.',
            )

        loaded = _base_order_qs().get(pk=pk)
        return Response(
            {
                'message': f'Order {order.order_number} accepted.',
                'order': OrderDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderRejectView(APIView):
    """POST /api/orders/<pk>/reject/ — Farmer rejects a PENDING order and restores stock."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def post(self, request, pk):
        serializer = OrderReasonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get('reason', '')

        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update(of=('self',)).select_related('consumer', 'farmer'),
                pk=pk,
                farmer=request.user,
            )
            if order.status != Order.Status.PENDING:
                return Response(
                    {'detail': f'Cannot reject an order with status "{order.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev = order.status
            _restore_stock_once(order)
            order.status = Order.Status.REJECTED
            order.status_reason = reason
            order.save(update_fields=['status', 'status_reason', 'stock_restored', 'updated_at'])

            OrderStatusHistory.objects.create(
                order=order,
                previous_status=prev,
                new_status=Order.Status.REJECTED,
                actor=request.user,
                actor_role=OrderStatusHistory.ActorRole.FARMER,
                reason=reason,
            )

            _notify(
                recipient=order.consumer,
                order=order,
                event_type=OrderNotification.EventType.ORDER_REJECTED,
                title=f'Order Rejected — {order.order_number}',
                message=(
                    f'{_display_name(request.user)} rejected your order for {order.product_name_snapshot}.'
                    + (f' Reason: {reason}' if reason else '')
                ),
            )

        loaded = _base_order_qs().get(pk=pk)
        return Response(
            {
                'message': f'Order {order.order_number} rejected and stock restored.',
                'order': OrderDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderCancelView(APIView):
    """POST /api/orders/<pk>/cancel/ — Consumer cancels their own PENDING order and restores stock."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def post(self, request, pk):
        serializer = OrderReasonSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reason = serializer.validated_data.get('reason', '')

        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update(of=('self',)).select_related('consumer', 'farmer'),
                pk=pk,
                consumer=request.user,
            )
            if order.status != Order.Status.PENDING:
                return Response(
                    {'detail': f'Only pending orders can be cancelled. Current status: "{order.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev = order.status
            _restore_stock_once(order)
            order.status = Order.Status.CANCELLED
            order.status_reason = reason
            order.save(update_fields=['status', 'status_reason', 'stock_restored', 'updated_at'])

            OrderStatusHistory.objects.create(
                order=order,
                previous_status=prev,
                new_status=Order.Status.CANCELLED,
                actor=request.user,
                actor_role=OrderStatusHistory.ActorRole.CONSUMER,
                reason=reason,
            )

            _notify(
                recipient=order.farmer,
                order=order,
                event_type=OrderNotification.EventType.ORDER_CANCELLED,
                title=f'Order Cancelled — {order.order_number}',
                message=(
                    f'{_display_name(request.user)} cancelled order {order.order_number} '
                    f'for {order.product_name_snapshot}. Stock has been restored.'
                ),
            )

        loaded = _base_order_qs().get(pk=pk)
        return Response(
            {
                'message': f'Order {order.order_number} cancelled and stock restored.',
                'order': OrderDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderFulfillmentStatusView(APIView):
    """POST /api/orders/<pk>/status/ — Farmer advances ACCEPTED -> PACKING -> SHIPPED -> DELIVERED."""

    permission_classes = [IsAuthenticated, IsFarmer]

    EVENT_MAP = {
        Order.Status.PACKING: (OrderNotification.EventType.ORDER_PACKING, 'Order Packing', 'is now being packed.'),
        Order.Status.SHIPPED: (OrderNotification.EventType.ORDER_SHIPPED, 'Order Shipped', 'has been shipped.'),
        Order.Status.DELIVERED: (OrderNotification.EventType.ORDER_DELIVERED, 'Order Delivered', 'has been delivered.'),
    }

    def post(self, request, pk):
        serializer = OrderFulfillmentStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data['status']
        reason = serializer.validated_data.get('reason', '')

        with transaction.atomic():
            order = get_object_or_404(
                Order.objects.select_for_update(of=('self',)).select_related('consumer', 'farmer'),
                pk=pk,
                farmer=request.user,
            )
            allowed = Order.ALLOWED_TRANSITIONS.get(order.status, set())
            if target not in allowed:
                return Response(
                    {
                        'detail': (
                            f'Invalid status transition from "{order.get_status_display()}" '
                            f'to "{Order.Status(target).label}".'
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev = order.status
            order.status = target
            update_fields = ['status', 'updated_at']
            if target == Order.Status.DELIVERED:
                order.delivered_at = timezone.now()
                update_fields.append('delivered_at')
            order.save(update_fields=update_fields)

            OrderStatusHistory.objects.create(
                order=order,
                previous_status=prev,
                new_status=target,
                actor=request.user,
                actor_role=OrderStatusHistory.ActorRole.FARMER,
                reason=reason,
            )

            ev_type, title_prefix, phrase = self.EVENT_MAP[target]
            _notify(
                recipient=order.consumer,
                order=order,
                event_type=ev_type,
                title=f'{title_prefix} — {order.order_number}',
                message=f'Your order {order.order_number} for {order.product_name_snapshot} {phrase}',
            )

        loaded = _base_order_qs().get(pk=pk)
        return Response(
            {
                'message': f'Order {order.order_number} updated to {order.get_status_display()}.',
                'order': OrderDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderNotificationListView(APIView):
    """GET /api/orders/notifications/ — List user's order notifications."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = OrderNotification.objects.filter(recipient=request.user).select_related('order')
        unread_count = qs.filter(is_read=False).count()
        return Response(
            {
                'unread_count': unread_count,
                'count': qs.count(),
                'notifications': OrderNotificationSerializer(qs[:50], many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderNotificationMarkReadView(APIView):
    """POST /api/orders/notifications/<pk>/read/ — Mark one order notification read."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notif = get_object_or_404(
            OrderNotification.objects.filter(recipient=request.user),
            pk=pk,
        )
        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=['is_read'])
        unread_count = OrderNotification.objects.filter(recipient=request.user, is_read=False).count()
        return Response(
            {
                'message': 'Notification marked as read.',
                'unread_count': unread_count,
                'notification': OrderNotificationSerializer(notif).data,
            },
            status=status.HTTP_200_OK,
        )


class OrderNotificationMarkAllReadView(APIView):
    """POST /api/orders/notifications/read-all/ — Mark all order notifications read."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated = OrderNotification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response(
            {
                'message': 'All order notifications marked as read.',
                'updated_count': updated,
                'unread_count': 0,
            },
            status=status.HTTP_200_OK,
        )
