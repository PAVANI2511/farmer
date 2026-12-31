from rest_framework.permissions import BasePermission


class IsProductOwner(BasePermission):
    """Allow object-level access only to the Farmer who owns the product listing."""

    message = 'You do not have permission to access or modify this product.'

    def has_object_permission(self, request, view, obj):
        return bool(
            request.user
            and request.user.is_authenticated
            and obj.farmer_id == request.user.id
        )
