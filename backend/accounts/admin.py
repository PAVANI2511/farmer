from django.contrib import admin
from .models import ConsumerProfile, FarmerProfile, UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'full_name',
        'get_email',
        'mobile_number',
        'role',
        'preferred_language',
        'created_at',
    )
    list_filter = ('role', 'preferred_language', 'created_at')
    search_fields = ('full_name', 'user__email', 'mobile_number')
    readonly_fields = ('created_at', 'updated_at')

    @admin.display(description='Email', ordering='user__email')
    def get_email(self, obj):
        return obj.user.email


@admin.register(FarmerProfile)
class FarmerProfileAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'get_email',
        'farm_name',
        'farmer_type',
        'farming_method',
        'district',
        'state',
        'pin_code',
    )
    list_filter = ('farmer_type', 'farming_method', 'state')
    search_fields = ('user__email', 'farm_name', 'village', 'district', 'pin_code')
    readonly_fields = ('created_at', 'updated_at')

    @admin.display(description='Email', ordering='user__email')
    def get_email(self, obj):
        return obj.user.email


@admin.register(ConsumerProfile)
class ConsumerProfileAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'get_email',
        'village_city',
        'district',
        'state',
        'pin_code',
        'organic_preference',
    )
    list_filter = ('organic_preference', 'state')
    search_fields = ('user__email', 'village_city', 'district', 'pin_code')
    readonly_fields = ('created_at', 'updated_at')

    @admin.display(description='Email', ordering='user__email')
    def get_email(self, obj):
        return obj.user.email
