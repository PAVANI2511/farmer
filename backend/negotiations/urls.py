from django.urls import path
from .views import (
    ConsumerNegotiationListView,
    FarmerNegotiationListView,
    FarmerNegotiationSummaryView,
    NegotiationAcceptView,
    NegotiationCounterofferView,
    NegotiationCreateView,
    NegotiationDetailView,
    NegotiationHistoryView,
    NegotiationRejectView,
    NegotiationReviseView,
    NegotiationWithdrawView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
)

urlpatterns = [
    path('', NegotiationCreateView.as_view(), name='negotiation-create'),
    path('consumer/', ConsumerNegotiationListView.as_view(), name='consumer-negotiations'),
    path('farmer/', FarmerNegotiationListView.as_view(), name='farmer-negotiations'),
    path('farmer/summary/', FarmerNegotiationSummaryView.as_view(), name='farmer-negotiation-summary'),
    path('notifications/', NotificationListView.as_view(), name='negotiation-notifications'),
    path('notifications/read-all/', NotificationMarkAllReadView.as_view(), name='negotiation-notifications-read-all'),
    path('notifications/<int:pk>/read/', NotificationMarkReadView.as_view(), name='negotiation-notification-read'),
    path('<int:pk>/', NegotiationDetailView.as_view(), name='negotiation-detail'),
    path('<int:pk>/history/', NegotiationHistoryView.as_view(), name='negotiation-history'),
    path('<int:pk>/accept/', NegotiationAcceptView.as_view(), name='negotiation-accept'),
    path('<int:pk>/reject/', NegotiationRejectView.as_view(), name='negotiation-reject'),
    path('<int:pk>/counteroffer/', NegotiationCounterofferView.as_view(), name='negotiation-counteroffer'),
    path('<int:pk>/revise/', NegotiationReviseView.as_view(), name='negotiation-revise'),
    path('<int:pk>/withdraw/', NegotiationWithdrawView.as_view(), name='negotiation-withdraw'),
]
