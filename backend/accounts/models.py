from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q

from .storage import profile_photo_upload_path
from .validators import indian_mobile_validator, indian_pin_validator


class LanguagePreference(models.TextChoices):
    """Supported Indian language preferences (prepared for future Sarvam AI integration)."""

    ENGLISH = 'en', 'English'
    TELUGU = 'te', 'Telugu'
    HINDI = 'hi', 'Hindi'
    TAMIL = 'ta', 'Tamil'
    KANNADA = 'kn', 'Kannada'
    MALAYALAM = 'ml', 'Malayalam'
    MARATHI = 'mr', 'Marathi'
    BENGALI = 'bn', 'Bengali'
    GUJARATI = 'gu', 'Gujarati'
    PUNJABI = 'pa', 'Punjabi'
    ODIA = 'or', 'Odia'
    ASSAMESE = 'as', 'Assamese'
    URDU = 'ur', 'Urdu'
    SANSKRIT = 'sa', 'Sanskrit'
    NEPALI = 'ne', 'Nepali'
    KONKANI = 'kok', 'Konkani'
    KASHMIRI = 'ks', 'Kashmiri'
    SINDHI = 'sd', 'Sindhi'
    MAITHILI = 'mai', 'Maithili'
    SANTALI = 'sat', 'Santali'
    MANIPURI = 'mni', 'Manipuri'
    BODO = 'brx', 'Bodo'
    DOGRI = 'doi', 'Dogri'


PRODUCT_CATEGORY_CHOICES = [
    ('VEGETABLES', 'Vegetables'),
    ('FRUITS', 'Fruits'),
    ('GRAINS', 'Grains & Cereals'),
    ('PULSES', 'Pulses & Lentils'),
    ('SPICES', 'Spices & Herbs'),
    ('DAIRY', 'Dairy Products'),
    ('OILSEEDS', 'Oilseeds & Edible Oils'),
    ('HONEY', 'Honey & Natural Products'),
]


class UserProfile(models.Model):
    """
    Extends Django's built-in auth.User without modifying AUTH_USER_MODEL.
    Stores shared personal data, role, language preference, and profile photo.
    """

    class Role(models.TextChoices):
        FARMER = 'FARMER', 'Farmer'
        CONSUMER = 'CONSUMER', 'Consumer'

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='profile',
    )
    full_name = models.CharField(max_length=150)
    mobile_number = models.CharField(
        max_length=10,
        unique=True,
        validators=[indian_mobile_validator],
    )
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
    )
    preferred_language = models.CharField(
        max_length=10,
        choices=LanguagePreference.choices,
        default=LanguagePreference.ENGLISH,
    )
    profile_photo = models.ImageField(
        upload_to=profile_photo_upload_path,
        blank=True,
        null=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounts_userprofile'
        verbose_name = 'User Profile'
        verbose_name_plural = 'User Profiles'
        constraints = [
            models.CheckConstraint(
                condition=Q(role__in=['FARMER', 'CONSUMER']),
                name='accounts_userprofile_valid_public_role',
            ),
        ]

    def __str__(self):
        return f'{self.full_name} ({self.role})'


class FarmerProfile(models.Model):
    """Role-specific farm details and farm location linked OneToOne to auth.User."""

    class FarmerType(models.TextChoices):
        MARGINAL = 'MARGINAL', 'Marginal Farmer (< 1 hectare)'
        SMALL = 'SMALL', 'Small Farmer (1–2 hectares)'
        MEDIUM = 'MEDIUM', 'Medium Farmer (2–10 hectares)'
        LARGE = 'LARGE', 'Large Farmer (> 10 hectares)'
        ORGANIC_GROWER = 'ORGANIC_GROWER', 'Organic Grower'
        FPO = 'FPO', 'Farmer Producer Organization (FPO)'

    class FarmSizeUnit(models.TextChoices):
        ACRES = 'ACRES', 'Acres'
        HECTARES = 'HECTARES', 'Hectares'

    class FarmingMethod(models.TextChoices):
        ORGANIC = 'ORGANIC', 'Organic'
        CONVENTIONAL = 'CONVENTIONAL', 'Conventional'
        MIXED = 'MIXED', 'Mixed'

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='farmer_profile',
    )
    # Farm Information
    farm_name = models.CharField(max_length=150, blank=True, default='')
    farmer_type = models.CharField(
        max_length=30,
        choices=FarmerType.choices,
        blank=True,
        default='',
    )
    farm_size = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    farm_size_unit = models.CharField(
        max_length=10,
        choices=FarmSizeUnit.choices,
        default=FarmSizeUnit.ACRES,
    )
    farming_experience_years = models.PositiveIntegerField(null=True, blank=True)
    primary_crops = models.CharField(max_length=300, blank=True, default='')
    farming_method = models.CharField(
        max_length=20,
        choices=FarmingMethod.choices,
        blank=True,
        default='',
    )
    farm_description = models.TextField(max_length=1000, blank=True, default='')

    # Farm Location
    village = models.CharField(max_length=120, blank=True, default='')
    mandal_taluk = models.CharField(max_length=120, blank=True, default='')
    district = models.CharField(max_length=120, blank=True, default='')
    state = models.CharField(max_length=120, blank=True, default='')
    pin_code = models.CharField(
        max_length=6,
        blank=True,
        default='',
        validators=[indian_pin_validator],
    )
    country = models.CharField(max_length=80, default='India')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounts_farmerprofile'
        verbose_name = 'Farmer Profile'
        verbose_name_plural = 'Farmer Profiles'
        constraints = [
            models.CheckConstraint(
                condition=Q(farm_size__isnull=True) | Q(farm_size__gt=0),
                name='accounts_farmerprofile_positive_farm_size',
            ),
            models.CheckConstraint(
                condition=Q(farm_size_unit__in=['ACRES', 'HECTARES']),
                name='accounts_farmerprofile_valid_size_unit',
            ),
            models.CheckConstraint(
                condition=Q(farming_method__in=['', 'ORGANIC', 'CONVENTIONAL', 'MIXED']),
                name='accounts_farmerprofile_valid_farming_method',
            ),
        ]

    def __str__(self):
        return f'FarmerProfile({self.user.email})'


class ConsumerProfile(models.Model):
    """Role-specific delivery address and preferences linked OneToOne to auth.User."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='consumer_profile',
    )
    # Delivery Information
    house_number = models.CharField(max_length=150, blank=True, default='')
    street_area = models.CharField(max_length=200, blank=True, default='')
    landmark = models.CharField(max_length=150, blank=True, default='')
    village_city = models.CharField(max_length=120, blank=True, default='')
    mandal_taluk = models.CharField(max_length=120, blank=True, default='')
    district = models.CharField(max_length=120, blank=True, default='')
    state = models.CharField(max_length=120, blank=True, default='')
    pin_code = models.CharField(
        max_length=6,
        blank=True,
        default='',
        validators=[indian_pin_validator],
    )
    country = models.CharField(max_length=80, default='India')

    # Consumer Preferences (optional)
    preferred_categories = models.JSONField(default=list, blank=True)
    organic_preference = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'accounts_consumerprofile'
        verbose_name = 'Consumer Profile'
        verbose_name_plural = 'Consumer Profiles'

    def __str__(self):
        return f'ConsumerProfile({self.user.email})'
