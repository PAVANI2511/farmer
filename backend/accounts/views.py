from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import update_last_login
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.db import transaction
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.authentication import CSRFCheck
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from .cookies import clear_refresh_cookie, set_refresh_cookie
from .permissions import IsConsumer, IsFarmer
from .serializers import (
    ALLOWED_PUBLIC_ROLES,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    UserSerializer,
)

User = get_user_model()
GENERIC_RESET_MESSAGE = (
    'If an account exists with that email address, we have sent a password reset link.'
)
INVALID_RESET_LINK_MESSAGE = (
    'This password reset link is invalid or has expired. Please request a new one.'
)


def _enforce_csrf(request):
    """Enforce Django CSRF validation on endpoints authenticated by HttpOnly cookie."""
    check = CSRFCheck(lambda req: None)
    check.process_request(request._request)
    reason = check.process_view(request._request, None, (), {})
    if reason:
        raise PermissionDenied(f'CSRF verification failed: {reason}')


def _issue_refresh_token(user, remember_me=False):
    """Create a SimpleJWT RefreshToken carrying the signed remember_me claim."""
    refresh = RefreshToken.for_user(user)
    refresh['remember_me'] = bool(remember_me)
    if remember_me:
        refresh.set_exp(lifetime=timedelta(days=int(settings.JWT_REMEMBER_ME_DAYS)))
    return refresh


def _resolve_user_from_reset_token(uid, token):
    """Safely decode uid and verify single-use, expiring Django reset token."""
    if not uid or not token:
        return None
    try:
        user_id = force_str(urlsafe_base64_decode(uid))
        user = User.objects.select_related('profile').filter(pk=user_id, is_active=True).first()
    except (TypeError, ValueError, OverflowError):
        return None

    if user is None or not hasattr(user, 'profile'):
        return None
    if user.profile.role not in ALLOWED_PUBLIC_ROLES:
        return None
    if not default_token_generator.check_token(user, token):
        return None
    return user


def _blacklist_all_user_refresh_tokens(user):
    """Invalidate all existing refresh sessions for a user after password reset."""
    tokens = OutstandingToken.objects.filter(user=user)
    for token in tokens:
        BlacklistedToken.objects.get_or_create(token=token)


@api_view(['GET'])
@authentication_classes([])
@permission_classes([AllowAny])
@ensure_csrf_cookie
def csrf_token_view(request):
    """Issue a CSRF cookie and return the token for SPA requests."""
    return Response(
        {'detail': 'CSRF cookie set.', 'csrfToken': get_token(request)},
        status=status.HTTP_200_OK,
    )


