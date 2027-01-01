from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from accounts.models import UserProfile
from negotiations.models import Negotiation
from orders.models import Order
from products.models import Product

from .constants import SUPPORTED_LANGUAGES, get_language_meta, normalize_to_sarvam_code
from .models import TranslationCache
from .serializers import (
    LanguagePreferenceUpdateSerializer,
    TargetLanguageSerializer,
    TranslateRequestSerializer,
)
from .services import TranslationError, translate_text


class TranslationThrottle(UserRateThrottle):
    scope = 'translation_translate'


class SupportedLanguagesView(APIView):
    """GET /api/translations/languages/ — Public list of English + all 22 scheduled Indian languages."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                'count': len(SUPPORTED_LANGUAGES),
                'model': 'sarvam-translate:v1',
                'mode': 'formal',
                'languages': SUPPORTED_LANGUAGES,
            },
            status=status.HTTP_200_OK,
        )


class LanguagePreferenceView(APIView):
    """GET/PATCH /api/translations/preferences/ — Persist authenticated user's language in PostgreSQL."""

    permission_classes = [IsAuthenticated]

    def _serialize(self, profile):
        code = normalize_to_sarvam_code(profile.preferred_language) or 'en-IN'
        meta = get_language_meta(code)
        return {
            'preferred_language': code,
            'short_code': meta['short_code'],
            'name': meta['name'],
            'native_name': meta['native_name'],
            'rtl': meta['rtl'],
        }

    def get(self, request):
        profile = get_object_or_404(UserProfile, user=request.user)
        return Response(self._serialize(profile), status=status.HTTP_200_OK)

    def patch(self, request):
        serializer = LanguagePreferenceUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        sarvam_code = serializer.validated_data['preferred_language']
        meta = get_language_meta(sarvam_code)

        profile = get_object_or_404(UserProfile, user=request.user)
        # Store short_code to remain 100% compatible with Phase 3 UserProfile values ('en'..'ur' + new 10)
        profile.preferred_language = meta['short_code']
        profile.save(update_fields=['preferred_language', 'updated_at'])
        return Response(self._serialize(profile), status=status.HTTP_200_OK)


