from django.conf import settings


def set_refresh_cookie(response, refresh_token, remember_me=False):
    """
    Attach the JWT refresh token as an HttpOnly cookie.
    - When remember_me=True: persistent cookie for JWT_REMEMBER_ME_DAYS.
    - When remember_me=False: browser-session cookie (max_age=None).
    """
    max_age = (
        int(settings.JWT_REMEMBER_ME_DAYS) * 24 * 60 * 60
        if remember_me
        else None
    )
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
    """Delete the HttpOnly JWT refresh token cookie (session or remembered)."""
    response.delete_cookie(
        key=settings.JWT_COOKIE_NAME,
        path=settings.JWT_COOKIE_PATH,
        samesite=settings.JWT_COOKIE_SAMESITE,
    )
