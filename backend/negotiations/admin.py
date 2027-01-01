from django.contrib import admin
from .models import Negotiation, NegotiationHistory, NegotiationNotification


@admin.register(Negotiation)
class NegotiationAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'product_name_snapshot',
        'consumer',
        'farmer',
        'original_price',
        'current_offered_price',
        'agreed_price',
        'requested_quantity',
        'status',
        'expires_at',
    )
    list_filter = ('status', 'created_at')
    search_fields = ('product_name_snapshot',)


@admin.register(NegotiationHistory)
class NegotiationHistoryAdmin(admin.ModelAdmin):
    list_display = ('id', 'negotiation', 'sender_role', 'action', 'offered_price', 'quantity', 'new_status', 'created_at')
    list_filter = ('sender_role', 'action')


@admin.register(NegotiationNotification)
class NegotiationNotificationAdmin(admin.ModelAdmin):
    list_display = ('id', 'recipient', 'event_type', 'title', 'is_read', 'created_at')
    list_filter = ('event_type', 'is_read')
