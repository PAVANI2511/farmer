from django.urls import path
from .views import (
    ConsumerStatusView,
    FarmerStatusView,
    LoginView,
    LogoutView,
    MeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    PasswordResetValidateView,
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
    path('password-reset/request/', PasswordResetRequestView.as_view(), name='auth-password-reset-request'),
    path('password-reset/validate/', PasswordResetValidateView.as_view(), name='auth-password-reset-validate'),
    path('password-reset/confirm/', PasswordResetConfirmView.as_view(), name='auth-password-reset-confirm'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('farmer/status/', FarmerStatusView.as_view(), name='auth-farmer-status'),
    path('consumer/status/', ConsumerStatusView.as_view(), name='auth-consumer-status'),
]
