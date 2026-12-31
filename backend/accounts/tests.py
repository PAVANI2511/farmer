from datetime import timedelta
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from accounts.models import UserProfile

User = get_user_model()


class AuthenticationAPITests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.register_url = '/api/auth/register/'
        self.login_url = '/api/auth/login/'
        self.refresh_url = '/api/auth/token/refresh/'
        self.logout_url = '/api/auth/logout/'
        self.me_url = '/api/auth/me/'
        self.farmer_status_url = '/api/auth/farmer/status/'
        self.consumer_status_url = '/api/auth/consumer/status/'
        self.csrf_url = '/api/auth/csrf/'

        self.farmer_payload = {
            'full_name': 'Ramesh Kumar',
            'email': 'ramesh.farmer@example.com',
            'mobile_number': '9876543210',
            'role': 'FARMER',
            'password': 'StrongFarmPassword@2026',
            'confirm_password': 'StrongFarmPassword@2026',
        }
        self.consumer_payload = {
            'full_name': 'Anita Sharma',
            'email': 'anita.consumer@example.com',
            'mobile_number': '9123456789',
            'role': 'CONSUMER',
            'password': 'StrongBuyerPassword@2026',
            'confirm_password': 'StrongBuyerPassword@2026',
        }

    def _register_farmer(self):
        return self.client.post(self.register_url, self.farmer_payload, format='json')

    def _register_consumer(self):
        return self.client.post(self.register_url, self.consumer_payload, format='json')

    # TC01 + TC12 + TC19 + TC20
    def test_farmer_registration_success(self):
        response = self._register_farmer()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn('access', response.data)
        self.assertNotIn('refresh', response.data)
        self.assertNotIn('password', response.data['user'])
        self.assertEqual(response.data['user']['role'], 'FARMER')
        self.assertEqual(response.data['user']['email'], 'ramesh.farmer@example.com')
        self.assertEqual(response.data['user']['mobile_number'], '9876543210')

        # Refresh token cookie security flags
        cookie = response.cookies.get(settings.JWT_COOKIE_NAME)
        self.assertIsNotNone(cookie)
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], settings.JWT_COOKIE_SAMESITE)
        self.assertEqual(cookie['path'], settings.JWT_COOKIE_PATH)

        # TC19: Access token is a valid signed JWT carrying the user id
        access = AccessToken(response.data['access'])
        user = User.objects.get(email='ramesh.farmer@example.com')
        self.assertEqual(str(access['user_id']), str(user.id))

        # TC12: Password is stored hashed, never plain text
        self.assertNotEqual(user.password, self.farmer_payload['password'])
        self.assertTrue(user.check_password(self.farmer_payload['password']))
        self.assertTrue(user.password.startswith('pbkdf2_'))
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertEqual(user.profile.role, UserProfile.Role.FARMER)

    # TC02
    def test_consumer_registration_success(self):
        response = self._register_consumer()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['user']['role'], 'CONSUMER')
        self.assertIn(settings.JWT_COOKIE_NAME, response.cookies)

    # TC03 + TC04
    def test_duplicate_email_case_insensitive_rejected(self):
        self._register_farmer()
        exact = dict(self.farmer_payload, mobile_number='9000000001')
        resp_exact = self.client.post(self.register_url, exact, format='json')
        self.assertEqual(resp_exact.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', resp_exact.data)

        cache.clear()
        upper = dict(self.farmer_payload, email='RAMESH.FARMER@EXAMPLE.COM', mobile_number='9000000002')
        resp_upper = self.client.post(self.register_url, upper, format='json')
        self.assertEqual(resp_upper.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', resp_upper.data)

    def test_duplicate_mobile_rejected(self):
        self._register_farmer()
        duplicate = dict(self.farmer_payload, email='other.farmer@example.com')
        response = self.client.post(self.register_url, duplicate, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('mobile_number', response.data)

    # TC05
    def test_invalid_email_rejected(self):
        for bad_email in ('not-an-email', 'missing@', '@domain.com'):
            cache.clear()
            payload = dict(self.farmer_payload, email=bad_email)
            response = self.client.post(self.register_url, payload, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('email', response.data)

    # TC06
    def test_invalid_mobile_number_rejected(self):
        for bad_mobile in ('1234567890', '98765', '98765abcde', '5876543210', '98765432101'):
            cache.clear()
            payload = dict(self.farmer_payload, mobile_number=bad_mobile)
            response = self.client.post(self.register_url, payload, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('mobile_number', response.data)

    # TC07
    def test_missing_required_fields_rejected(self):
        empty_resp = self.client.post(self.register_url, {}, format='json')
        self.assertEqual(empty_resp.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ('full_name', 'email', 'mobile_number', 'role', 'password', 'confirm_password'):
            self.assertIn(field, empty_resp.data)

        for field in ('full_name', 'email', 'mobile_number', 'role', 'password', 'confirm_password'):
            cache.clear()
            payload = dict(self.farmer_payload)
            payload.pop(field)
            resp = self.client.post(self.register_url, payload, format='json')
            self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn(field, resp.data)
        self.assertEqual(User.objects.count(), 0)

    # TC08
    def test_password_mismatch_rejected(self):
        payload = dict(self.farmer_payload, confirm_password='DifferentPassword@2026')
        response = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('confirm_password', response.data)

    # TC09
    def test_weak_password_rejected(self):
        for weak in ('12345678', 'password', 'short1!'):
            cache.clear()
            payload = dict(self.farmer_payload, password=weak, confirm_password=weak)
            response = self.client.post(self.register_url, payload, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('password', response.data)

    # TC10 + TC11
    def test_invalid_and_admin_roles_rejected_and_privilege_fields_ignored(self):
        for role in ('INVALID_ROLE', 'SELLER', 'ADMIN', 'STAFF', 'SUPERUSER', 'MODERATOR'):
            cache.clear()
            payload = dict(self.farmer_payload, role=role)
            response = self.client.post(self.register_url, payload, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn('role', response.data)
        self.assertEqual(User.objects.count(), 0)

        # Extra privilege escalation fields in payload must be ignored
        cache.clear()
        escalated = dict(
            self.farmer_payload,
            is_staff=True,
            is_superuser=True,
        )
        response = self.client.post(self.register_url, escalated, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        user = User.objects.get(email=self.farmer_payload['email'])
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    # TC13: Atomic registration rollback (no orphan auth.User if UserProfile creation fails)
    def test_failed_profile_creation_rolls_back_user_atomically(self):
        with patch(
            'accounts.serializers.UserProfile.objects.create',
            side_effect=IntegrityError('simulated failure'),
        ):
            response = self._register_farmer()
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(User.objects.count(), 0)
        self.assertEqual(UserProfile.objects.count(), 0)

    # TC14 + TC15
    def test_login_farmer_and_consumer_success(self):
        self._register_farmer()
        self._register_consumer()
        cache.clear()

        farmer_login = self.client.post(
            self.login_url,
            {
                'email': 'Ramesh.Farmer@Example.com',
                'password': self.farmer_payload['password'],
            },
            format='json',
        )
        self.assertEqual(farmer_login.status_code, status.HTTP_200_OK)
        self.assertIn('access', farmer_login.data)
        self.assertNotIn('refresh', farmer_login.data)
        self.assertEqual(farmer_login.data['user']['role'], 'FARMER')
        self.assertTrue(farmer_login.cookies[settings.JWT_COOKIE_NAME]['httponly'])

        consumer_login = self.client.post(
            self.login_url,
            {
                'email': self.consumer_payload['email'],
                'password': self.consumer_payload['password'],
            },
            format='json',
        )
        self.assertEqual(consumer_login.status_code, status.HTTP_200_OK)
        self.assertEqual(consumer_login.data['user']['role'], 'CONSUMER')

    # TC16 + TC17 + TC18
    def test_invalid_and_empty_login_rejected(self):
        self._register_farmer()
        cache.clear()

        # TC16: Wrong password
        bad_password = self.client.post(
            self.login_url,
            {'email': self.farmer_payload['email'], 'password': 'WrongPassword@123'},
            format='json',
        )
        self.assertEqual(bad_password.status_code, status.HTTP_400_BAD_REQUEST)

        # TC17: Unregistered email
        unknown_email = self.client.post(
            self.login_url,
            {'email': 'nobody@example.com', 'password': 'WrongPassword@123'},
            format='json',
        )
        self.assertEqual(unknown_email.status_code, status.HTTP_400_BAD_REQUEST)

        # TC18: Empty login fields
        empty_resp = self.client.post(self.login_url, {}, format='json')
        self.assertEqual(empty_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', empty_resp.data)
        self.assertIn('password', empty_resp.data)

        blank_resp = self.client.post(
            self.login_url, {'email': '', 'password': ''}, format='json'
        )
        self.assertEqual(blank_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', blank_resp.data)
        self.assertIn('password', blank_resp.data)

    # TC20
    def test_jwt_refresh_rotates_and_blacklists_old_token(self):
        reg_response = self._register_farmer()
        old_cookie_value = reg_response.cookies[settings.JWT_COOKIE_NAME].value

        refresh_response = self.client.post(self.refresh_url)
        self.assertEqual(refresh_response.status_code, status.HTTP_200_OK)
        self.assertIn('access', refresh_response.data)
        new_cookie_value = refresh_response.cookies[settings.JWT_COOKIE_NAME].value
        self.assertNotEqual(old_cookie_value, new_cookie_value)

        # Replaying rotated refresh token fails with 401
        replay_client = APIClient()
        replay_client.cookies[settings.JWT_COOKIE_NAME] = old_cookie_value
        replay_response = replay_client.post(self.refresh_url)
        self.assertEqual(replay_response.status_code, status.HTTP_401_UNAUTHORIZED)

    # TC21: Expired access token recovery via valid HttpOnly refresh cookie
    def test_expired_access_token_rejected_and_recovered_via_refresh(self):
        self._register_farmer()
        user = User.objects.get(email=self.farmer_payload['email'])

        expired_access = AccessToken.for_user(user)
        expired_access.set_exp(lifetime=-timedelta(minutes=5))

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {expired_access}')
        expired_me = self.client.get(self.me_url)
        self.assertEqual(expired_me.status_code, status.HTTP_401_UNAUTHORIZED)

        # Recover using the HttpOnly refresh cookie
        refresh_resp = self.client.post(self.refresh_url)
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh_resp.data["access"]}')
        recovered_me = self.client.get(self.me_url)
        self.assertEqual(recovered_me.status_code, status.HTTP_200_OK)
        self.assertEqual(recovered_me.data['user']['email'], self.farmer_payload['email'])

    # TC22: Missing, malformed, expired, and wrong-type refresh tokens rejected
    def test_invalid_and_expired_refresh_tokens_rejected(self):
        # Missing cookie
        self.assertEqual(self.client.post(self.refresh_url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Malformed token
        bad_client = APIClient()
        bad_client.cookies[settings.JWT_COOKIE_NAME] = 'not-a-jwt-token'
        self.assertEqual(bad_client.post(self.refresh_url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Expired refresh token
        reg = self._register_farmer()
        user = User.objects.get(email=self.farmer_payload['email'])
        expired_refresh = RefreshToken.for_user(user)
        expired_refresh.set_exp(lifetime=-timedelta(days=1))
        exp_client = APIClient()
        exp_client.cookies[settings.JWT_COOKIE_NAME] = str(expired_refresh)
        self.assertEqual(exp_client.post(self.refresh_url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Access token placed in refresh cookie must be rejected
        wrong_type_client = APIClient()
        wrong_type_client.cookies[settings.JWT_COOKIE_NAME] = reg.data['access']
        self.assertEqual(
            wrong_type_client.post(self.refresh_url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    # TC23 + TC24
    def test_logout_blacklists_refresh_token_and_clears_cookie(self):
        reg_response = self._register_farmer()
        old_cookie_value = reg_response.cookies[settings.JWT_COOKIE_NAME].value

        logout_response = self.client.post(self.logout_url)
        self.assertEqual(logout_response.status_code, status.HTTP_200_OK)
        self.assertEqual(logout_response.cookies[settings.JWT_COOKIE_NAME].value, '')

        replay_client = APIClient()
        replay_client.cookies[settings.JWT_COOKIE_NAME] = old_cookie_value
        refresh_response = replay_client.post(self.refresh_url)
        self.assertEqual(refresh_response.status_code, status.HTTP_401_UNAUTHORIZED)

    # TC25 + TC26 + role/user tampering checks
    def test_me_endpoint_security_and_no_tampering(self):
        # TC26: Unauthenticated rejected
        self.assertEqual(self.client.get(self.me_url).status_code, status.HTTP_401_UNAUTHORIZED)

        farmer_access = self._register_farmer().data['access']
        consumer_reg = self._register_consumer()
        consumer_id = consumer_reg.data['user']['id']

        # TC25: Authenticated returns own profile without password
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {farmer_access}')
        response = self.client.get(self.me_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            set(response.data['user'].keys()),
            {'id', 'full_name', 'email', 'mobile_number', 'role'},
        )
        self.assertEqual(response.data['user']['role'], 'FARMER')

        # Cannot modify own role via PATCH / PUT / POST on /api/auth/me/
        self.assertEqual(
            self.client.patch(self.me_url, {'role': 'ADMIN'}, format='json').status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertEqual(
            self.client.put(self.me_url, {'role': 'CONSUMER'}, format='json').status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )
        self.assertEqual(
            self.client.post(self.me_url, {'role': 'ADMIN'}, format='json').status_code,
            status.HTTP_405_METHOD_NOT_ALLOWED,
        )

        # Query-param tampering cannot expose another user's private info
        tamper_resp = self.client.get(f'{self.me_url}?id={consumer_id}&user_id={consumer_id}')
        self.assertEqual(tamper_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(tamper_resp.data['user']['email'], self.farmer_payload['email'])
        self.assertNotEqual(tamper_resp.data['user']['id'], consumer_id)

    # Role-based access control
    def test_role_based_access_control(self):
        self.assertEqual(
            self.client.get(self.farmer_status_url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertEqual(
            self.client.get(self.consumer_status_url).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        farmer_access = self._register_farmer().data['access']
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {farmer_access}')
        self.assertEqual(
            self.client.get(self.farmer_status_url).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(self.consumer_status_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        cache.clear()
        consumer_client = APIClient()
        consumer_access = consumer_client.post(
            self.register_url, self.consumer_payload, format='json'
        ).data['access']
        consumer_client.credentials(HTTP_AUTHORIZATION=f'Bearer {consumer_access}')
        self.assertEqual(
            consumer_client.get(self.consumer_status_url).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            consumer_client.get(self.farmer_status_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_csrf_enforced_on_cookie_refresh_and_logout(self):
        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_resp = csrf_client.get(self.csrf_url)
        self.assertEqual(csrf_resp.status_code, status.HTTP_200_OK)
        csrf_token = csrf_resp.data['csrfToken']

        reg_resp = csrf_client.post(self.register_url, self.farmer_payload, format='json')
        self.assertEqual(reg_resp.status_code, status.HTTP_201_CREATED)

        # Missing CSRF header blocked on refresh & logout
        self.assertEqual(csrf_client.post(self.refresh_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(csrf_client.post(self.logout_url).status_code, status.HTTP_403_FORBIDDEN)

        # Valid CSRF header succeeds on refresh & logout
        allowed = csrf_client.post(self.refresh_url, HTTP_X_CSRFTOKEN=csrf_token)
        self.assertEqual(allowed.status_code, status.HTTP_200_OK)
        self.assertIn('access', allowed.data)

        logged_out = csrf_client.post(self.logout_url, HTTP_X_CSRFTOKEN=csrf_token)
        self.assertEqual(logged_out.status_code, status.HTTP_200_OK)

    def test_health_endpoint_remains_public(self):
        response = self.client.get('/api/health/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], 'success')
        self.assertEqual(response.data['database'], 'connected')
