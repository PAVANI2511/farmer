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
from products.models import Product

from .models import Negotiation, NegotiationHistory, NegotiationNotification
from .permissions import IsNegotiationParticipant
from .serializers import (
    NegotiationCreateSerializer,
    NegotiationDetailSerializer,
    NegotiationHistorySerializer,
    NegotiationListSerializer,
    NegotiationMessageActionSerializer,
    NegotiationNotificationSerializer,
    NegotiationOfferActionSerializer,
)
from .services import (
    create_notification,
    expire_negotiation_if_needed,
    get_expiry_timestamp,
)


def _base_negotiation_qs():
    return Negotiation.objects.select_related(
        'product',
        'product__category',
        'consumer',
        'consumer__profile',
        'farmer',
        'farmer__profile',
        'farmer__farmer_profile',
    ).prefetch_related('history', 'history__actor', 'history__actor__profile')


def _expire_stale_for_queryset(qs):
    """Expire any active negotiations whose expires_at has elapsed."""
    stale_ids = list(
        qs.filter(
            status__in=Negotiation.ACTIVE_STATUSES,
            expires_at__lte=timezone.now(),
        ).values_list('id', flat=True)
    )
    for nid in stale_ids:
        with transaction.atomic():
            locked = (
                Negotiation.objects.select_for_update(of=('self',))
                .select_related('consumer', 'farmer')
                .filter(pk=nid)
                .first()
            )
            if locked:
                expire_negotiation_if_needed(locked)


def _display_name(user):
    profile = getattr(user, 'profile', None)
    return profile.full_name if profile else user.get_full_name()


def _lock_participant_negotiation(request, pk):
    """Lock a negotiation row inside an atomic block; 404 for non-participants."""
    neg = get_object_or_404(
        Negotiation.objects.select_for_update(of=('self',)).select_related(
            'product', 'product__farmer', 'consumer', 'consumer__profile', 'farmer', 'farmer__profile'
        ),
        Q(consumer=request.user) | Q(farmer=request.user),
        pk=pk,
    )
    expire_negotiation_if_needed(neg)
    return neg


def _filter_by_status_param(request, qs):
    raw = (request.query_params.get('status') or '').strip().upper()
    if not raw or raw == 'ALL':
        return qs, None
    valid = {c[0] for c in Negotiation.Status.choices}
    if raw not in valid:
        return qs, Response(
            {'status': ['Invalid status filter.']},
            status=status.HTTP_400_BAD_REQUEST,
        )
    return qs.filter(status=raw), None


