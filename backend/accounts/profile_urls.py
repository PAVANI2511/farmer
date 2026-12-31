from django.urls import path
from .profile_views import (
    CommonProfileView,
    ConsumerProfileView,
    FarmerProfileView,
    ProfileCompletionView,
    ProfilePhotoView,
)

urlpatterns = [
    path('', CommonProfileView.as_view(), name='profile-common'),
    path('photo/', ProfilePhotoView.as_view(), name='profile-photo'),
    path('completion/', ProfileCompletionView.as_view(), name='profile-completion'),
    path('farmer/', FarmerProfileView.as_view(), name='profile-farmer'),
    path('consumer/', ConsumerProfileView.as_view(), name='profile-consumer'),
]
