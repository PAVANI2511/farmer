import re
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers
from .models import ConsumerProfile, FarmerProfile, UserProfile

User = get_user_model()
INDIAN_MOBILE_REGEX = re.compile(r'^[6-9]\d{9}$')
ALLOWED_PUBLIC_ROLES = {UserProfile.Role.FARMER, UserProfile.Role.CONSUMER}


class UserSerializer(serializers.ModelSerializer):
    """Public representation of an authenticated user (never exposes passwords)."""

    id = serializers.IntegerField(source='user.id', read_only=True)
    email = serializers.EmailField(source='user.email', read_only=True)

    class Meta:
        model = UserProfile
        fields = ('id', 'full_name', 'email', 'mobile_number', 'role')
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(
        max_length=150,
        trim_whitespace=True,
        error_messages={
            'required': 'Full name is required.',
            'blank': 'Full name cannot be empty.',
            'max_length': 'Full name cannot exceed 150 characters.',
        },
    )
    email = serializers.EmailField(
        max_length=150,
        error_messages={
            'required': 'Email address is required.',
            'blank': 'Email address cannot be empty.',
            'invalid': 'Enter a valid email address.',
            'max_length': 'Email address cannot exceed 150 characters.',
        },
    )
    mobile_number = serializers.CharField(
        max_length=10,
        trim_whitespace=True,
        error_messages={
            'required': 'Mobile number is required.',
            'blank': 'Mobile number cannot be empty.',
            'max_length': 'Mobile number must be exactly 10 digits.',
        },
    )
    role = serializers.CharField(
        error_messages={
            'required': 'Please select a role (Farmer or Consumer).',
            'blank': 'Please select a role (Farmer or Consumer).',
        },
    )
    password = serializers.CharField(
        write_only=True,
        style={'input_type': 'password'},
        error_messages={
            'required': 'Password is required.',
            'blank': 'Password cannot be empty.',
        },
    )
    confirm_password = serializers.CharField(
        write_only=True,
        style={'input_type': 'password'},
        error_messages={
            'required': 'Please confirm your password.',
            'blank': 'Confirm password cannot be empty.',
        },
    )

    def validate_full_name(self, value):
        cleaned = ' '.join(value.split())
        if len(cleaned) < 2:
            raise serializers.ValidationError('Full name must be at least 2 characters long.')
        return cleaned

    def validate_email(self, value):
        normalized = value.strip().lower()
        if (
            User.objects.filter(email__iexact=normalized).exists()
            or User.objects.filter(username__iexact=normalized).exists()
        ):
            raise serializers.ValidationError('An account with this email address already exists.')
        return normalized

    def validate_mobile_number(self, value):
        cleaned = value.strip()
        if not INDIAN_MOBILE_REGEX.fullmatch(cleaned):
            raise serializers.ValidationError(
                'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.'
            )
        if UserProfile.objects.filter(mobile_number=cleaned).exists():
            raise serializers.ValidationError('An account with this mobile number already exists.')
        return cleaned

    def validate_role(self, value):
        normalized = value.strip().upper()
        if normalized not in ALLOWED_PUBLIC_ROLES:
            raise serializers.ValidationError(
                'Public registration is allowed only for FARMER or CONSUMER roles.'
            )
        return normalized

    def validate(self, attrs):
        password = attrs.get('password', '')
        confirm_password = attrs.get('confirm_password', '')

        if password != confirm_password:
            raise serializers.ValidationError(
                {'confirm_password': ['Password and confirm password do not match.']}
            )

        # Build an unsaved User instance so UserAttributeSimilarityValidator works properly
        name_parts = attrs.get('full_name', '').split(' ', 1)
        temp_user = User(
            username=attrs.get('email', ''),
            email=attrs.get('email', ''),
            first_name=name_parts[0],
            last_name=name_parts[1] if len(name_parts) > 1 else '',
        )
        try:
            validate_password(password, user=temp_user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'password': list(exc.messages)})

        return attrs

    def create(self, validated_data):
        full_name = validated_data['full_name']
        email = validated_data['email']
        mobile_number = validated_data['mobile_number']
        role = validated_data['role']
        password = validated_data['password']

        name_parts = full_name.split(' ', 1)
        first_name = name_parts[0][:150]
        last_name = (name_parts[1] if len(name_parts) > 1 else '')[:150]

        try:
            with transaction.atomic():
                user = User.objects.create_user(
                    username=email,
                    email=email,
                    password=password,
                    first_name=first_name,
                    last_name=last_name,
                    is_staff=False,
                    is_superuser=False,
                )
                profile = UserProfile.objects.create(
                    user=user,
                    full_name=full_name,
                    mobile_number=mobile_number,
                    role=role,
                )
                if role == UserProfile.Role.FARMER:
                    FarmerProfile.objects.create(user=user)
                elif role == UserProfile.Role.CONSUMER:
                    ConsumerProfile.objects.create(user=user)
        except IntegrityError:
            # Handle rare race-condition duplicates gracefully
            if User.objects.filter(email__iexact=email).exists() or User.objects.filter(
                username__iexact=email
            ).exists():
                raise serializers.ValidationError(
                    {'email': ['An account with this email address already exists.']}
                )
            raise serializers.ValidationError(
                {'mobile_number': ['An account with this mobile number already exists.']}
            )

        return profile


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(
        error_messages={
            'required': 'Email address is required.',
            'blank': 'Email address cannot be empty.',
            'invalid': 'Enter a valid email address.',
        },
    )
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        style={'input_type': 'password'},
        error_messages={
            'required': 'Password is required.',
            'blank': 'Password cannot be empty.',
        },
    )
    remember_me = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        email = attrs.get('email', '').strip().lower()
        password = attrs.get('password', '')

        # Look up case-insensitively, then verify password using Django's built-in authenticate()
        user_obj = User.objects.filter(email__iexact=email).first()
        if user_obj is None:
            raise serializers.ValidationError('Invalid email or password.')

        user = authenticate(
            request=self.context.get('request'),
            username=user_obj.username,
            password=password,
        )
        if user is None:
            raise serializers.ValidationError('Invalid email or password.')

        if not user.is_active:
            raise serializers.ValidationError('This account has been deactivated.')

        profile = getattr(user, 'profile', None)
        if profile is None or profile.role not in ALLOWED_PUBLIC_ROLES:
            raise serializers.ValidationError(
                'This account does not have a valid Farmer or Consumer profile.'
            )

        attrs['user'] = user
        attrs['profile'] = profile
        attrs['remember_me'] = bool(attrs.get('remember_me', False))
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(
        max_length=150,
        error_messages={
            'required': 'Email address is required.',
            'blank': 'Email address cannot be empty.',
            'invalid': 'Enter a valid email address.',
        },
    )

    def validate_email(self, value):
        return value.strip().lower()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField(
        error_messages={
            'required': 'Reset link identifier is missing.',
            'blank': 'Reset link identifier is missing.',
        },
    )
    token = serializers.CharField(
        error_messages={
            'required': 'Reset link token is missing.',
            'blank': 'Reset link token is missing.',
        },
    )
    new_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        style={'input_type': 'password'},
        error_messages={
            'required': 'New password is required.',
            'blank': 'New password cannot be empty.',
        },
    )
    confirm_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        style={'input_type': 'password'},
        error_messages={
            'required': 'Please confirm your new password.',
            'blank': 'Confirm password cannot be empty.',
        },
    )

    def validate(self, attrs):
        new_password = attrs.get('new_password', '')
        confirm_password = attrs.get('confirm_password', '')

        if new_password != confirm_password:
            raise serializers.ValidationError(
                {'confirm_password': ['New password and confirm password do not match.']}
            )

        user = self.context.get('user')
        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'new_password': list(exc.messages)})

        return attrs
