from rest_framework.permissions import BasePermission


class IsOrderParticipant(BasePermission):
    """Allow access only to the participating Consumer or Farmer of an Order."""

    message = 'You do not have permission to access this order.'

    def has_object_permission(self, request, view, obj):
        return request.user.id in (obj.consumer_id, obj.farmer_id)
