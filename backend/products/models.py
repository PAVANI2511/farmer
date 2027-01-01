from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q

from .storage import product_image_upload_path


class Category(models.Model):
    """Maintainable agricultural product category table."""

    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True)
    description = models.TextField(max_length=300, blank=True, default='')
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'products_category'
        verbose_name = 'Category'
        verbose_name_plural = 'Categories'
        ordering = ['display_order', 'name']

    def __str__(self):
        return self.name


class Product(models.Model):
    """Agricultural product listing owned by an authenticated Farmer user."""

    class Unit(models.TextChoices):
        KG = 'KG', 'kg'
        GRAM = 'GRAM', 'gram'
        LITRE = 'LITRE', 'litre'
        PIECE = 'PIECE', 'piece'
        DOZEN = 'DOZEN', 'dozen'
        QUINTAL = 'QUINTAL', 'quintal'

    farmer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='products',
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='products',
    )
    name = models.CharField(max_length=150)
    description = models.TextField(max_length=2000)
    image = models.ImageField(
        upload_to=product_image_upload_path,
        blank=True,
        null=True,
    )
    price_per_unit = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.01'))],
    )
    available_quantity = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal('0.00'))],
    )
    unit = models.CharField(
        max_length=20,
        choices=Unit.choices,
    )
    harvest_date = models.DateField(null=True, blank=True)
    is_organic = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    is_negotiable = models.BooleanField(default=True)
    source_language = models.CharField(max_length=10, default='en-IN')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'products_product'
        verbose_name = 'Product'
        verbose_name_plural = 'Products'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['farmer', '-created_at'], name='prod_farmer_created_idx'),
            models.Index(fields=['farmer', 'is_active'], name='prod_farmer_active_idx'),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(price_per_unit__gt=0),
                name='products_product_positive_price',
            ),
            models.CheckConstraint(
                condition=Q(available_quantity__gte=0),
                name='products_product_non_negative_qty',
            ),
            models.CheckConstraint(
                condition=Q(unit__in=['KG', 'GRAM', 'LITRE', 'PIECE', 'DOZEN', 'QUINTAL']),
                name='products_product_valid_unit',
            ),
        ]

    @property
    def in_stock(self):
        return self.available_quantity > 0

    def __str__(self):
        return f'{self.name} ({self.farmer.email})'
