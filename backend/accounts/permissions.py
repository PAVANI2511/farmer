from rest_framework.permissions import BasePermission
from .models import UserProfile


def _has_role(user, expected_role):
    if not user or not user.is_authenticated:
        return False
    profile = getattr(user, 'profile', None)
    return profile is not None and profile.role == expected_role


class IsFarmer(BasePermission):
    """Allow access only to authenticated users with the FARMER role."""

    message = 'Access restricted to Farmer accounts only.'

    def has_permission(self, request, view):
        return _has_role(request.user, UserProfile.Role.FARMER)


class IsConsumer(BasePermission):
    """Allow access only to authenticated users with the CONSUMER role."""

    message = 'Access restricted to Consumer accounts only.'

    def has_permission(self, request, view):
        return _has_role(request.user, UserProfile.Role.CONSUMER)
