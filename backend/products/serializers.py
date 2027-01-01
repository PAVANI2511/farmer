from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Category, Product
from .validators import validate_and_inspect_product_image
from translations.constants import normalize_to_sarvam_code

PROTECTED_PRODUCT_FIELDS = {
    'id',
    'farmer',
    'farmer_id',
    'farmer_name',
    'created_at',
    'updated_at',
    'in_stock',
    'image_url',
}


def reject_protected_fields(raw_data, allowed_fields):
    """Explicitly reject attempts to spoof farmer ownership or protected metadata."""
    if not hasattr(raw_data, 'keys'):
        return

    errors = {}
    for key in raw_data.keys():
        if key in PROTECTED_PRODUCT_FIELDS:
            errors[key] = [f'Field "{key}" cannot be set or modified.']
        elif key not in allowed_fields:
            errors[key] = [f'Unexpected field "{key}".']

    if errors:
        raise serializers.ValidationError(errors)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('id', 'name', 'slug', 'description', 'is_active', 'display_order')
        read_only_fields = fields


class ProductReadSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    unit_label = serializers.CharField(source='get_unit_display', read_only=True)
    image_url = serializers.SerializerMethodField()
    in_stock = serializers.BooleanField(read_only=True)
    farmer_id = serializers.IntegerField(source='farmer.id', read_only=True)
    farmer_name = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            'id',
            'farmer_id',
            'farmer_name',
            'name',
            'category',
            'category_name',
            'description',
            'image_url',
            'price_per_unit',
            'available_quantity',
            'unit',
            'unit_label',
            'harvest_date',
            'is_organic',
            'is_active',
            'is_negotiable',
            'source_language',
            'in_stock',
            'created_at',
            'updated_at',
        )
        read_only_fields = fields

    def get_image_url(self, obj):
        if obj.image and obj.image.name:
            return obj.image.url
        return None

    def get_farmer_name(self, obj):
        profile = getattr(obj.farmer, 'profile', None)
        return profile.full_name if profile else obj.farmer.get_full_name()


class ProductWriteSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.filter(is_active=True),
        error_messages={
            'required': 'Please select a product category.',
            'null': 'Please select a product category.',
            'does_not_exist': 'Selected category does not exist or is inactive.',
            'incorrect_type': 'Select a valid category.',
        },
    )
    name = serializers.CharField(
        max_length=150,
        trim_whitespace=True,
        error_messages={
            'required': 'Product name is required.',
            'blank': 'Product name cannot be empty.',
            'max_length': 'Product name cannot exceed 150 characters.',
        },
    )
    description = serializers.CharField(
        max_length=2000,
        trim_whitespace=True,
        error_messages={
            'required': 'Product description is required.',
            'blank': 'Product description cannot be empty.',
            'max_length': 'Product description cannot exceed 2000 characters.',
        },
    )
    price_per_unit = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        error_messages={
            'required': 'Price per unit is required.',
            'invalid': 'Enter a valid price per unit.',
            'max_digits': 'Price per unit is too large.',
            'max_decimal_places': 'Price can have at most 2 decimal places.',
        },
    )
    available_quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        error_messages={
            'required': 'Available quantity is required.',
            'invalid': 'Enter a valid available quantity.',
            'max_digits': 'Available quantity is too large.',
            'max_decimal_places': 'Quantity can have at most 2 decimal places.',
        },
    )
    unit = serializers.ChoiceField(
        choices=Product.Unit.choices,
        error_messages={
            'required': 'Please select a unit of measurement.',
            'invalid_choice': 'Select a valid unit (kg, gram, litre, piece, dozen, quintal).',
        },
    )
    harvest_date = serializers.DateField(
        required=False,
        allow_null=True,
        error_messages={'invalid': 'Enter a valid harvest date (YYYY-MM-DD).'},
    )
    is_organic = serializers.BooleanField(required=False, default=False)
    is_active = serializers.BooleanField(required=False, default=True)
    is_negotiable = serializers.BooleanField(required=False, default=True)
    source_language = serializers.CharField(max_length=12, required=False, default='en-IN')
    image = serializers.ImageField(required=False, allow_null=True, write_only=True)
    remove_image = serializers.BooleanField(required=False, default=False, write_only=True)

    class Meta:
        model = Product
        fields = (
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
        )

    def validate_name(self, value):
        cleaned = ' '.join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError('Product name must be at least 2 characters long.')
        return cleaned

    def validate_description(self, value):
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError(
                'Product description must be at least 5 characters long.'
            )
        return cleaned

    def validate_price_per_unit(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('Price per unit must be greater than zero.')
        return value

    def validate_available_quantity(self, value):
        if value < Decimal('0'):
            raise serializers.ValidationError('Available quantity cannot be negative.')
        return value

    def validate_source_language(self, value):
        code = normalize_to_sarvam_code(value)
        if not code:
            raise serializers.ValidationError('Unsupported source language code.')
        return code

    def validate_image(self, value):
        if value is None:
            return None
        try:
            safe_ext = validate_and_inspect_product_image(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages))
        self.context['validated_image_ext'] = safe_ext
        return value


