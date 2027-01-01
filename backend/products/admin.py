from django.contrib import admin
from .models import Category, Product


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('display_order', 'name', 'slug', 'is_active', 'created_at')
    list_filter = ('is_active',)
    search_fields = ('name', 'slug')
    prepopulated_fields = {'slug': ('name',)}
    ordering = ('display_order', 'name')


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'name',
        'category',
        'get_farmer_email',
        'price_per_unit',
        'available_quantity',
        'unit',
        'is_organic',
        'is_active',
        'is_negotiable',
        'created_at',
    )
    list_filter = ('category', 'unit', 'is_organic', 'is_active', 'is_negotiable', 'created_at')
    search_fields = ('name', 'description', 'farmer__email')
    readonly_fields = ('created_at', 'updated_at')

    @admin.display(description='Farmer', ordering='farmer__email')
    def get_farmer_email(self, obj):
        return obj.farmer.email
