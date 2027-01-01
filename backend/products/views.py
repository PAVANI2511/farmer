import uuid
from decimal import Decimal, InvalidOperation

from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Q
from django.db.models.functions import Lower
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import UserProfile
from accounts.permissions import IsConsumer, IsFarmer
from translations.models import TranslationCache
from translations.services import invalidate_product_translations

from .models import Category, Product
from .permissions import IsProductOwner
from .serializers import (
    CategorySerializer,
    ConsumerProductDetailSerializer,
    ConsumerProductListSerializer,
    ProductReadSerializer,
    ProductStatusSerializer,
    ProductWriteSerializer,
    StockUpdateSerializer,
    get_product_unit_choices,
    reject_protected_fields,
)
from .storage import delete_product_image_file

PRODUCT_ALLOWED_FIELDS = {
    'name',
    'category',
    'description',
    'image',
    'remove_image',
    'price_per_unit',
    'available_quantity',
    'unit',
    'harvest_date',
    'is_organic',
    'is_active',
    'is_negotiable',
    'source_language',
}

LOW_STOCK_THRESHOLD = Decimal('5.00')


class CategoryListView(APIView):
    """List active agricultural product categories and supported unit choices."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        categories = Category.objects.filter(is_active=True)
        return Response(
            {
                'categories': CategorySerializer(categories, many=True).data,
                'units': get_product_unit_choices(),
            },
            status=status.HTTP_200_OK,
        )


class FarmerProductSummaryView(APIView):
    """Return KPI counts and recent listings for the authenticated farmer's dashboard."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        qs = Product.objects.filter(farmer=request.user).select_related('category', 'farmer', 'farmer__profile')
        total = qs.count()
        active = qs.filter(is_active=True).count()
        inactive = qs.filter(is_active=False).count()
        out_of_stock = qs.filter(available_quantity=0).count()
        low_stock = qs.filter(available_quantity__gt=0, available_quantity__lte=LOW_STOCK_THRESHOLD).count()
        organic = qs.filter(is_organic=True).count()
        recent = qs[:5]

        return Response(
            {
                'stats': {
                    'total_products': total,
                    'active_products': active,
                    'inactive_products': inactive,
                    'out_of_stock_products': out_of_stock,
                    'low_stock_products': low_stock,
                    'organic_products': organic,
                },
                'recent_products': ProductReadSerializer(recent, many=True).data,
            },
            status=status.HTTP_200_OK,
        )


