from decimal import Decimal

from rest_framework import serializers

from accounts.validators import indian_mobile_validator, indian_pin_validator

from .models import Order, OrderNotification, OrderStatusHistory


def _display_name(user):
    profile = getattr(user, 'profile', None)
    return profile.full_name if profile else user.get_full_name()


def _farm_name(user):
    fp = getattr(user, 'farmer_profile', None)
    return fp.farm_name if fp else ''


def _farmer_location(user):
    fp = getattr(user, 'farmer_profile', None)
    if not fp:
        return ''
    return ', '.join([p for p in (fp.district, fp.state) if p])


class OrderCreateSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(
        required=False,
        error_messages={'invalid': 'Enter a valid product ID.'},
    )
    negotiation_id = serializers.IntegerField(
        required=False,
        allow_null=True,
        error_messages={'invalid': 'Enter a valid negotiation ID.'},
    )
    quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        error_messages={
            'invalid': 'Enter a valid quantity.',
            'max_whole_digits': 'Quantity is too large.',
            'max_digits': 'Quantity is too large.',
            'max_decimal_places': 'Quantity can have at most 2 decimal places.',
        },
    )

    delivery_recipient_name = serializers.CharField(
        max_length=150,
        trim_whitespace=True,
        error_messages={
            'required': 'Recipient name is required.',
            'blank': 'Recipient name cannot be empty.',
        },
    )
    delivery_phone = serializers.CharField(
        max_length=10,
        trim_whitespace=True,
        validators=[indian_mobile_validator],
        error_messages={
            'required': 'Delivery mobile number is required.',
            'blank': 'Delivery mobile number cannot be empty.',
        },
    )
    delivery_address = serializers.CharField(
        max_length=400,
        trim_whitespace=True,
        error_messages={
            'required': 'Delivery address is required.',
            'blank': 'Delivery address cannot be empty.',
        },
    )
    delivery_city = serializers.CharField(
        max_length=120,
        trim_whitespace=True,
        error_messages={
            'required': 'Village / city is required.',
            'blank': 'Village / city cannot be empty.',
        },
    )
    delivery_district = serializers.CharField(
        max_length=120,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
    )
    delivery_state = serializers.CharField(
        max_length=120,
        trim_whitespace=True,
        error_messages={
            'required': 'State is required.',
            'blank': 'State cannot be empty.',
        },
    )
    delivery_pin_code = serializers.CharField(
        max_length=6,
        trim_whitespace=True,
        validators=[indian_pin_validator],
        error_messages={
            'required': 'PIN code is required.',
            'blank': 'PIN code cannot be empty.',
        },
    )
    consumer_notes = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
    )

    def validate_quantity(self, value):
        if value <= Decimal('0'):
            raise serializers.ValidationError('Order quantity must be greater than zero.')
        return value

    def validate(self, attrs):
        # Explicitly reject attempts to spoof unit_price or total_amount from frontend
        raw = self.initial_data if hasattr(self, 'initial_data') else {}
        for forbidden in ('unit_price', 'total_amount', 'status', 'payment_status', 'order_source', 'farmer', 'farmer_id', 'consumer', 'consumer_id'):
            if forbidden in raw:
                raise serializers.ValidationError({forbidden: f'Field "{forbidden}" cannot be supplied by the client.'})

        has_neg = attrs.get('negotiation_id') is not None
        has_prod = attrs.get('product_id') is not None

        if not has_neg and not has_prod:
            raise serializers.ValidationError({'product_id': 'Provide either product_id or negotiation_id.'})
        if has_neg and has_prod:
            raise serializers.ValidationError({'detail': 'Specify either negotiation_id or product_id, not both.'})
        if has_prod and attrs.get('quantity') is None:
            raise serializers.ValidationError({'quantity': 'Order quantity is required.'})
        return attrs


class OrderReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
    )


class OrderFulfillmentStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=[
            Order.Status.PACKING,
            Order.Status.SHIPPED,
            Order.Status.DELIVERED,
        ],
        error_messages={
            'required': 'Target status is required.',
            'invalid_choice': 'Fulfillment status must be PACKING, SHIPPED, or DELIVERED.',
        },
    )
    reason = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        default='',
        trim_whitespace=True,
    )


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    actor_role_label = serializers.CharField(source='get_actor_role_display', read_only=True)
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = OrderStatusHistory
        fields = (
            'id',
            'previous_status',
            'new_status',
            'actor_role',
            'actor_role_label',
            'actor_name',
            'reason',
            'created_at',
        )
        read_only_fields = fields

    def get_actor_name(self, obj):
        if obj.actor is None:
            return 'System'
        return _display_name(obj.actor)


class OrderListSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    order_source_label = serializers.CharField(source='get_order_source_display', read_only=True)
    payment_status_label = serializers.CharField(source='get_payment_status_display', read_only=True)
    product_id = serializers.IntegerField(read_only=True, allow_null=True)
    negotiation_id = serializers.IntegerField(read_only=True, allow_null=True)
    product_image_url = serializers.SerializerMethodField()
    consumer_name = serializers.SerializerMethodField()
    farmer_name = serializers.SerializerMethodField()
    farm_name = serializers.SerializerMethodField()
    farmer_location = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            'id',
            'order_number',
            'product_id',
            'negotiation_id',
            'product_name_snapshot',
            'category_name_snapshot',
            'unit_snapshot',
            'unit_label_snapshot',
            'product_image_url',
            'consumer_name',
            'farmer_name',
            'farm_name',
            'farmer_location',
            'quantity',
            'unit_price',
            'total_amount',
            'order_source',
            'order_source_label',
            'status',
            'status_label',
            'payment_status',
            'payment_status_label',
            'created_at',
            'updated_at',
            'accepted_at',
            'delivered_at',
        )
        read_only_fields = fields

    def get_product_image_url(self, obj):
        p = obj.product
        if p and p.image and p.image.name:
            return p.image.url
        return None

    def get_consumer_name(self, obj):
        return _display_name(obj.consumer)

    def get_farmer_name(self, obj):
        return _display_name(obj.farmer)

    def get_farm_name(self, obj):
        return _farm_name(obj.farmer)

    def get_farmer_location(self, obj):
        return _farmer_location(obj.farmer)


class OrderDetailSerializer(OrderListSerializer):
    history = OrderStatusHistorySerializer(many=True, read_only=True)
    allowed_actions = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + (
            'delivery_recipient_name',
            'delivery_phone',
            'delivery_address',
            'delivery_city',
            'delivery_district',
            'delivery_state',
            'delivery_pin_code',
            'consumer_notes',
            'status_reason',
            'history',
            'allowed_actions',
        )
        read_only_fields = fields

    def get_allowed_actions(self, obj):
        request = self.context.get('request')
        if not request:
            return []
        uid = request.user.id
        if uid == obj.farmer_id:
            if obj.status == Order.Status.PENDING:
                return ['accept', 'reject']
            if obj.status == Order.Status.ACCEPTED:
                return ['mark_packing']
            if obj.status == Order.Status.PACKING:
                return ['mark_shipped']
            if obj.status == Order.Status.SHIPPED:
                return ['mark_delivered']
            return []
        if uid == obj.consumer_id:
            if obj.status == Order.Status.PENDING:
                return ['cancel']
            return []
        return []


class OrderNotificationSerializer(serializers.ModelSerializer):
    event_type_label = serializers.CharField(source='get_event_type_display', read_only=True)
    order_number = serializers.CharField(source='order.order_number', read_only=True)
    order_status = serializers.CharField(source='order.status', read_only=True)

    class Meta:
        model = OrderNotification
        fields = (
            'id',
            'order',
            'order_number',
            'order_status',
            'event_type',
            'event_type_label',
            'title',
            'message',
            'is_read',
            'created_at',
        )
        read_only_fields = fields
