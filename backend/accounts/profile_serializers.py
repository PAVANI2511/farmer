from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from .completion import calculate_profile_completion, get_or_create_role_profile
from .models import (
    PRODUCT_CATEGORY_CHOICES,
    ConsumerProfile,
    FarmerProfile,
    LanguagePreference,
    UserProfile,
)
from .validators import INDIAN_MOBILE_REGEX, INDIAN_PIN_REGEX

User = get_user_model()

PROTECTED_IDENTITY_FIELDS = {
    'id',
    'user',
    'user_id',
    'username',
    'role',
    'password',
    'confirm_password',
    'is_staff',
    'is_superuser',
    'is_active',
    'groups',
    'user_permissions',
    'profile_photo',
    'profile_photo_url',
    'created_at',
    'updated_at',
}

PERSONAL_EDITABLE_FIELDS = {'full_name', 'mobile_number', 'preferred_language'}
FARMER_EDITABLE_FIELDS = {
    'farm_name',
    'farmer_type',
    'farm_size',
    'farm_size_unit',
    'farming_experience_years',
    'primary_crops',
    'farming_method',
    'farm_description',
    'village',
    'mandal_taluk',
    'district',
    'state',
    'pin_code',
    'country',
}
CONSUMER_EDITABLE_FIELDS = {
    'house_number',
    'street_area',
    'landmark',
    'village_city',
    'mandal_taluk',
    'district',
    'state',
    'pin_code',
    'country',
    'preferred_categories',
    'organic_preference',
}
VALID_CATEGORY_KEYS = {key for key, _ in PRODUCT_CATEGORY_CHOICES}


def get_profile_choices():
    """Expose supported dropdown choices so frontend stays in sync with backend."""
    return {
        'languages': [
            {'value': value, 'label': label}
            for value, label in LanguagePreference.choices
        ],
        'farmer_types': [
            {'value': value, 'label': label}
            for value, label in FarmerProfile.FarmerType.choices
        ],
        'farm_size_units': [
            {'value': value, 'label': label}
            for value, label in FarmerProfile.FarmSizeUnit.choices
        ],
        'farming_methods': [
            {'value': value, 'label': label}
            for value, label in FarmerProfile.FarmingMethod.choices
        ],
        'product_categories': [
            {'value': value, 'label': label}
            for value, label in PRODUCT_CATEGORY_CHOICES
        ],
    }


def reject_disallowed_fields(raw_data, allowed_fields, current_email=''):
    """
    Explicitly reject unauthorized, protected, or unknown fields on profile PATCH.
    Allows sending back the user's own unchanged email, but rejects changing email.
    """
    if not isinstance(raw_data, dict):
        return

    errors = {}
    for key, value in raw_data.items():
        if key == 'email':
            submitted = str(value or '').strip().lower()
            if submitted and submitted != (current_email or '').strip().lower():
                errors['email'] = ['Email address cannot be changed through profile update.']
            continue
        if key in PROTECTED_IDENTITY_FIELDS:
            errors[key] = [f'Field "{key}" cannot be modified.']
        elif key not in allowed_fields:
            errors[key] = [f'Unexpected field "{key}".']

    if errors:
        raise serializers.ValidationError(errors)


def serialize_common_user(user):
    """Public profile summary for authenticated user (never exposes secrets or disk paths)."""
    profile = user.profile
    photo_url = None
    if profile.profile_photo and profile.profile_photo.name:
        photo_url = profile.profile_photo.url

    return {
        'id': user.id,
        'full_name': profile.full_name,
        'email': user.email,
        'mobile_number': profile.mobile_number,
        'role': profile.role,
        'preferred_language': profile.preferred_language,
        'preferred_language_label': profile.get_preferred_language_display(),
        'profile_photo_url': photo_url,
        'created_at': profile.created_at,
        'updated_at': profile.updated_at,
    }


class PersonalUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=False,
        trim_whitespace=True,
        error_messages={'blank': 'Full name cannot be empty.'},
    )
    mobile_number = serializers.CharField(
        max_length=10,
        required=False,
        allow_blank=False,
        trim_whitespace=True,
        error_messages={'blank': 'Mobile number cannot be empty.'},
    )
    preferred_language = serializers.ChoiceField(
        choices=LanguagePreference.choices,
        required=False,
        error_messages={'invalid_choice': 'Select a supported language preference.'},
    )

    def validate_full_name(self, value):
        cleaned = ' '.join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError('Full name must be at least 2 characters long.')
        return cleaned

    def validate_mobile_number(self, value):
        cleaned = value.strip()
        if not INDIAN_MOBILE_REGEX.fullmatch(cleaned):
            raise serializers.ValidationError(
                'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
            )
        user = self.context['user']
        if UserProfile.objects.filter(mobile_number=cleaned).exclude(user=user).exists():
            raise serializers.ValidationError('An account with this mobile number already exists.')
        return cleaned

    def save(self, **kwargs):
        user = self.context['user']
        profile = user.profile
        changed = False

        if 'full_name' in self.validated_data:
            full_name = self.validated_data['full_name']
            profile.full_name = full_name
            name_parts = full_name.split(' ', 1)
            user.first_name = name_parts[0][:150]
            user.last_name = (name_parts[1] if len(name_parts) > 1 else '')[:150]
            user.save(update_fields=['first_name', 'last_name'])
            changed = True

        if 'mobile_number' in self.validated_data:
            profile.mobile_number = self.validated_data['mobile_number']
            changed = True

        if 'preferred_language' in self.validated_data:
            profile.preferred_language = self.validated_data['preferred_language']
            changed = True

        if changed:
            profile.save()
        return profile


