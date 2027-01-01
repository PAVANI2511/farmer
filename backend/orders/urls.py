from django.urls import path
from .views import (
    ConsumerOrderListView,
    FarmerOrderListView,
    FarmerOrderSummaryView,
    OrderAcceptView,
    OrderCancelView,
    OrderConfirmationView,
    OrderCreateView,
    OrderDetailView,
    OrderFulfillmentStatusView,
    OrderHistoryView,
    OrderNotificationListView,
    OrderNotificationMarkAllReadView,
    OrderNotificationMarkReadView,
    OrderRejectView,
)

urlpatterns = [
    path('', OrderCreateView.as_view(), name='order-create'),
    path('consumer/', ConsumerOrderListView.as_view(), name='consumer-orders'),
    path('farmer/', FarmerOrderListView.as_view(), name='farmer-orders'),
    path('farmer/summary/', FarmerOrderSummaryView.as_view(), name='farmer-order-summary'),
    path('notifications/', OrderNotificationListView.as_view(), name='order-notifications'),
    path('notifications/read-all/', OrderNotificationMarkAllReadView.as_view(), name='order-notifications-read-all'),
    path('notifications/<int:pk>/read/', OrderNotificationMarkReadView.as_view(), name='order-notification-read'),
    path('<int:pk>/', OrderDetailView.as_view(), name='order-detail'),
    path('<int:pk>/history/', OrderHistoryView.as_view(), name='order-history'),
    path('<int:pk>/confirmation/', OrderConfirmationView.as_view(), name='order-confirmation'),
    path('<int:pk>/accept/', OrderAcceptView.as_view(), name='order-accept'),
    path('<int:pk>/reject/', OrderRejectView.as_view(), name='order-reject'),
    path('<int:pk>/cancel/', OrderCancelView.as_view(), name='order-cancel'),
    path('<int:pk>/status/', OrderFulfillmentStatusView.as_view(), name='order-fulfillment-status'),
]