class NegotiationCreateView(APIView):
    """POST /api/negotiations/ — Consumer initiates a price negotiation."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def post(self, request):
        serializer = NegotiationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        product_id = serializer.validated_data['product_id']
        offered_price = serializer.validated_data['offered_price']
        requested_quantity = serializer.validated_data['requested_quantity']
        message = serializer.validated_data.get('message', '')

        with transaction.atomic():
            product = (
                Product.objects.select_for_update(of=('self',))
                .select_related('category', 'farmer', 'farmer__profile')
                .filter(pk=product_id)
                .first()
            )
            if (
                not product
                or not product.is_active
                or not product.category.is_active
                or not product.farmer.is_active
                or getattr(getattr(product.farmer, 'profile', None), 'role', None)
                != UserProfile.Role.FARMER
            ):
                return Response(
                    {'product_id': ['This product is unavailable for negotiation.']},
                    status=status.HTTP_404_NOT_FOUND,
                )

            if product.farmer_id == request.user.id:
                return Response(
                    {'detail': 'Farmers cannot negotiate on their own products.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not product.is_negotiable:
                return Response(
                    {'detail': 'Price negotiation is not available for this product.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if product.available_quantity <= 0:
                return Response(
                    {'requested_quantity': ['This product is currently out of stock.']},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if requested_quantity > product.available_quantity:
                return Response(
                    {
                        'requested_quantity': [
                            f'Requested quantity cannot exceed available stock ({product.available_quantity} {product.get_unit_display()}).'
                        ]
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Expire any stale active negotiation for this consumer & product first
            existing_qs = Negotiation.objects.filter(
                consumer=request.user,
                product=product,
                status__in=Negotiation.ACTIVE_STATUSES,
            )
            _expire_stale_for_queryset(existing_qs)

            if existing_qs.exists():
                return Response(
                    {
                        'detail': 'You already have an active negotiation for this product. Please respond to or withdraw it first.'
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            try:
                negotiation = Negotiation.objects.create(
                    product=product,
                    consumer=request.user,
                    farmer=product.farmer,
                    product_name_snapshot=product.name,
                    category_name_snapshot=product.category.name,
                    unit_snapshot=product.unit,
                    unit_label_snapshot=product.get_unit_display(),
                    original_price=product.price_per_unit,
                    current_offered_price=offered_price,
                    requested_quantity=requested_quantity,
                    last_offered_by=Negotiation.Party.CONSUMER,
                    status=Negotiation.Status.PENDING,
                    expires_at=get_expiry_timestamp(),
                )
            except IntegrityError:
                return Response(
                    {
                        'detail': 'You already have an active negotiation for this product.'
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            NegotiationHistory.objects.create(
                negotiation=negotiation,
                actor=request.user,
                sender_role=NegotiationHistory.SenderRole.CONSUMER,
                action=NegotiationHistory.Action.CREATED,
                offered_price=offered_price,
                quantity=requested_quantity,
                message=message,
                previous_status='',
                new_status=Negotiation.Status.PENDING,
            )

            create_notification(
                recipient=product.farmer,
                negotiation=negotiation,
                event_type=NegotiationNotification.EventType.NEW_OFFER,
                title='New Negotiation Request',
                message=(
                    f'{_display_name(request.user)} offered ₹{offered_price}/{product.get_unit_display()} '
                    f'for {requested_quantity} {product.get_unit_display()} of {product.name}.'
                ),
            )

        loaded = _base_negotiation_qs().get(pk=negotiation.pk)
        return Response(
            {
                'message': 'Negotiation offer submitted successfully.',
                'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ConsumerNegotiationListView(APIView):
    """GET /api/negotiations/consumer/ — List authenticated consumer's negotiations."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def get(self, request):
        base_qs = Negotiation.objects.filter(consumer=request.user)
        _expire_stale_for_queryset(base_qs)
        qs, err = _filter_by_status_param(request, _base_negotiation_qs().filter(consumer=request.user))
        if err:
            return err
        return Response(
            {
                'count': qs.count(),
                'negotiations': NegotiationListSerializer(qs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class FarmerNegotiationListView(APIView):
    """GET /api/negotiations/farmer/ — List incoming negotiations for the farmer."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        base_qs = Negotiation.objects.filter(farmer=request.user)
        _expire_stale_for_queryset(base_qs)
        pending_count = base_qs.filter(
            status__in=[Negotiation.Status.PENDING, Negotiation.Status.REVISED]
        ).count()
        qs, err = _filter_by_status_param(request, _base_negotiation_qs().filter(farmer=request.user))
        if err:
            return err
        return Response(
            {
                'count': qs.count(),
                'pending_count': pending_count,
                'negotiations': NegotiationListSerializer(qs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class FarmerNegotiationSummaryView(APIView):
    """GET /api/negotiations/farmer/summary/ — KPI counts for Farmer Dashboard."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        qs = Negotiation.objects.filter(farmer=request.user)
        _expire_stale_for_queryset(qs)
        return Response(
            {
                'stats': {
                    'total': qs.count(),
                    'pending_action': qs.filter(
                        status__in=[Negotiation.Status.PENDING, Negotiation.Status.REVISED]
                    ).count(),
                    'counteroffered': qs.filter(status=Negotiation.Status.COUNTEROFFER).count(),
                    'agreed': qs.filter(status=Negotiation.Status.AGREED).count(),
                    'closed': qs.filter(
                        status__in=[
                            Negotiation.Status.REJECTED,
                            Negotiation.Status.WITHDRAWN,
                            Negotiation.Status.EXPIRED,
                        ]
                    ).count(),
                }
            },
            status=status.HTTP_200_OK,
        )


class NegotiationDetailView(APIView):
    """GET /api/negotiations/<pk>/ — Retrieve negotiation details (participants only)."""

    permission_classes = [IsAuthenticated, IsNegotiationParticipant]

    def get(self, request, pk):
        raw = get_object_or_404(
            Negotiation.objects.filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        self.check_object_permissions(request, raw)
        with transaction.atomic():
            locked = _lock_participant_negotiation(request, pk)
            self.check_object_permissions(request, locked)
        loaded = _base_negotiation_qs().get(pk=pk)
        return Response(
            {'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data},
            status=status.HTTP_200_OK,
        )


class NegotiationHistoryView(APIView):
    """GET /api/negotiations/<pk>/history/ — Chronological history (participants only)."""

    permission_classes = [IsAuthenticated, IsNegotiationParticipant]

    def get(self, request, pk):
        neg = get_object_or_404(
            Negotiation.objects.filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        self.check_object_permissions(request, neg)
        history = neg.history.select_related('actor', 'actor__profile').all()
        return Response(
            {
                'negotiation_id': neg.id,
                'history': NegotiationHistorySerializer(history, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class NegotiationAcceptView(APIView):
    """POST /api/negotiations/<pk>/accept/ — Accept current offer/counteroffer."""

    permission_classes = [IsAuthenticated, IsNegotiationParticipant]

    def post(self, request, pk):
        serializer = NegotiationMessageActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = serializer.validated_data.get('message', '')

        with transaction.atomic():
            neg = _lock_participant_negotiation(request, pk)
            self.check_object_permissions(request, neg)

            if neg.status == Negotiation.Status.EXPIRED:
                return Response(
                    {'detail': 'This negotiation has expired and cannot be accepted.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if neg.status not in Negotiation.ACTIVE_STATUSES:
                return Response(
                    {'detail': f'Cannot accept a negotiation with status "{neg.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            is_farmer = request.user.id == neg.farmer_id
            if is_farmer and neg.status not in (Negotiation.Status.PENDING, Negotiation.Status.REVISED):
                return Response(
                    {'detail': 'Waiting for the consumer to respond to your counteroffer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not is_farmer and neg.status != Negotiation.Status.COUNTEROFFER:
                return Response(
                    {'detail': 'You can only accept after the farmer sends a counteroffer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Revalidate product availability & stock (do NOT reduce stock!)
            if not neg.product_id:
                return Response(
                    {'detail': 'This product is no longer available.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            product = Product.objects.select_for_update(of=('self',)).select_related('farmer').filter(pk=neg.product_id).first()
            if not product or not product.is_active or not product.farmer.is_active:
                return Response(
                    {'detail': 'This product is currently inactive or unavailable for agreement.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if product.available_quantity < neg.requested_quantity:
                return Response(
                    {
                        'detail': f'Insufficient stock available ({product.available_quantity} {product.get_unit_display()} remaining).'
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev_status = neg.status
            neg.agreed_price = neg.current_offered_price
            neg.status = Negotiation.Status.AGREED
            neg.save(update_fields=['agreed_price', 'status', 'updated_at'])

            sender_role = (
                NegotiationHistory.SenderRole.FARMER
                if is_farmer
                else NegotiationHistory.SenderRole.CONSUMER
            )
            NegotiationHistory.objects.create(
                negotiation=neg,
                actor=request.user,
                sender_role=sender_role,
                action=NegotiationHistory.Action.ACCEPTED,
                offered_price=neg.agreed_price,
                quantity=neg.requested_quantity,
                message=message,
                previous_status=prev_status,
                new_status=Negotiation.Status.AGREED,
            )

            counterparty = neg.consumer if is_farmer else neg.farmer
            agreed_msg = (
                f'{_display_name(request.user)} accepted ₹{neg.agreed_price}/{neg.unit_label_snapshot} '
                f'for {neg.requested_quantity} {neg.unit_label_snapshot} of {neg.product_name_snapshot}.'
            )
            create_notification(
                recipient=counterparty,
                negotiation=neg,
                event_type=NegotiationNotification.EventType.OFFER_ACCEPTED,
                title='Offer Accepted — Deal Agreed',
                message=agreed_msg,
            )
            create_notification(
                recipient=request.user,
                negotiation=neg,
                event_type=NegotiationNotification.EventType.AGREED,
                title='Negotiation Agreed',
                message=(
                    f'Agreed price saved: ₹{neg.agreed_price}/{neg.unit_label_snapshot} '
                    f'for {neg.requested_quantity} {neg.unit_label_snapshot} of {neg.product_name_snapshot}.'
                ),
            )

        loaded = _base_negotiation_qs().get(pk=pk)
        return Response(
            {
                'message': 'Offer accepted! Negotiation is now Agreed.',
                'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class NegotiationRejectView(APIView):
    """POST /api/negotiations/<pk>/reject/ — Reject current offer or counteroffer."""

    permission_classes = [IsAuthenticated, IsNegotiationParticipant]

    def post(self, request, pk):
        serializer = NegotiationMessageActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = serializer.validated_data.get('message', '')

        with transaction.atomic():
            neg = _lock_participant_negotiation(request, pk)
            self.check_object_permissions(request, neg)

            if neg.status == Negotiation.Status.EXPIRED:
                return Response(
                    {'detail': 'This negotiation has already expired.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if neg.status not in Negotiation.ACTIVE_STATUSES:
                return Response(
                    {'detail': f'Cannot reject a negotiation with status "{neg.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            is_farmer = request.user.id == neg.farmer_id
            if is_farmer and neg.status not in (Negotiation.Status.PENDING, Negotiation.Status.REVISED):
                return Response(
                    {'detail': 'Waiting for the consumer to respond to your counteroffer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if not is_farmer and neg.status != Negotiation.Status.COUNTEROFFER:
                return Response(
                    {'detail': 'Use Withdraw to cancel a pending offer you sent.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev_status = neg.status
            neg.status = Negotiation.Status.REJECTED
            neg.save(update_fields=['status', 'updated_at'])

            sender_role = (
                NegotiationHistory.SenderRole.FARMER
                if is_farmer
                else NegotiationHistory.SenderRole.CONSUMER
            )
            NegotiationHistory.objects.create(
                negotiation=neg,
                actor=request.user,
                sender_role=sender_role,
                action=NegotiationHistory.Action.REJECTED,
                offered_price=neg.current_offered_price,
                quantity=neg.requested_quantity,
                message=message,
                previous_status=prev_status,
                new_status=Negotiation.Status.REJECTED,
            )

            counterparty = neg.consumer if is_farmer else neg.farmer
            create_notification(
                recipient=counterparty,
                negotiation=neg,
                event_type=NegotiationNotification.EventType.OFFER_REJECTED,
                title='Offer Rejected',
                message=(
                    f'{_display_name(request.user)} rejected the offer of '
                    f'₹{neg.current_offered_price}/{neg.unit_label_snapshot} for {neg.product_name_snapshot}.'
                ),
            )

        loaded = _base_negotiation_qs().get(pk=pk)
        return Response(
            {
                'message': 'Offer rejected.',
                'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class NegotiationCounterofferView(APIView):
    """POST /api/negotiations/<pk>/counteroffer/ — Farmer sends a counteroffer."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def post(self, request, pk):
        serializer = NegotiationOfferActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        offered_price = serializer.validated_data['offered_price']
        new_qty = serializer.validated_data.get('requested_quantity')
        message = serializer.validated_data.get('message', '')

        with transaction.atomic():
            neg = get_object_or_404(
                Negotiation.objects.select_for_update(of=('self',)).select_related('product', 'consumer', 'farmer'),
                pk=pk,
                farmer=request.user,
            )
            expire_negotiation_if_needed(neg)

            if neg.status == Negotiation.Status.EXPIRED:
                return Response(
                    {'detail': 'This negotiation has expired.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if neg.status not in (Negotiation.Status.PENDING, Negotiation.Status.REVISED):
                return Response(
                    {'detail': f'Cannot send a counteroffer when status is "{neg.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if new_qty is not None:
                if neg.product and new_qty > neg.product.available_quantity:
                    return Response(
                        {'requested_quantity': [f'Quantity cannot exceed available stock ({neg.product.available_quantity}).']},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                neg.requested_quantity = new_qty

            prev_status = neg.status
            neg.current_offered_price = offered_price
            neg.last_offered_by = Negotiation.Party.FARMER
            neg.status = Negotiation.Status.COUNTEROFFER
            neg.expires_at = get_expiry_timestamp()
            neg.save(update_fields=['current_offered_price', 'requested_quantity', 'last_offered_by', 'status', 'expires_at', 'updated_at'])

            NegotiationHistory.objects.create(
                negotiation=neg,
                actor=request.user,
                sender_role=NegotiationHistory.SenderRole.FARMER,
                action=NegotiationHistory.Action.COUNTEROFFERED,
                offered_price=offered_price,
                quantity=neg.requested_quantity,
                message=message,
                previous_status=prev_status,
                new_status=Negotiation.Status.COUNTEROFFER,
            )

            create_notification(
                recipient=neg.consumer,
                negotiation=neg,
                event_type=NegotiationNotification.EventType.COUNTEROFFER,
                title='Counteroffer Received',
                message=(
                    f'{_display_name(request.user)} sent a counteroffer of '
                    f'₹{offered_price}/{neg.unit_label_snapshot} for {neg.product_name_snapshot}.'
                ),
            )

        loaded = _base_negotiation_qs().get(pk=pk)
        return Response(
            {
                'message': 'Counteroffer sent successfully.',
                'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class NegotiationReviseView(APIView):
    """POST /api/negotiations/<pk>/revise/ — Consumer submits a revised offer."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def post(self, request, pk):
        serializer = NegotiationOfferActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        offered_price = serializer.validated_data['offered_price']
        new_qty = serializer.validated_data.get('requested_quantity')
        message = serializer.validated_data.get('message', '')

        with transaction.atomic():
            neg = get_object_or_404(
                Negotiation.objects.select_for_update(of=('self',)).select_related('product', 'consumer', 'farmer'),
                pk=pk,
                consumer=request.user,
            )
            expire_negotiation_if_needed(neg)

            if neg.status == Negotiation.Status.EXPIRED:
                return Response(
                    {'detail': 'This negotiation has expired.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if neg.status != Negotiation.Status.COUNTEROFFER:
                return Response(
                    {'detail': 'You can only submit a revised offer after receiving a counteroffer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if new_qty is not None:
                if neg.product and new_qty > neg.product.available_quantity:
                    return Response(
                        {'requested_quantity': [f'Quantity cannot exceed available stock ({neg.product.available_quantity}).']},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                neg.requested_quantity = new_qty

            prev_status = neg.status
            neg.current_offered_price = offered_price
            neg.last_offered_by = Negotiation.Party.CONSUMER
            neg.status = Negotiation.Status.REVISED
            neg.expires_at = get_expiry_timestamp()
            neg.save(update_fields=['current_offered_price', 'requested_quantity', 'last_offered_by', 'status', 'expires_at', 'updated_at'])

            NegotiationHistory.objects.create(
                negotiation=neg,
                actor=request.user,
                sender_role=NegotiationHistory.SenderRole.CONSUMER,
                action=NegotiationHistory.Action.REVISED,
                offered_price=offered_price,
                quantity=neg.requested_quantity,
                message=message,
                previous_status=prev_status,
                new_status=Negotiation.Status.REVISED,
            )

            create_notification(
                recipient=neg.farmer,
                negotiation=neg,
                event_type=NegotiationNotification.EventType.REVISED_OFFER,
                title='Revised Offer Received',
                message=(
                    f'{_display_name(request.user)} revised their offer to '
                    f'₹{offered_price}/{neg.unit_label_snapshot} for {neg.product_name_snapshot}.'
                ),
            )

        loaded = _base_negotiation_qs().get(pk=pk)
        return Response(
            {
                'message': 'Revised offer submitted successfully.',
                'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class NegotiationWithdrawView(APIView):
    """POST /api/negotiations/<pk>/withdraw/ — Consumer withdraws an active negotiation."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def post(self, request, pk):
        serializer = NegotiationMessageActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        message = serializer.validated_data.get('message', '')

        with transaction.atomic():
            neg = get_object_or_404(
                Negotiation.objects.select_for_update(of=('self',)).select_related('consumer', 'farmer'),
                pk=pk,
                consumer=request.user,
            )
            expire_negotiation_if_needed(neg)

            if neg.status == Negotiation.Status.EXPIRED:
                return Response(
                    {'detail': 'This negotiation has already expired.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if neg.status not in Negotiation.ACTIVE_STATUSES:
                return Response(
                    {'detail': f'Cannot withdraw a negotiation with status "{neg.get_status_display()}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            prev_status = neg.status
            neg.status = Negotiation.Status.WITHDRAWN
            neg.save(update_fields=['status', 'updated_at'])

            NegotiationHistory.objects.create(
                negotiation=neg,
                actor=request.user,
                sender_role=NegotiationHistory.SenderRole.CONSUMER,
                action=NegotiationHistory.Action.WITHDRAWN,
                offered_price=neg.current_offered_price,
                quantity=neg.requested_quantity,
                message=message,
                previous_status=prev_status,
                new_status=Negotiation.Status.WITHDRAWN,
            )

            create_notification(
                recipient=neg.farmer,
                negotiation=neg,
                event_type=NegotiationNotification.EventType.WITHDRAWN,
                title='Negotiation Withdrawn',
                message=(
                    f'{_display_name(request.user)} withdrew the negotiation for {neg.product_name_snapshot}.'
                ),
            )

        loaded = _base_negotiation_qs().get(pk=pk)
        return Response(
            {
                'message': 'Negotiation withdrawn.',
                'negotiation': NegotiationDetailSerializer(loaded, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class NotificationListView(APIView):
    """GET /api/negotiations/notifications/ — List user's negotiation notifications."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = NegotiationNotification.objects.filter(recipient=request.user).select_related('negotiation')
        unread_count = qs.filter(is_read=False).count()
        return Response(
            {
                'unread_count': unread_count,
                'count': qs.count(),
                'notifications': NegotiationNotificationSerializer(qs[:50], many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class NotificationMarkReadView(APIView):
    """POST /api/negotiations/notifications/<pk>/read/ — Mark one notification as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        notif = get_object_or_404(
            NegotiationNotification.objects.filter(recipient=request.user),
            pk=pk,
        )
        if not notif.is_read:
            notif.is_read = True
            notif.save(update_fields=['is_read'])
        unread_count = NegotiationNotification.objects.filter(recipient=request.user, is_read=False).count()
        return Response(
            {
                'message': 'Notification marked as read.',
                'unread_count': unread_count,
                'notification': NegotiationNotificationSerializer(notif).data,
            },
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadView(APIView):
    """POST /api/negotiations/notifications/read-all/ — Mark all notifications as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated = NegotiationNotification.objects.filter(
            recipient=request.user, is_read=False
        ).update(is_read=True)
        return Response(
            {
                'message': 'All notifications marked as read.',
                'updated_count': updated,
                'unread_count': 0,
            },
            status=status.HTTP_200_OK,
        )