class FarmerProductListCreateView(APIView):
    """List all products owned by the authenticated farmer or create a new listing."""

    permission_classes = [IsAuthenticated, IsFarmer]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        products = Product.objects.filter(farmer=request.user).select_related(
            'category', 'farmer', 'farmer__profile'
        )
        return Response(
            {
                'count': products.count(),
                'products': ProductReadSerializer(products, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        reject_protected_fields(request.data, PRODUCT_ALLOWED_FIELDS)

        serializer = ProductWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        validated = dict(serializer.validated_data)
        uploaded_image = validated.pop('image', None)
        validated.pop('remove_image', None)
        safe_ext = serializer.context.get('validated_image_ext', '.jpg')

        with transaction.atomic():
            product = Product.objects.create(farmer=request.user, **validated)
            if uploaded_image is not None:
                product.image.save(
                    f'{uuid.uuid4().hex}{safe_ext}',
                    uploaded_image,
                    save=True,
                )

        product = Product.objects.select_related('category', 'farmer', 'farmer__profile').get(pk=product.pk)
        return Response(
            {
                'message': 'Product created successfully.',
                'product': ProductReadSerializer(product).data,
            },
            status=status.HTTP_201_CREATED,
        )


class FarmerProductDetailView(APIView):
    """Retrieve, update, or delete a single product owned by the authenticated farmer."""

    permission_classes = [IsAuthenticated, IsFarmer, IsProductOwner]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_owned_product(self, request, pk):
        # Filtering by farmer=request.user prevents cross-farmer enumeration (returns 404)
        product = get_object_or_404(
            Product.objects.select_related('category', 'farmer', 'farmer__profile'),
            pk=pk,
            farmer=request.user,
        )
        self.check_object_permissions(request, product)
        return product

    def get(self, request, pk):
        product = self._get_owned_product(request, pk)
        return Response(
            {'product': ProductReadSerializer(product).data},
            status=status.HTTP_200_OK,
        )

    def patch(self, request, pk):
        product = self._get_owned_product(request, pk)
        reject_protected_fields(request.data, PRODUCT_ALLOWED_FIELDS)

        serializer = ProductWriteSerializer(product, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)

        validated = dict(serializer.validated_data)
        uploaded_image = validated.pop('image', None)
        remove_image = validated.pop('remove_image', False)
        safe_ext = serializer.context.get('validated_image_ext', '.jpg')
        old_image_name = product.image.name if product.image else None
        old_translatable = (product.name, product.description, product.source_language)

        with transaction.atomic():
            for field, value in validated.items():
                setattr(product, field, value)

            if uploaded_image is not None:
                product.image.save(
                    f'{uuid.uuid4().hex}{safe_ext}',
                    uploaded_image,
                    save=False,
                )
            elif remove_image and product.image:
                product.image = None

            product.save()

        if (product.name, product.description, product.source_language) != old_translatable:
            invalidate_product_translations(product.id)

        # Safely clean up old file if replaced or removed
        if old_image_name and old_image_name != (product.image.name if product.image else None):
            storage = product.image.storage
            if storage.exists(old_image_name):
                try:
                    storage.delete(old_image_name)
                except OSError:
                    pass

        product.refresh_from_db()
        return Response(
            {
                'message': 'Product updated successfully.',
                'product': ProductReadSerializer(product).data,
            },
            status=status.HTTP_200_OK,
        )

    def delete(self, request, pk):
        product = self._get_owned_product(request, pk)
        image_field = product.image
        if image_field and image_field.name:
            delete_product_image_file(image_field)
        invalidate_product_translations(product.id)
        product.delete()
        return Response(
            {'message': 'Product deleted successfully.'},
            status=status.HTTP_200_OK,
        )


class FarmerProductStockView(APIView):
    """Update only the available stock quantity for a farmer's own product."""

    permission_classes = [IsAuthenticated, IsFarmer, IsProductOwner]

    def patch(self, request, pk):
        product = get_object_or_404(
            Product.objects.select_related('category', 'farmer', 'farmer__profile'),
            pk=pk,
            farmer=request.user,
        )
        self.check_object_permissions(request, product)
        reject_protected_fields(request.data, {'available_quantity'})

        serializer = StockUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        product.available_quantity = serializer.validated_data['available_quantity']
        product.save(update_fields=['available_quantity', 'updated_at'])

        return Response(
            {
                'message': 'Stock updated successfully.',
                'product': ProductReadSerializer(product).data,
            },
            status=status.HTTP_200_OK,
        )


class FarmerProductStatusView(APIView):
    """Activate or deactivate a farmer's own product listing."""

    permission_classes = [IsAuthenticated, IsFarmer, IsProductOwner]

    def patch(self, request, pk):
        product = get_object_or_404(
            Product.objects.select_related('category', 'farmer', 'farmer__profile'),
            pk=pk,
            farmer=request.user,
        )
        self.check_object_permissions(request, product)
        reject_protected_fields(request.data, {'is_active'})

        serializer = ProductStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        product.is_active = serializer.validated_data['is_active']
        product.save(update_fields=['is_active', 'updated_at'])

        status_text = 'activated' if product.is_active else 'deactivated'
        return Response(
            {
                'message': f'Product {status_text} successfully.',
                'product': ProductReadSerializer(product).data,
            },
            status=status.HTTP_200_OK,
        )


MARKETPLACE_SORT_MAP = {
    'newest': ('-created_at', '-id'),
    'oldest': ('created_at', 'id'),
    'price_asc': ('price_per_unit', '-id'),
    'price_desc': ('-price_per_unit', '-id'),
    'name_asc': (Lower('name').asc(), 'id'),
    'name_desc': (Lower('name').desc(), '-id'),
}


def _marketplace_base_queryset():
    """Strictly return only active, in-stock products from valid farmer accounts."""
    return (
        Product.objects.filter(
            is_active=True,
            available_quantity__gt=0,
            category__is_active=True,
            farmer__is_active=True,
            farmer__profile__role=UserProfile.Role.FARMER,
        )
        .select_related('category', 'farmer', 'farmer__profile', 'farmer__farmer_profile')
    )


def _parse_non_negative_decimal(raw_value, field_label):
    try:
        value = Decimal(str(raw_value).strip())
    except (InvalidOperation, ValueError):
        return None, f'{field_label} must be a valid number.'
    if not value.is_finite():
        return None, f'{field_label} must be a valid finite number.'
    if value < Decimal('0'):
        return None, f'{field_label} cannot be negative.'
    if value > Decimal('99999999.99'):
        return None, f'{field_label} is too large.'
    return value, None


class ConsumerMarketplaceListView(APIView):
    """Browse, search, filter, sort, and paginate active in-stock products for consumers."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def get(self, request):
        params = request.query_params
        errors = {}
        qs = _marketplace_base_queryset()

        # Search query (case-insensitive across original fields + cached translated product names/descriptions)
        q = (params.get('q') or '').strip()
        if len(q) > 100:
            errors['q'] = ['Search query cannot exceed 100 characters.']
        elif q:
            cached_product_ids = list(
                TranslationCache.objects.filter(
                    resource_type=TranslationCache.ResourceType.PRODUCT,
                    field_name__in=['name', 'description'],
                    translated_text__icontains=q,
                ).values_list('resource_id', flat=True)
            )
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(category__name__icontains=q)
                | Q(description__icontains=q)
                | Q(farmer__profile__full_name__icontains=q)
                | Q(id__in=cached_product_ids)
            )

        # Category filter (accepts active category id or slug)
        category_raw = (params.get('category') or '').strip()
        selected_category = None
        if category_raw:
            if category_raw.isdigit():
                selected_category = Category.objects.filter(
                    pk=int(category_raw), is_active=True
                ).first()
            else:
                selected_category = Category.objects.filter(
                    slug__iexact=category_raw, is_active=True
                ).first()
            if not selected_category:
                errors['category'] = ['Selected category does not exist or is inactive.']
            else:
                qs = qs.filter(category=selected_category)

        # Price range filters
        min_price_raw = (params.get('min_price') or '').strip()
        max_price_raw = (params.get('max_price') or '').strip()
        min_price = None
        max_price = None

        if min_price_raw:
            min_price, err = _parse_non_negative_decimal(min_price_raw, 'Minimum price')
            if err:
                errors['min_price'] = [err]
        if max_price_raw:
            max_price, err = _parse_non_negative_decimal(max_price_raw, 'Maximum price')
            if err:
                errors['max_price'] = [err]
        if min_price is not None and max_price is not None and min_price > max_price:
            errors['max_price'] = ['Maximum price must be greater than or equal to minimum price.']
        else:
            if min_price is not None:
                qs = qs.filter(price_per_unit__gte=min_price)
            if max_price is not None:
                qs = qs.filter(price_per_unit__lte=max_price)

        # Organic filter
        organic_raw = (params.get('organic') or '').strip().lower()
        organic_filter = None
        if organic_raw:
            if organic_raw in ('true', '1', 'yes'):
                organic_filter = True
                qs = qs.filter(is_organic=True)
            elif organic_raw in ('false', '0', 'no'):
                organic_filter = False
                qs = qs.filter(is_organic=False)
            else:
                errors['organic'] = ['organic filter must be true or false.']

        # Availability filter (always enforced > 0; reject explicit false)
        in_stock_raw = (params.get('in_stock') or '').strip().lower()
        if in_stock_raw and in_stock_raw not in ('true', '1', 'yes'):
            errors['in_stock'] = ['Only available (in-stock) products are visible in the marketplace.']

        # Sorting
        sort_key = (params.get('sort') or 'newest').strip()
        if sort_key not in MARKETPLACE_SORT_MAP:
            errors['sort'] = [
                'Invalid sort option. Choose newest, oldest, price_asc, price_desc, name_asc, or name_desc.'
            ]
        else:
            qs = qs.order_by(*MARKETPLACE_SORT_MAP[sort_key])

        # Pagination
        page_raw = (params.get('page') or '1').strip()
        page_size_raw = (params.get('page_size') or '9').strip()
        page_num = 1
        page_size = 9

        if not page_raw.isdigit() or int(page_raw) < 1:
            errors['page'] = ['Page number must be a positive integer.']
        else:
            page_num = int(page_raw)

        if not page_size_raw.isdigit() or not (1 <= int(page_size_raw) <= 48):
            errors['page_size'] = ['page_size must be an integer between 1 and 48.']
        else:
            page_size = int(page_size_raw)

        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        paginator = Paginator(qs, page_size)
        if page_num > paginator.num_pages and paginator.count > 0:
            page_obj = paginator.page(paginator.num_pages)
        else:
            page_obj = paginator.get_page(page_num)

        return Response(
            {
                'count': paginator.count,
                'page': page_obj.number,
                'page_size': page_size,
                'total_pages': paginator.num_pages if paginator.count > 0 else 0,
                'has_next': page_obj.has_next(),
                'has_previous': page_obj.has_previous(),
                'results': ConsumerProductListSerializer(page_obj.object_list, many=True).data,
                'applied_filters': {
                    'q': q,
                    'category': str(selected_category.id) if selected_category else '',
                    'min_price': str(min_price) if min_price is not None else '',
                    'max_price': str(max_price) if max_price is not None else '',
                    'organic': organic_filter,
                    'in_stock': True,
                    'sort': sort_key,
                },
            },
            status=status.HTTP_200_OK,
        )


class ConsumerMarketplaceDetailView(APIView):
    """Retrieve a single active, in-stock product with strictly public farmer details."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def get(self, request, pk):
        product = get_object_or_404(_marketplace_base_queryset(), pk=pk)
        return Response(
            {'product': ConsumerProductDetailSerializer(product).data},
            status=status.HTTP_200_OK,
        )
