from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from .models import Negotiation, NegotiationHistory, NegotiationNotification


def get_expiry_timestamp():
    hours = int(getattr(settings, 'NEGOTIATION_EXPIRY_HOURS', 48))
    return timezone.now() + timedelta(hours=hours)


def create_notification(recipient, negotiation, event_type, title, message):
    return NegotiationNotification.objects.create(
        recipient=recipient,
        negotiation=negotiation,
        event_type=event_type,
        title=title[:150],
        message=message[:400],
    )


def expire_negotiation_if_needed(negotiation):
    """
    Lazily expire an active negotiation once expires_at has passed.
    Caller must hold a select_for_update() lock inside transaction.atomic().
    Returns True if the negotiation transitioned to EXPIRED.
    """
    if negotiation.status in Negotiation.ACTIVE_STATUSES and timezone.now() >= negotiation.expires_at:
        prev_status = negotiation.status
        negotiation.status = Negotiation.Status.EXPIRED
        negotiation.save(update_fields=['status', 'updated_at'])

        NegotiationHistory.objects.create(
            negotiation=negotiation,
            actor=None,
            sender_role=NegotiationHistory.SenderRole.SYSTEM,
            action=NegotiationHistory.Action.EXPIRED,
            offered_price=negotiation.current_offered_price,
            quantity=negotiation.requested_quantity,
            message='Negotiation expired automatically because the offer window ended.',
            previous_status=prev_status,
            new_status=Negotiation.Status.EXPIRED,
        )

        msg = (
            f'The negotiation for {negotiation.product_name_snapshot} '
            f'(₹{negotiation.current_offered_price}/{negotiation.unit_label_snapshot}) has expired.'
        )
        create_notification(
            recipient=negotiation.consumer,
            negotiation=negotiation,
            event_type=NegotiationNotification.EventType.EXPIRED,
            title='Negotiation Expired',
            message=msg,
        )
        create_notification(
            recipient=negotiation.farmer,
            negotiation=negotiation,
            event_type=NegotiationNotification.EventType.EXPIRED,
            title='Negotiation Expired',
            message=msg,
        )
        return True
    return False
