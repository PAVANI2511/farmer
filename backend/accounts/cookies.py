from django.conf import settings


def set_refresh_cookie(response, refresh_token):
    """Attach the JWT refresh token as an HttpOnly cookie."""
    max_age = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())
    response.set_cookie(
        key=settings.JWT_COOKIE_NAME,
        value=str(refresh_token),
        max_age=max_age,
        httponly=True,
        secure=settings.JWT_COOKIE_SECURE,
        samesite=settings.JWT_COOKIE_SAMESITE,
        path=settings.JWT_COOKIE_PATH,
    )


def clear_refresh_cookie(response):
    """Delete the HttpOnly JWT refresh token cookie."""
    response.delete_cookie(
        key=settings.JWT_COOKIE_NAME,
        path=settings.JWT_COOKIE_PATH,
        samesite=settings.JWT_COOKIE_SAMESITE,
    )
