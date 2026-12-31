import uuid

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .completion import calculate_profile_completion
from .models import UserProfile
from .permissions import IsConsumer, IsFarmer
from .profile_serializers import (
    CONSUMER_EDITABLE_FIELDS,
    FARMER_EDITABLE_FIELDS,
    ConsumerProfileSerializer,
    FarmerProfileSerializer,
    build_profile_payload,
    serialize_common_user,
    update_personal_and_role_profile,
)
from .storage import delete_profile_photo_file
from .validators import validate_and_inspect_profile_photo


class CommonProfileView(APIView):
    """Retrieve or update the authenticated user's shared personal profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not hasattr(request.user, 'profile'):
            return Response(
                {'detail': 'User profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(build_profile_payload(request.user), status=status.HTTP_200_OK)

    def patch(self, request):
        if not hasattr(request.user, 'profile'):
            return Response(
                {'detail': 'User profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        user = update_personal_and_role_profile(request.user, request.data)
        payload = build_profile_payload(user)
        payload['message'] = 'Profile updated successfully.'
        return Response(payload, status=status.HTTP_200_OK)


class ProfilePhotoView(APIView):
    """Upload, replace, or delete the authenticated user's profile picture."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        profile = getattr(request.user, 'profile', None)
        if profile is None:
            return Response(
                {'detail': 'User profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        uploaded_file = request.FILES.get('profile_photo') or request.FILES.get('photo')
        if not uploaded_file:
            return Response(
                {'profile_photo': ['Please select an image file to upload.']},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            safe_ext = validate_and_inspect_profile_photo(uploaded_file)
        except DjangoValidationError as exc:
            return Response(
                {'profile_photo': list(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_photo = profile.profile_photo
        old_name = old_photo.name if old_photo else None

        # Assign a UUID filename using the verified image format extension
        safe_filename = f'{uuid.uuid4().hex}{safe_ext}'
        profile.profile_photo.save(safe_filename, uploaded_file, save=True)

        # Remove the previous image file safely if replaced
        if old_name and old_name != profile.profile_photo.name:
            old_storage = profile.profile_photo.storage
            if old_storage.exists(old_name):
                try:
                    old_storage.delete(old_name)
                except OSError:
                    pass

        return Response(
            {
                'message': 'Profile picture updated successfully.',
                'profile_photo_url': profile.profile_photo.url,
                'user': serialize_common_user(request.user),
                'completion': calculate_profile_completion(request.user),
            },
            status=status.HTTP_200_OK,
        )

    def delete(self, request):
        profile = getattr(request.user, 'profile', None)
        if profile is None:
            return Response(
                {'detail': 'User profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        if profile.profile_photo and profile.profile_photo.name:
            delete_profile_photo_file(profile.profile_photo)
            profile.profile_photo = None
            profile.save(update_fields=['profile_photo', 'updated_at'])

        return Response(
            {
                'message': 'Profile picture removed successfully.',
                'profile_photo_url': None,
                'user': serialize_common_user(request.user),
                'completion': calculate_profile_completion(request.user),
            },
            status=status.HTTP_200_OK,
        )


class ProfileCompletionView(APIView):
    """Return dynamic backend-calculated profile completion details."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not hasattr(request.user, 'profile'):
            return Response(
                {'detail': 'User profile not found.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(calculate_profile_completion(request.user), status=status.HTTP_200_OK)


class FarmerProfileView(APIView):
    """Retrieve or update the authenticated farmer's personal, farm, and location details."""

    permission_classes = [IsAuthenticated, IsFarmer]

    def get(self, request):
        return Response(build_profile_payload(request.user), status=status.HTTP_200_OK)

    def patch(self, request):
        user = update_personal_and_role_profile(
            request.user,
            request.data,
            role_serializer_cls=FarmerProfileSerializer,
            role_fields=FARMER_EDITABLE_FIELDS,
        )
        payload = build_profile_payload(user)
        payload['message'] = 'Farmer profile saved successfully.'
        return Response(payload, status=status.HTTP_200_OK)


class ConsumerProfileView(APIView):
    """Retrieve or update the authenticated consumer's personal, address, and preference details."""

    permission_classes = [IsAuthenticated, IsConsumer]

    def get(self, request):
        return Response(build_profile_payload(request.user), status=status.HTTP_200_OK)

    def patch(self, request):
        user = update_personal_and_role_profile(
            request.user,
            request.data,
            role_serializer_cls=ConsumerProfileSerializer,
            role_fields=CONSUMER_EDITABLE_FIELDS,
        )
        payload = build_profile_payload(user)
        payload['message'] = 'Consumer profile saved successfully.'
        return Response(payload, status=status.HTTP_200_OK)
