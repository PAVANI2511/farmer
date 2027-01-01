from decimal import Decimal

from rest_framework import serializers

from products.models import Product

from .models import Negotiation, NegotiationHistory, NegotiationNotification


def _display_name(user):
    profile = getattr(user, 'profile', None)
    return profile.full_name if profile else user.get_full_name()


def _farmer_location(user):
    fp = getattr(user, 'farmer_profile', None)
    if not fp:
        return ''
    return ', '.join([p for p in (fp.district, fp.state) if p])


def _farm_name(user):
    fp = getattr(user, 'farmer_profile', None)
    return fp.farm_name if fp else ''


class NegotiationCreateSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(
        error_messages={
            'required': 'Product ID is required.',
            'invalid': 'Enter a valid product ID.',
        }
    )
    offered_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        error_messages={
            'required': 'Offered price is required.',
            'invalid': 'Enter a valid offered price.',
            'max_whole_digits': 'Offered price is too large.',
            'max_digits': 'Offered price is too large.',
            'max_decimal_places': 'Offered price can have at most 2 decimal places.',
        },
    )
    requested_quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        error_messages={
            'required': 'Requested quantity is required.',
            'invalid': 'Enter a valid quantity.',
            'max_whole_digits': 'Requested quantity is too large.',
            'max_digits': 'Requested quantity is too large.',
            'max_decimal_places': 'Quantity can have at most 2 decimal places.',
        },
    )
    message = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
        error_messages={'max_length': 'Message cannot exceed 500 characters.'},
    )

    def validate_offered_price(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('Offered price must be greater than zero.')
        return value

    def validate_requested_quantity(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('Requested quantity must be greater than zero.')
        return value


class NegotiationOfferActionSerializer(serializers.Serializer):
    offered_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        error_messages={
            'required': 'Offered price is required.',
            'invalid': 'Enter a valid offered price.',
            'max_whole_digits': 'Offered price is too large.',
            'max_digits': 'Offered price is too large.',
            'max_decimal_places': 'Offered price can have at most 2 decimal places.',
        },
    )
    requested_quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        error_messages={
            'invalid': 'Enter a valid quantity.',
            'max_whole_digits': 'Requested quantity is too large.',
            'max_digits': 'Requested quantity is too large.',
            'max_decimal_places': 'Quantity can have at most 2 decimal places.',
        },
    )
    message = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
        error_messages={'max_length': 'Message cannot exceed 500 characters.'},
    )

    def validate_offered_price(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('Offered price must be greater than zero.')
        return value

    def validate_requested_quantity(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('Requested quantity must be greater than zero.')
        return value


class NegotiationMessageActionSerializer(serializers.Serializer):
    message = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
        error_messages={'max_length': 'Message cannot exceed 500 characters.'},
    )


class NegotiationHistorySerializer(serializers.ModelSerializer):
    sender_role_label = serializers.CharField(source='get_sender_role_display', read_only=True)
    action_label = serializers.CharField(source='get_action_display', read_only=True)
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = NegotiationHistory
        fields = (
            'id',
            'sender_role',
            'sender_role_label',
            'actor_name',
            'action',
            'action_label',
            'offered_price',
            'quantity',
            'message',
            'previous_status',
            'new_status',
            'created_at',
        )
        read_only_fields = fields

    def get_actor_name(self, obj):
        if obj.actor is None:
            return 'System'
        return _display_name(obj.actor)


class NegotiationListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    estimated_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    product_id = serializers.IntegerField(read_only=True, allow_null=True)
    product_image_url = serializers.SerializerMethodField()
    product_available = serializers.SerializerMethodField()
    product_is_negotiable = serializers.SerializerMethodField()
    product_current_stock = serializers.SerializerMethodField()
    consumer_name = serializers.SerializerMethodField()
    farmer_name = serializers.SerializerMethodField()
    farm_name = serializers.SerializerMethodField()
    farmer_location = serializers.SerializerMethodField()
    latest_message = serializers.SerializerMethodField()
    linked_order_id = serializers.SerializerMethodField()
    linked_order_number = serializers.SerializerMethodField()

    class Meta:
        model = Negotiation
        fields = (
            'id',
            'product_id',
            'product_name_snapshot',
            'category_name_snapshot',
            'unit_snapshot',
            'unit_label_snapshot',
            'product_image_url',
            'product_available',
            'product_is_negotiable',
            'product_current_stock',
            'consumer_name',
            'farmer_name',
            'farm_name',
            'farmer_location',
            'original_price',
            'current_offered_price',
            'requested_quantity',
            'agreed_price',
            'estimated_total',
            'last_offered_by',
            'status',
            'status_label',
            'is_active',
            'latest_message',
            'linked_order_id',
            'linked_order_number',
            'expires_at',
            'created_at',
            'updated_at',
        )
        read_only_fields = fields

    def get_product_image_url(self, obj):
        product = obj.product
        if product and product.image and product.image.name:
            return product.image.url
        return None

    def get_product_available(self, obj):
        product = obj.product
        return bool(product and product.is_active and product.available_quantity > 0)

    def get_product_is_negotiable(self, obj):
        product = obj.product
        return bool(product and product.is_negotiable)

    def get_product_current_stock(self, obj):
        product = obj.product
        if product:
            return str(product.available_quantity)
        return None

    def get_consumer_name(self, obj):
        return _display_name(obj.consumer)

    def get_farmer_name(self, obj):
        return _display_name(obj.farmer)

    def get_farm_name(self, obj):
        return _farm_name(obj.farmer)

    def get_farmer_location(self, obj):
        return _farmer_location(obj.farmer)

    def get_latest_message(self, obj):
        last = obj.history.last()
        return last.message if last else ''

    def get_linked_order_id(self, obj):
        order = getattr(obj, 'order', None)
        return order.id if order else None

    def get_linked_order_number(self, obj):
        order = getattr(obj, 'order', None)
        return order.order_number if order else None


class NegotiationDetailSerializer(NegotiationListSerializer):
    history = NegotiationHistorySerializer(many=True, read_only=True)
    allowed_actions = serializers.SerializerMethodField()

    class Meta(NegotiationListSerializer.Meta):
        fields = NegotiationListSerializer.Meta.fields + ('history', 'allowed_actions')
        read_only_fields = fields

    def get_allowed_actions(self, obj):
        request = self.context.get('request')
        if not request or not obj.is_active:
            return []
        uid = request.user.id
        if uid == obj.farmer_id:
            if obj.status in (Negotiation.Status.PENDING, Negotiation.Status.REVISED):
                return ['accept', 'reject', 'counteroffer']
            return []
        if uid == obj.consumer_id:
            actions = ['withdraw']
            if obj.status == Negotiation.Status.COUNTEROFFER:
                actions = ['accept', 'reject', 'revise', 'withdraw']
            return actions
        return []


class NegotiationNotificationSerializer(serializers.ModelSerializer):
    event_type_label = serializers.CharField(source='get_event_type_display', read_only=True)
    negotiation_status = serializers.CharField(source='negotiation.status', read_only=True)
    product_name = serializers.CharField(source='negotiation.product_name_snapshot', read_only=True)

    class Meta:
        model = NegotiationNotification
        fields = (
            'id',
            'negotiation',
            'product_name',
            'negotiation_status',
            'event_type',
            'event_type_label',
            'title',
            'message',
            'is_read',
            'created_at',
        )
        read_only_fields = fields