class StockUpdateSerializer(serializers.Serializer):
    available_quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        error_messages={
            'required': 'Available quantity is required.',
            'invalid': 'Enter a valid quantity.',
            'max_decimal_places': 'Quantity can have at most 2 decimal places.',
        },
    )

    def validate_available_quantity(self, value):
        if value < Decimal('0'):
            raise serializers.ValidationError('Available quantity cannot be negative.')
        return value

    def validate_source_language(self, value):
        code = normalize_to_sarvam_code(value)
        if not code:
            raise serializers.ValidationError('Unsupported source language code.')
        return code


class ProductStatusSerializer(serializers.Serializer):
    is_active = serializers.BooleanField(
        error_messages={
            'required': 'Availability status (is_active) is required.',
            'invalid': 'is_active must be true or false.',
        }
    )


def get_product_unit_choices():
    return [
        {'value': value, 'label': label}
        for value, label in Product.Unit.choices
    ]


class PublicFarmerInfoSerializer(serializers.Serializer):
    """Strictly public-only farmer details for consumer marketplace views."""

    farmer_id = serializers.IntegerField(source='id', read_only=True)
    farmer_name = serializers.SerializerMethodField()
    farm_name = serializers.SerializerMethodField()
    farming_method = serializers.SerializerMethodField()
    farming_method_label = serializers.SerializerMethodField()
    farming_experience_years = serializers.SerializerMethodField()
    farm_description = serializers.SerializerMethodField()
    district = serializers.SerializerMethodField()
    state = serializers.SerializerMethodField()
    country = serializers.SerializerMethodField()

    def _get_fp(self, obj):
        return getattr(obj, 'farmer_profile', None)

    def get_farmer_name(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.full_name if profile else obj.get_full_name()

    def get_farm_name(self, obj):
        fp = self._get_fp(obj)
        return fp.farm_name if fp else ''

    def get_farming_method(self, obj):
        fp = self._get_fp(obj)
        return fp.farming_method if fp else ''

    def get_farming_method_label(self, obj):
        fp = self._get_fp(obj)
        return fp.get_farming_method_display() if (fp and fp.farming_method) else ''

    def get_farming_experience_years(self, obj):
        fp = self._get_fp(obj)
        return fp.farming_experience_years if fp else None

    def get_farm_description(self, obj):
        fp = self._get_fp(obj)
        return fp.farm_description if fp else ''

    def get_district(self, obj):
        fp = self._get_fp(obj)
        return fp.district if fp else ''

    def get_state(self, obj):
        fp = self._get_fp(obj)
        return fp.state if fp else ''

    def get_country(self, obj):
        fp = self._get_fp(obj)
        return fp.country if (fp and fp.country) else 'India'


class ConsumerProductListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    unit_label = serializers.CharField(source='get_unit_display', read_only=True)
    image_url = serializers.SerializerMethodField()
    in_stock = serializers.BooleanField(read_only=True)
    farmer_name = serializers.SerializerMethodField()
    farmer_location = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            'id',
            'name',
            'category',
            'category_name',
            'image_url',
            'price_per_unit',
            'available_quantity',
            'unit',
            'unit_label',
            'is_organic',
            'is_active',
            'is_negotiable',
            'source_language',
            'in_stock',
            'farmer_name',
            'farmer_location',
            'created_at',
        )
        read_only_fields = fields

    def get_image_url(self, obj):
        if obj.image and obj.image.name:
            return obj.image.url
        return None

    def get_farmer_name(self, obj):
        profile = getattr(obj.farmer, 'profile', None)
        return profile.full_name if profile else obj.farmer.get_full_name()

    def get_farmer_location(self, obj):
        fp = getattr(obj.farmer, 'farmer_profile', None)
        if not fp:
            return ''
        parts = [p for p in (fp.district, fp.state) if p]
        return ', '.join(parts)


class ConsumerProductDetailSerializer(ConsumerProductListSerializer):
    farmer = PublicFarmerInfoSerializer(read_only=True)

    class Meta(ConsumerProductListSerializer.Meta):
        fields = ConsumerProductListSerializer.Meta.fields + (
            'description',
            'harvest_date',
            'updated_at',
            'farmer',
        )
        read_only_fields = fields