@method_decorator(ensure_csrf_cookie, name='dispatch')
class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_register'

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        profile = serializer.save()
        user = profile.user
        refresh = _issue_refresh_token(user, remember_me=False)
        update_last_login(None, user)

        response = Response(
            {
                'message': 'Account created successfully.',
                'access': str(refresh.access_token),
                'user': UserSerializer(profile).data,
            },
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(response, refresh, remember_me=False)
        get_token(request)
        return response


@method_decorator(ensure_csrf_cookie, name='dispatch')
class LoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_login'

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data['user']
        profile = serializer.validated_data['profile']
        remember_me = serializer.validated_data.get('remember_me', False)

        refresh = _issue_refresh_token(user, remember_me=remember_me)
        update_last_login(None, user)

        response = Response(
            {
                'message': 'Login successful.',
                'access': str(refresh.access_token),
                'remember_me': remember_me,
                'user': UserSerializer(profile).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, refresh, remember_me=remember_me)
        get_token(request)
        return response


class TokenRefreshCookieView(APIView):
    """
    Rotate the JWT refresh token stored in an HttpOnly cookie, preserve its
    signed remember_me persistence flag, blacklist the previous token, and
    return a fresh short-lived access token.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_refresh'

    def post(self, request):
        _enforce_csrf(request)

        raw_refresh = request.COOKIES.get(settings.JWT_COOKIE_NAME)
        if not raw_refresh:
            return Response(
                {'detail': 'Refresh token missing. Please log in again.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            old_refresh = RefreshToken(raw_refresh)
            user_id = old_refresh.get(settings.SIMPLE_JWT.get('USER_ID_CLAIM', 'user_id'))
            remember_me = bool(old_refresh.get('remember_me', False))

            user = User.objects.select_related('profile').filter(id=user_id, is_active=True).first()
            if user is None or not hasattr(user, 'profile'):
                raise TokenError('User not found or inactive.')

            # Rotate: blacklist old refresh token and issue a brand new token pair
            if settings.SIMPLE_JWT.get('BLACKLIST_AFTER_ROTATION', True):
                old_refresh.blacklist()

            new_refresh = _issue_refresh_token(user, remember_me=remember_me)
            new_access = str(new_refresh.access_token)
        except TokenError:
            response = Response(
                {'detail': 'Session expired or invalid. Please log in again.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
            clear_refresh_cookie(response)
            return response

        response = Response(
            {
                'access': new_access,
                'remember_me': remember_me,
                'user': UserSerializer(user.profile).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, new_refresh, remember_me=remember_me)
        return response


class LogoutView(APIView):
    """Blacklist the current HttpOnly refresh token and clear the cookie."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_logout'

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.JWT_COOKIE_NAME)
        if raw_refresh:
            _enforce_csrf(request)
            try:
                token = RefreshToken(raw_refresh)
                token.blacklist()
            except TokenError:
                # Token already expired or blacklisted — still clear the cookie cleanly
                pass

        response = Response(
            {'message': 'Logged out successfully.'},
            status=status.HTTP_200_OK,
        )
        clear_refresh_cookie(response)
        return response


class PasswordResetRequestView(APIView):
    """
    Accept an email address and send a single-use, expiring password reset link
    via Django's configured EMAIL_BACKEND. Always returns the same generic message
    to prevent account enumeration.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_password_reset'

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data['email']
        user = User.objects.select_related('profile').filter(email__iexact=email, is_active=True).first()

        if user is not None and hasattr(user, 'profile') and user.profile.role in ALLOWED_PUBLIC_ROLES:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_url = f'{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}'
            expiry_minutes = max(1, int(settings.PASSWORD_RESET_TIMEOUT) // 60)

            subject = 'Reset Your Farmer Marketplace Password'
            message = (
                f'Hello {user.profile.full_name},\n\n'
                'We received a request to reset the password for your Farmer Marketplace account.\n\n'
                f'Use this single-use link (valid for {expiry_minutes} minutes) to set a new password:\n'
                f'{reset_url}\n\n'
                'If you did not request a password reset, you can safely ignore this email.\n\n'
                '— Farmer Marketplace Team'
            )
            send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )

        return Response(
            {'message': GENERIC_RESET_MESSAGE},
            status=status.HTTP_200_OK,
        )


class PasswordResetValidateView(APIView):
    """Check whether a password reset link is currently valid before showing the form."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_password_reset_confirm'

    def get(self, request):
        uid = request.query_params.get('uid', '')
        token = request.query_params.get('token', '')
        user = _resolve_user_from_reset_token(uid, token)
        if user is None:
            return Response(
                {'valid': False, 'detail': INVALID_RESET_LINK_MESSAGE},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({'valid': True}, status=status.HTTP_200_OK)


class PasswordResetConfirmView(APIView):
    """
    Validate the single-use expiring token, apply Django password validators,
    update the password atomically, invalidate all existing JWT refresh sessions,
    and clear any existing refresh cookie.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_password_reset_confirm'

    def post(self, request):
        uid = request.data.get('uid', '')
        token = request.data.get('token', '')
        user = _resolve_user_from_reset_token(uid, token)
        if user is None:
            return Response(
                {'detail': INVALID_RESET_LINK_MESSAGE},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PasswordResetConfirmSerializer(
            data=request.data,
            context={'user': user},
        )
        serializer.is_valid(raise_exception=True)

        with transaction.atomic():
            user.set_password(serializer.validated_data['new_password'])
            user.save(update_fields=['password'])
            _blacklist_all_user_refresh_tokens(user)

        response = Response(
            {'message': 'Password reset successfully. Please log in with your new password.'},
            status=status.HTTP_200_OK,
        )
        clear_refresh_cookie(response)
        return response


class MeView(APIView):
    """Return the currently authenticated user's profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = getattr(request.user, 'profile', None)
        if profile is None:
            return Response(
                {'detail': 'User profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {'user': UserSerializer(profile).data},
            status=status.HTTP_200_OK,
        )


class FarmerStatusView(APIView):
    """Role-protected endpoint verifying backend FARMER access enforcement."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        return Response(
            {
                'status': 'authorized',
                'role': request.user.profile.role,
                'message': f'Welcome, {request.user.profile.full_name}. Farmer access verified.',
            },
            status=status.HTTP_200_OK,
        )


class ConsumerStatusView(APIView):
    """Role-protected endpoint verifying backend CONSUMER access enforcement."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def get(self, request):
        return Response(
            {
                'status': 'authorized',
                'role': request.user.profile.role,
                'message': f'Welcome, {request.user.profile.full_name}. Consumer access verified.',
            },
            status=status.HTTP_200_OK,
        )
