import os
import shutil
import tempfile
from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import ConsumerProfile, FarmerProfile, LanguagePreference, UserProfile

User = get_user_model()
TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix='fm_test_media_')


def _make_image_bytes(img_format='PNG', size=(32, 32), color=(21, 128, 61)):
    buf = BytesIO()
    img = Image.new('RGB', size, color=color)
    img.save(buf, format=img_format)
    buf.seek(0)
    return buf.getvalue()


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class ProfileManagementTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        if os.path.exists(TEMP_MEDIA_ROOT):
            shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.register_url = '/api/auth/register/'
        self.common_url = '/api/profile/'
        self.photo_url = '/api/profile/photo/'
        self.completion_url = '/api/profile/completion/'
        self.farmer_url = '/api/profile/farmer/'
        self.consumer_url = '/api/profile/consumer/'

        self.farmer_client = APIClient()
        self.farmer_reg = self.farmer_client.post(
            self.register_url,
            {
                'full_name': 'Suresh Reddy',
                'email': 'suresh.farmer@example.com',
                'mobile_number': '9876543211',
                'role': 'FARMER',
                'password': 'StrongFarmerPass@2026',
                'confirm_password': 'StrongFarmerPass@2026',
            },
            format='json',
        )
        self.farmer_access = self.farmer_reg.data['access']
        self.farmer_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.farmer_access}')
        self.farmer_user = User.objects.get(email='suresh.farmer@example.com')

        self.consumer_client = APIClient()
        self.consumer_reg = self.consumer_client.post(
            self.register_url,
            {
                'full_name': 'Meena Nair',
                'email': 'meena.consumer@example.com',
                'mobile_number': '9123456781',
                'role': 'CONSUMER',
                'password': 'StrongConsumerPass@2026',
                'confirm_password': 'StrongConsumerPass@2026',
            },
            format='json',
        )
        self.consumer_access = self.consumer_reg.data['access']
        self.consumer_client.credentials(HTTP_AUTHORIZATION=f'Bearer {self.consumer_access}')
        self.consumer_user = User.objects.get(email='meena.consumer@example.com')

        self.valid_farmer_payload = {
            'full_name': 'Suresh Reddy',
            'mobile_number': '9876543211',
            'preferred_language': 'te',
            'farm_name': 'Green Valley Farm',
            'farmer_type': 'SMALL',
            'farm_size': '4.50',
            'farm_size_unit': 'ACRES',
            'farming_experience_years': 12,
            'primary_crops': 'Paddy, Tomatoes, Chillies',
            'farming_method': 'ORGANIC',
            'farm_description': 'Family-run chemical-free farm.',
            'village': 'Kothapalli',
            'mandal_taluk': 'Narsampet',
            'district': 'Warangal',
            'state': 'Telangana',
            'pin_code': '506132',
            'country': 'India',
        }

        self.valid_consumer_payload = {
            'full_name': 'Meena Nair',
            'mobile_number': '9123456781',
            'preferred_language': 'ml',
            'house_number': 'Flat 402, Green Residency',
            'street_area': 'MG Road',
            'landmark': 'Near City Park',
            'village_city': 'Kochi',
            'mandal_taluk': 'Kanayannur',
            'district': 'Ernakulam',
            'state': 'Kerala',
            'pin_code': '682011',
            'country': 'India',
            'preferred_categories': ['VEGETABLES', 'FRUITS'],
            'organic_preference': True,
        }

    # --- Retrieval & Legacy Users ---
    def test_farmer_and_consumer_profile_retrieval(self):
        f_resp = self.farmer_client.get(self.farmer_url)
        self.assertEqual(f_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(f_resp.data['user']['role'], 'FARMER')
        self.assertEqual(f_resp.data['user']['preferred_language'], 'en')
        self.assertIn('farmer_profile', f_resp.data)
        self.assertIn('completion', f_resp.data)
        self.assertFalse(f_resp.data['completion']['is_complete'])
        self.assertNotIn('password', f_resp.data['user'])

        c_resp = self.consumer_client.get(self.consumer_url)
        self.assertEqual(c_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(c_resp.data['user']['role'], 'CONSUMER')
        self.assertIn('consumer_profile', c_resp.data)
        self.assertFalse(c_resp.data['completion']['is_complete'])

    def test_existing_user_without_role_profile_handled_gracefully(self):
        FarmerProfile.objects.filter(user=self.farmer_user).delete()
        self.assertEqual(FarmerProfile.objects.filter(user=self.farmer_user).count(), 0)

        resp = self.farmer_client.get(self.farmer_url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(FarmerProfile.objects.filter(user=self.farmer_user).count(), 1)
        self.assertFalse(resp.data['completion']['is_complete'])

    def test_duplicate_role_profiles_prevented_by_db(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                FarmerProfile.objects.create(user=self.farmer_user)

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ConsumerProfile.objects.create(user=self.consumer_user)

    # --- Farmer Profile Tests ---
    def test_farmer_complete_profile_update_and_completion_100(self):
        payload = dict(self.valid_farmer_payload, farm_description='')  # optional blank
        resp = self.farmer_client.patch(self.farmer_url, payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['user']['preferred_language'], 'te')
        self.assertEqual(resp.data['user']['preferred_language_label'], 'Telugu')
        self.assertEqual(resp.data['farmer_profile']['farm_name'], 'Green Valley Farm')
        self.assertEqual(resp.data['farmer_profile']['pin_code'], '506132')
        # Optional farm_description blank and no photo still reach 100%
        self.assertEqual(resp.data['completion']['percentage'], 100)
        self.assertTrue(resp.data['completion']['is_complete'])
        self.assertEqual(resp.data['completion']['missing_fields'], [])

    def test_farmer_invalid_fields_rejected(self):
        # Farm size <= 0
        for bad_size in ('0', '-2.5'):
            resp = self.farmer_client.patch(self.farmer_url, {'farm_size': bad_size}, format='json')
            self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('farm_size', resp.data)

        # Negative farming experience
        resp = self.farmer_client.patch(self.farmer_url, {'farming_experience_years': -1}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('farming_experience_years', resp.data)

        # Invalid farming method & unit
        resp = self.farmer_client.patch(self.farmer_url, {'farming_method': 'MAGIC'}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('farming_method', resp.data)

        resp = self.farmer_client.patch(self.farmer_url, {'farm_size_unit': 'MILES'}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('farm_size_unit', resp.data)

        # Invalid PIN code
        for bad_pin in ('12345', 'abcdef', '1234567'):
            resp = self.farmer_client.patch(self.farmer_url, {'pin_code': bad_pin}, format='json')
            self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('pin_code', resp.data)

        # Blank required field
        resp = self.farmer_client.patch(self.farmer_url, {'village': '   '}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('village', resp.data)

    # --- Consumer Profile Tests ---
    def test_consumer_complete_profile_update_and_optional_fields(self):
        payload = dict(
            self.valid_consumer_payload,
            landmark='',
            mandal_taluk='',
            preferred_categories=[],
            organic_preference=False,
        )
        resp = self.consumer_client.patch(self.consumer_url, payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['user']['preferred_language'], 'ml')
        self.assertEqual(resp.data['consumer_profile']['village_city'], 'Kochi')
        self.assertEqual(resp.data['completion']['percentage'], 100)
        self.assertTrue(resp.data['completion']['is_complete'])
        self.assertEqual(resp.data['completion']['missing_fields'], [])

    def test_consumer_preferences_and_validation(self):
        resp = self.consumer_client.patch(
            self.consumer_url,
            {
                'preferred_categories': ['VEGETABLES', 'DAIRY'],
                'organic_preference': True,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['consumer_profile']['preferred_categories'], ['VEGETABLES', 'DAIRY'])
        self.assertTrue(resp.data['consumer_profile']['organic_preference'])

        # Invalid category
        bad_cat = self.consumer_client.patch(
            self.consumer_url, {'preferred_categories': ['ELECTRONICS']}, format='json'
        )
        self.assertEqual(bad_cat.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('preferred_categories', bad_cat.data)

        # Missing/blank required address field
        bad_addr = self.consumer_client.patch(
            self.consumer_url, {'house_number': ''}, format='json'
        )
        self.assertEqual(bad_addr.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('house_number', bad_addr.data)

        # Invalid PIN code
        bad_pin = self.consumer_client.patch(
            self.consumer_url, {'pin_code': '6820'}, format='json'
        )
        self.assertEqual(bad_pin.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('pin_code', bad_pin.data)

    # --- Language Preferences (All 13 Languages) ---
    def test_all_supported_languages_saved_and_invalid_rejected(self):
        for code, _ in LanguagePreference.choices:
            resp = self.farmer_client.patch(
                self.common_url, {'preferred_language': code}, format='json'
            )
            self.assertEqual(resp.status_code, status.HTTP_200_OK)
            self.assertEqual(resp.data['user']['preferred_language'], code)

        bad = self.farmer_client.patch(
            self.common_url, {'preferred_language': 'fr'}, format='json'
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('preferred_language', bad.data)

    def test_completion_endpoint_reflects_live_progress(self):
        initial = self.farmer_client.get(self.completion_url)
        self.assertEqual(initial.status_code, status.HTTP_200_OK)
        self.assertLess(initial.data['percentage'], 100)
        self.assertGreater(len(initial.data['missing_fields']), 0)

        self.farmer_client.patch(self.farmer_url, self.valid_farmer_payload, format='json')
        updated = self.farmer_client.get(self.completion_url)
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(updated.data['percentage'], 100)
        self.assertTrue(updated.data['is_complete'])

    # --- Profile Photo Upload, Replace & Delete ---
    def test_profile_photo_upload_replace_and_delete(self):
        # Upload valid PNG with unsafe filename — server must rename to UUID
        png_bytes = _make_image_bytes('PNG')
        upload1 = SimpleUploadedFile('../../evil name.png', png_bytes, content_type='image/png')
        resp1 = self.farmer_client.post(self.photo_url, {'profile_photo': upload1}, format='multipart')
        self.assertEqual(resp1.status_code, status.HTTP_200_OK)
        url1 = resp1.data['profile_photo_url']
        self.assertTrue(url1.startswith('/media/profile_photos/'))
        self.assertNotIn('evil', url1)
        self.assertNotIn(TEMP_MEDIA_ROOT, url1)

        self.farmer_user.profile.refresh_from_db()
        path1 = self.farmer_user.profile.profile_photo.path
        self.assertTrue(os.path.exists(path1))

        # Replace with valid WebP — old PNG file must be deleted
        webp_bytes = _make_image_bytes('WEBP', color=(34, 197, 94))
        upload2 = SimpleUploadedFile('avatar.webp', webp_bytes, content_type='image/webp')
        resp2 = self.farmer_client.post(self.photo_url, {'profile_photo': upload2}, format='multipart')
        self.assertEqual(resp2.status_code, status.HTTP_200_OK)
        url2 = resp2.data['profile_photo_url']
        self.assertNotEqual(url1, url2)
        self.assertTrue(url2.endswith('.webp'))
        self.assertFalse(os.path.exists(path1))

        # Valid JPEG upload
        jpg_bytes = _make_image_bytes('JPEG', color=(22, 101, 52))
        upload3 = SimpleUploadedFile('photo.jpg', jpg_bytes, content_type='image/jpeg')
        resp3 = self.farmer_client.post(self.photo_url, {'profile_photo': upload3}, format='multipart')
        self.assertEqual(resp3.status_code, status.HTTP_200_OK)
        self.assertTrue(resp3.data['profile_photo_url'].endswith('.jpg'))

        self.farmer_user.profile.refresh_from_db()
        path3 = self.farmer_user.profile.profile_photo.path
        self.assertTrue(os.path.exists(path3))

        # Delete removes file and clears URL
        del_resp = self.farmer_client.delete(self.photo_url)
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)
        self.assertIsNone(del_resp.data['profile_photo_url'])
        self.assertFalse(os.path.exists(path3))

    def test_invalid_and_oversized_images_rejected(self):
        # Corrupted / spoofed image bytes with .jpg extension
        fake = SimpleUploadedFile('fake.jpg', b'not really an image', content_type='image/jpeg')
        resp_fake = self.farmer_client.post(self.photo_url, {'profile_photo': fake}, format='multipart')
        self.assertEqual(resp_fake.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('profile_photo', resp_fake.data)

        # Unsupported extension (.svg)
        svg = SimpleUploadedFile('vector.svg', b'<svg></svg>', content_type='image/svg+xml')
        resp_svg = self.farmer_client.post(self.photo_url, {'profile_photo': svg}, format='multipart')
        self.assertEqual(resp_svg.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('profile_photo', resp_svg.data)

        # Oversized (> 5 MB)
        big_bytes = b'0' * (5 * 1024 * 1024 + 10)
        big = SimpleUploadedFile('huge.png', big_bytes, content_type='image/png')
        resp_big = self.farmer_client.post(self.photo_url, {'profile_photo': big}, format='multipart')
        self.assertEqual(resp_big.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('profile_photo', resp_big.data)

    # --- Security & RBAC Tests ---
    def test_unauthenticated_profile_access_rejected(self):
        anon = APIClient()
        for url in (self.common_url, self.completion_url, self.farmer_url, self.consumer_url):
            self.assertEqual(anon.get(url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.patch(self.common_url, {'full_name': 'Hack'}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.post(self.photo_url, {}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.delete(self.photo_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_cross_role_profile_access_rejected(self):
        # Farmer cannot access Consumer profile API
        self.assertEqual(self.farmer_client.get(self.consumer_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.farmer_client.patch(self.consumer_url, {'village_city': 'Hack'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        # Consumer cannot access Farmer profile API
        self.assertEqual(self.consumer_client.get(self.farmer_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.consumer_client.patch(self.farmer_url, {'farm_name': 'Hack'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_privilege_and_identity_tampering_rejected(self):
        for payload in (
            {'role': 'ADMIN'},
            {'role': 'CONSUMER'},
            {'is_staff': True},
            {'is_superuser': True},
            {'email': 'other@example.com'},
            {'user_id': self.consumer_user.id},
            {'unknown_field': 'evil'},
        ):
            resp = self.farmer_client.patch(self.farmer_url, payload, format='json')
            self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

        self.farmer_user.refresh_from_db()
        self.farmer_user.profile.refresh_from_db()
        self.assertEqual(self.farmer_user.profile.role, UserProfile.Role.FARMER)
        self.assertFalse(self.farmer_user.is_staff)
        self.assertFalse(self.farmer_user.is_superuser)
        self.assertEqual(self.farmer_user.email, 'suresh.farmer@example.com')

        # Cross-user query param tampering cannot return another user's profile
        tamper = self.farmer_client.get(f'{self.common_url}?id={self.consumer_user.id}&user_id={self.consumer_user.id}')
        self.assertEqual(tamper.status_code, status.HTTP_200_OK)
        self.assertEqual(tamper.data['user']['id'], self.farmer_user.id)
        self.assertNotIn('password', tamper.data['user'])
