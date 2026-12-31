from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import update_last_login
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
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
from rest_framework_simplejwt.tokens import RefreshToken

from .cookies import clear_refresh_cookie, set_refresh_cookie
from .permissions import IsConsumer, IsFarmer
from .serializers import LoginSerializer, RegisterSerializer, UserSerializer

User = get_user_model()


def _enforce_csrf(request):
    """Enforce Django CSRF validation on endpoints authenticated by HttpOnly cookie."""
    check = CSRFCheck(lambda req: None)
    check.process_request(request._request)
    reason = check.process_view(request._request, None, (), {})
    if reason:
        raise PermissionDenied(f'CSRF verification failed: {reason}')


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
        refresh = RefreshToken.for_user(user)
        update_last_login(None, user)

        response = Response(
            {
                'message': 'Account created successfully.',
                'access': str(refresh.access_token),
                'user': UserSerializer(profile).data,
            },
            status=status.HTTP_201_CREATED,
        )
        set_refresh_cookie(response, refresh)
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
        refresh = RefreshToken.for_user(user)
        update_last_login(None, user)

        response = Response(
            {
                'message': 'Login successful.',
                'access': str(refresh.access_token),
                'user': UserSerializer(profile).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, refresh)
        get_token(request)
        return response


class TokenRefreshCookieView(APIView):
    """
    Rotate the JWT refresh token stored in an HttpOnly cookie, blacklist the
    previous refresh token, and return a fresh short-lived access token.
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
            user = User.objects.select_related('profile').filter(id=user_id, is_active=True).first()
            if user is None or not hasattr(user, 'profile'):
                raise TokenError('User not found or inactive.')

            # Rotate: blacklist old refresh token and issue a brand new token pair
            if settings.SIMPLE_JWT.get('BLACKLIST_AFTER_ROTATION', True):
                old_refresh.blacklist()

            new_refresh = RefreshToken.for_user(user)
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
                'user': UserSerializer(user.profile).data,
            },
            status=status.HTTP_200_OK,
        )
        set_refresh_cookie(response, new_refresh)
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
