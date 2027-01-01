from rest_framework.permissions import BasePermission


class IsNegotiationParticipant(BasePermission):
    """Allow access only to the participating Consumer or Farmer of a Negotiation."""

    message = 'You do not have permission to access this negotiation.'

    def has_object_permission(self, request, view, obj):
        return request.user.id in (obj.consumer_id, obj.farmer_id)
