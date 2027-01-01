from django.contrib import admin
from .models import Order, OrderNotification, OrderStatusHistory


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        'order_number',
        'product_name_snapshot',
        'consumer',
        'farmer',
        'quantity',
        'unit_price',
        'total_amount',
        'order_source',
        'status',
        'payment_status',
        'created_at',
    )
    list_filter = ('status', 'order_source', 'payment_status', 'created_at')
    search_fields = ('order_number', 'product_name_snapshot')
    readonly_fields = ('order_number', 'created_at', 'updated_at', 'accepted_at', 'delivered_at')


@admin.register(OrderStatusHistory)
class OrderStatusHistoryAdmin(admin.ModelAdmin):
    list_display = ('order', 'previous_status', 'new_status', 'actor_role', 'created_at')
    list_filter = ('new_status', 'actor_role')


@admin.register(OrderNotification)
class OrderNotificationAdmin(admin.ModelAdmin):
    list_display = ('recipient', 'order', 'event_type', 'title', 'is_read', 'created_at')
    list_filter = ('event_type', 'is_read')