class FarmerProfileSerializer(serializers.ModelSerializer):
    farmer_type_label = serializers.CharField(source='get_farmer_type_display', read_only=True)
    farm_size_unit_label = serializers.CharField(source='get_farm_size_unit_display', read_only=True)
    farming_method_label = serializers.CharField(source='get_farming_method_display', read_only=True)

    class Meta:
        model = FarmerProfile
        fields = (
            'farm_name',
            'farmer_type',
            'farmer_type_label',
            'farm_size',
            'farm_size_unit',
            'farm_size_unit_label',
            'farming_experience_years',
            'primary_crops',
            'farming_method',
            'farming_method_label',
            'farm_description',
            'village',
            'mandal_taluk',
            'district',
            'state',
            'pin_code',
            'country',
            'updated_at',
        )
        read_only_fields = ('updated_at',)

    def validate_farm_name(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Farm name cannot be empty.')
        return cleaned

    def validate_farmer_type(self, value):
        if not value:
            raise serializers.ValidationError('Please select a farmer type.')
        return value

    def validate_farm_size(self, value):
        if value is None:
            raise serializers.ValidationError('Farm size is required.')
        if value <= Decimal('0'):
            raise serializers.ValidationError('Farm size must be greater than zero.')
        return value

    def validate_farming_experience_years(self, value):
        if value is None:
            raise serializers.ValidationError('Farming experience is required.')
        if value < 0:
            raise serializers.ValidationError('Farming experience cannot be negative.')
        if value > 90:
            raise serializers.ValidationError('Enter a realistic farming experience (0–90 years).')
        return value

    def validate_primary_crops(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Please enter at least one primary crop.')
        return cleaned

    def validate_farming_method(self, value):
        if not value:
            raise serializers.ValidationError('Please select a farming method.')
        return value

    def validate_village(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Village is required.')
        return cleaned

    def validate_mandal_taluk(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Mandal / Taluk is required.')
        return cleaned

    def validate_district(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('District is required.')
        return cleaned

    def validate_state(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('State is required.')
        return cleaned

    def validate_pin_code(self, value):
        cleaned = value.strip()
        if not INDIAN_PIN_REGEX.fullmatch(cleaned):
            raise serializers.ValidationError('PIN code must contain exactly 6 digits.')
        return cleaned

    def validate_country(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Country cannot be empty.')
        return cleaned

    def validate_farm_description(self, value):
        return value.strip()


class ConsumerProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsumerProfile
        fields = (
            'house_number',
            'street_area',
            'landmark',
            'village_city',
            'mandal_taluk',
            'district',
            'state',
            'pin_code',
            'country',
            'preferred_categories',
            'organic_preference',
            'updated_at',
        )
        read_only_fields = ('updated_at',)

    def validate_house_number(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('House number / Building is required.')
        return cleaned

    def validate_street_area(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Street / Area is required.')
        return cleaned

    def validate_village_city(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Village / City is required.')
        return cleaned

    def validate_district(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('District is required.')
        return cleaned

    def validate_state(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('State is required.')
        return cleaned

    def validate_pin_code(self, value):
        cleaned = value.strip()
        if not INDIAN_PIN_REGEX.fullmatch(cleaned):
            raise serializers.ValidationError('PIN code must contain exactly 6 digits.')
        return cleaned

    def validate_country(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError('Country cannot be empty.')
        return cleaned

    def validate_landmark(self, value):
        return value.strip()

    def validate_mandal_taluk(self, value):
        return value.strip()

    def validate_preferred_categories(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError('Preferred categories must be a list.')
        cleaned = []
        invalid = []
        for item in value:
            key = str(item).strip().upper()
            if key not in VALID_CATEGORY_KEYS:
                invalid.append(item)
            elif key not in cleaned:
                cleaned.append(key)
        if invalid:
            raise serializers.ValidationError(
                f'Unsupported product categories: {", ".join(map(str, invalid))}.'
            )
        return cleaned


def build_profile_payload(user, include_choices=True):
    """Build a consistent JSON payload for common, farmer, and consumer profile endpoints."""
    profile = user.profile
    role_profile = get_or_create_role_profile(user)

    payload = {
        'user': serialize_common_user(user),
        'completion': calculate_profile_completion(user),
    }

    if profile.role == UserProfile.Role.FARMER and role_profile is not None:
        payload['farmer_profile'] = FarmerProfileSerializer(role_profile).data
    elif profile.role == UserProfile.Role.CONSUMER and role_profile is not None:
        payload['consumer_profile'] = ConsumerProfileSerializer(role_profile).data

    if include_choices:
        payload['choices'] = get_profile_choices()

    return payload


def update_personal_and_role_profile(user, raw_data, role_serializer_cls=None, role_fields=None):
    """
    Atomically validate & save personal fields plus optional role-specific fields,
    strictly rejecting unauthorized or unknown keys before saving anything.
    """
    allowed_fields = set(PERSONAL_EDITABLE_FIELDS)
    if role_fields:
        allowed_fields.update(role_fields)

    reject_disallowed_fields(raw_data, allowed_fields, current_email=user.email)

    personal_data = {k: v for k, v in raw_data.items() if k in PERSONAL_EDITABLE_FIELDS}
    role_data = {k: v for k, v in raw_data.items() if role_fields and k in role_fields}

    errors = {}
    personal_serializer = PersonalUpdateSerializer(
        data=personal_data, partial=True, context={'user': user}
    )
    if not personal_serializer.is_valid():
        errors.update(personal_serializer.errors)

    role_serializer = None
    if role_serializer_cls is not None:
        instance = get_or_create_role_profile(user)
        role_serializer = role_serializer_cls(instance, data=role_data, partial=True)
        if not role_serializer.is_valid():
            errors.update(role_serializer.errors)

    if errors:
        raise serializers.ValidationError(errors)

    with transaction.atomic():
        if personal_data:
            personal_serializer.save()
        if role_serializer is not None and role_data:
            role_serializer.save()

    user.refresh_from_db()
    user.profile.refresh_from_db()
    return user