class TranslateTextView(APIView):
    """POST /api/translations/translate/ — Authenticated general text translation with caching."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [TranslationThrottle]

    def post(self, request):
        serializer = TranslateRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        vd = serializer.validated_data
        try:
            result = translate_text(
                vd['text'],
                vd['source_language'],
                vd['target_language'],
                resource_type=TranslationCache.ResourceType.GENERAL,
                resource_id=0,
            )
        except TranslationError as exc:
            return Response(
                {'detail': str(exc), 'translation_unavailable': True},
                status=exc.status_code,
            )
        return Response(result, status=status.HTTP_200_OK)


class TranslateProductView(APIView):
    """POST /api/translations/products/<pk>/ — Translate product name, description, and category."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [TranslationThrottle]

    def post(self, request, pk):
        serializer = TargetLanguageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data['target_language']

        product = get_object_or_404(
            Product.objects.select_related('category', 'farmer', 'farmer__profile'),
            pk=pk,
        )
        # Only active in-stock products (or the owning farmer) can be translated
        is_owner = product.farmer_id == request.user.id
        if not is_owner and (not product.is_active or product.available_quantity <= 0 or not product.farmer.is_active):
            return Response(
                {'detail': 'Product not found or unavailable.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        src = normalize_to_sarvam_code(product.source_language) or 'en-IN'
        try:
            name_res = translate_text(
                product.name,
                src,
                target,
                resource_type=TranslationCache.ResourceType.PRODUCT,
                resource_id=product.id,
                field_name='name',
            )
            desc_res = translate_text(
                product.description,
                src,
                target,
                resource_type=TranslationCache.ResourceType.PRODUCT,
                resource_id=product.id,
                field_name='description',
            )
        except TranslationError as exc:
            return Response(
                {
                    'detail': str(exc),
                    'translation_unavailable': True,
                    'fallback': {
                        'name': product.name,
                        'description': product.description,
                        'category_name': product.category.name,
                    },
                },
                status=exc.status_code,
            )

        # Category names are seeded in English; translate best-effort without failing
        # an otherwise same-language or already-translated product response.
        try:
            cat_res = translate_text(
                product.category.name,
                'en-IN',
                target,
                resource_type=TranslationCache.ResourceType.PRODUCT,
                resource_id=product.id,
                field_name='category_name',
            )
        except TranslationError:
            cat_res = {
                'translated_text': product.category.name,
                'cached': False,
                'skipped': True,
            }

        return Response(
            {
                'product_id': product.id,
                'source_language': src,
                'target_language': target,
                'cached': name_res['cached'] and desc_res['cached'] and cat_res['cached'],
                'skipped': name_res['skipped'] and desc_res['skipped'] and cat_res['skipped'],
                'translated': {
                    'name': name_res['translated_text'],
                    'description': desc_res['translated_text'],
                    'category_name': cat_res['translated_text'],
                },
                'original': {
                    'name': product.name,
                    'description': product.description,
                    'category_name': product.category.name,
                },
            },
            status=status.HTTP_200_OK,
        )


class TranslateNegotiationView(APIView):
    """POST /api/translations/negotiations/<pk>/ — Translate messages (participants only)."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [TranslationThrottle]

    def post(self, request, pk):
        serializer = TargetLanguageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data['target_language']

        neg = get_object_or_404(
            Negotiation.objects.filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        history_items = list(neg.history.all())
        translated_messages = {}
        any_error = None
        for item in history_items:
            if not item.message or not item.message.strip():
                continue
            try:
                res = translate_text(
                    item.message,
                    'en-IN',
                    target,
                    resource_type=TranslationCache.ResourceType.NEGOTIATION_MESSAGE,
                    resource_id=neg.id,
                    field_name=f'history_{item.id}',
                )
                translated_messages[str(item.id)] = {
                    'translated_text': res['translated_text'],
                    'original_text': item.message,
                    'cached': res['cached'],
                }
            except TranslationError as exc:
                any_error = exc
                break

        if any_error:
            return Response(
                {'detail': str(any_error), 'translation_unavailable': True},
                status=any_error.status_code,
            )

        return Response(
            {
                'negotiation_id': neg.id,
                'target_language': target,
                'messages': translated_messages,
            },
            status=status.HTTP_200_OK,
        )


class TranslateOrderView(APIView):
    """
    POST /api/translations/orders/<pk>/ — Translate ONLY consumer_notes & status_reason
    (participants only). NEVER sends delivery addresses, phones, emails, or prices to Sarvam AI.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [TranslationThrottle]

    def post(self, request, pk):
        serializer = TargetLanguageSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data['target_language']

        order = get_object_or_404(
            Order.objects.filter(Q(consumer=request.user) | Q(farmer=request.user)),
            pk=pk,
        )
        translated = {}
        try:
            if order.consumer_notes and order.consumer_notes.strip():
                res = translate_text(
                    order.consumer_notes,
                    'en-IN',
                    target,
                    resource_type=TranslationCache.ResourceType.ORDER_NOTE,
                    resource_id=order.id,
                    field_name='consumer_notes',
                )
                translated['consumer_notes'] = res['translated_text']
            if order.status_reason and order.status_reason.strip():
                res = translate_text(
                    order.status_reason,
                    'en-IN',
                    target,
                    resource_type=TranslationCache.ResourceType.ORDER_NOTE,
                    resource_id=order.id,
                    field_name='status_reason',
                )
                translated['status_reason'] = res['translated_text']
        except TranslationError as exc:
            return Response(
                {'detail': str(exc), 'translation_unavailable': True},
                status=exc.status_code,
            )

        return Response(
            {
                'order_id': order.id,
                'target_language': target,
                'translated': translated,
            },
            status=status.HTTP_200_OK,
        )
