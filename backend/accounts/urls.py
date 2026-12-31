from django.urls import path
from .views import (
    ConsumerStatusView,
    FarmerStatusView,
    LoginView,
    LogoutView,
    MeView,
    RegisterView,
    TokenRefreshCookieView,
    csrf_token_view,
)

urlpatterns = [
    path('csrf/', csrf_token_view, name='auth-csrf'),
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('token/refresh/', TokenRefreshCookieView.as_view(), name='auth-token-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('farmer/status/', FarmerStatusView.as_view(), name='auth-farmer-status'),
    path('consumer/status/', ConsumerStatusView.as_view(), name='auth-consumer-status'),
]
