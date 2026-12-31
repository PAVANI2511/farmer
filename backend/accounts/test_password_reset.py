import re
from urllib.parse import parse_qs, urlparse

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


def _extract_uid_token(email_body):
    match = re.search(r'https?://[^\s]+/reset-password\?[^\s]+', email_body)
    assert match is not None, 'Reset link not found in email body'
    parsed = urlparse(match.group(0))
    params = parse_qs(parsed.query)
    return params['uid'][0], params['token'][0]


class RememberMeAndPasswordResetTests(TestCase):
    def setUp(self):
        cache.clear()
        mail.outbox.clear()
        self.register_url = '/api/auth/register/'
        self.login_url = '/api/auth/login/'
        self.refresh_url = '/api/auth/token/refresh/'
        self.logout_url = '/api/auth/logout/'
        self.reset_request_url = '/api/auth/password-reset/request/'
        self.reset_validate_url = '/api/auth/password-reset/validate/'
        self.reset_confirm_url = '/api/auth/password-reset/confirm/'

        self.client = APIClient()
        self.farmer_email = 'rm.farmer@example.com'
        self.farmer_password = 'InitialFarmPass@2026'
        self.consumer_email = 'rm.consumer@example.com'
        self.consumer_password = 'InitialBuyerPass@2026'

        self.client.post(
            self.register_url,
            {
                'full_name': 'Ravi Verma',
                'email': self.farmer_email,
                'mobile_number': '9876540001',
                'role': 'FARMER',
                'password': self.farmer_password,
                'confirm_password': self.farmer_password,
            },
            format='json',
        )
        self.client.post(
            self.register_url,
            {
                'full_name': 'Priya Menon',
                'email': self.consumer_email,
                'mobile_number': '9876540002',
                'role': 'CONSUMER',
                'password': self.consumer_password,
                'confirm_password': self.consumer_password,
            },
            format='json',
        )
        cache.clear()
        mail.outbox.clear()

    def test_remember_me_checked_sets_persistent_cookie_and_preserves_on_rotation(self):
        login_resp = self.client.post(
            self.login_url,
            {
                'email': self.farmer_email,
                'password': self.farmer_password,
                'remember_me': True,
            },
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(login_resp.data['remember_me'])

        cookie = login_resp.cookies[settings.JWT_COOKIE_NAME]
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], settings.JWT_COOKIE_SAMESITE)
        self.assertEqual(cookie['path'], settings.JWT_COOKIE_PATH)
        expected_max_age = str(int(settings.JWT_REMEMBER_ME_DAYS) * 24 * 60 * 60)
        self.assertEqual(str(cookie['max-age']), expected_max_age)

        # Signed refresh token carries remember_me=True
        token_obj = RefreshToken(cookie.value)
        self.assertTrue(token_obj['remember_me'])

        # Rotation preserves persistent cookie & remember_me claim
        refresh_resp = self.client.post(self.refresh_url)
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(refresh_resp.data['remember_me'])
        rotated_cookie = refresh_resp.cookies[settings.JWT_COOKIE_NAME]
        self.assertEqual(str(rotated_cookie['max-age']), expected_max_age)
        self.assertNotEqual(rotated_cookie.value, cookie.value)

        # Logout invalidates remembered session and blocks replay
        logout_resp = self.client.post(self.logout_url)
        self.assertEqual(logout_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(logout_resp.cookies[settings.JWT_COOKIE_NAME].value, '')

        replay = APIClient()
        replay.cookies[settings.JWT_COOKIE_NAME] = rotated_cookie.value
        self.assertEqual(replay.post(self.refresh_url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_remember_me_unchecked_uses_session_cookie(self):
        login_resp = self.client.post(
            self.login_url,
            {
                'email': self.consumer_email,
                'password': self.consumer_password,
                'remember_me': False,
            },
            format='json',
        )
        self.assertEqual(login_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(login_resp.data['remember_me'])

        cookie = login_resp.cookies[settings.JWT_COOKIE_NAME]
        self.assertTrue(cookie['httponly'])
        # Browser-session cookie has no max-age
        self.assertEqual(str(cookie['max-age']), '')

        # Rotation preserves session-only cookie
        refresh_resp = self.client.post(self.refresh_url)
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(refresh_resp.data['remember_me'])
        self.assertEqual(str(refresh_resp.cookies[settings.JWT_COOKIE_NAME]['max-age']), '')

    def test_password_reset_request_anti_enumeration_and_invalid_email(self):
        # Registered email sends exactly 1 email
        reg_resp = self.client.post(
            self.reset_request_url, {'email': self.farmer_email}, format='json'
        )
        self.assertEqual(reg_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(self.farmer_email, mail.outbox[0].to)
        self.assertIn('/reset-password?uid=', mail.outbox[0].body)

        # Unregistered email returns identical message and sends 0 emails
        unreg_resp = self.client.post(
            self.reset_request_url, {'email': 'doesnotexist@example.com'}, format='json'
        )
        self.assertEqual(unreg_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(reg_resp.data['message'], unreg_resp.data['message'])
        self.assertEqual(len(mail.outbox), 1)

        # Invalid email format rejected
        bad_resp = self.client.post(
            self.reset_request_url, {'email': 'not-an-email'}, format='json'
        )
        self.assertEqual(bad_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', bad_resp.data)

    def test_password_reset_full_flow_invalidates_sessions_and_blocks_reuse(self):
        # Create an active remembered session BEFORE resetting password
        login_resp = self.client.post(
            self.login_url,
            {
                'email': self.farmer_email,
                'password': self.farmer_password,
                'remember_me': True,
            },
            format='json',
        )
        active_refresh_cookie = login_resp.cookies[settings.JWT_COOKIE_NAME].value

        # Request reset link
        self.client.post(self.reset_request_url, {'email': self.farmer_email}, format='json')
        uid, token = _extract_uid_token(mail.outbox[0].body)

        # Validate endpoint confirms link is valid
        val_resp = self.client.get(self.reset_validate_url, {'uid': uid, 'token': token})
        self.assertEqual(val_resp.status_code, status.HTTP_200_OK)
        self.assertTrue(val_resp.data['valid'])

        # Weak password & mismatch rejected without consuming token
        weak_resp = self.client.post(
            self.reset_confirm_url,
            {
                'uid': uid,
                'token': token,
                'new_password': 'short',
                'confirm_password': 'short',
            },
            format='json',
        )
        self.assertEqual(weak_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('new_password', weak_resp.data)

        mismatch_resp = self.client.post(
            self.reset_confirm_url,
            {
                'uid': uid,
                'token': token,
                'new_password': 'NewStrongFarmPass@2027',
                'confirm_password': 'DifferentPassword@2027',
            },
            format='json',
        )
        self.assertEqual(mismatch_resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('confirm_password', mismatch_resp.data)

        # Successful reset
        new_password = 'NewStrongFarmPass@2027'
        confirm_resp = self.client.post(
            self.reset_confirm_url,
            {
                'uid': uid,
                'token': token,
                'new_password': new_password,
                'confirm_password': new_password,
            },
            format='json',
        )
        self.assertEqual(confirm_resp.status_code, status.HTTP_200_OK)

        # Previous refresh session MUST now be blacklisted
        old_session = APIClient()
        old_session.cookies[settings.JWT_COOKIE_NAME] = active_refresh_cookie
        self.assertEqual(
            old_session.post(self.refresh_url).status_code, status.HTTP_401_UNAUTHORIZED
        )

        # Old password rejected; new password accepted
        self.assertEqual(
            self.client.post(
                self.login_url,
                {'email': self.farmer_email, 'password': self.farmer_password},
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        new_login = self.client.post(
            self.login_url,
            {'email': self.farmer_email, 'password': new_password},
            format='json',
        )
        self.assertEqual(new_login.status_code, status.HTTP_200_OK)

        # Reusing the same reset link MUST fail
        self.assertEqual(
            self.client.get(self.reset_validate_url, {'uid': uid, 'token': token}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(
                self.reset_confirm_url,
                {
                    'uid': uid,
                    'token': token,
                    'new_password': 'AnotherStrongPass@2028',
                    'confirm_password': 'AnotherStrongPass@2028',
                },
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    @override_settings(PASSWORD_RESET_TIMEOUT=-1)
    def test_expired_and_invalid_reset_links_rejected(self):
        self.client.post(self.reset_request_url, {'email': self.consumer_email}, format='json')
        uid, token = _extract_uid_token(mail.outbox[0].body)

        # Expired token rejected
        self.assertEqual(
            self.client.get(self.reset_validate_url, {'uid': uid, 'token': token}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(
                self.reset_confirm_url,
                {
                    'uid': uid,
                    'token': token,
                    'new_password': 'ExpiredAttemptPass@2027',
                    'confirm_password': 'ExpiredAttemptPass@2027',
                },
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Malformed uid / tampered token rejected
        self.assertEqual(
            self.client.get(self.reset_validate_url, {'uid': 'bad-uid', 'token': 'bad-tok'}).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    def test_password_reset_request_rate_limited(self):
        cache.clear()
        statuses = []
        for _ in range(7):
            resp = self.client.post(
                self.reset_request_url,
                {'email': 'ratelimit@example.com'},
                format='json',
            )
            statuses.append(resp.status_code)
        self.assertIn(status.HTTP_429_TOO_MANY_REQUESTS, statuses)

    def test_reset_link_expires_at_30_minutes_without_waiting(self):
        from datetime import datetime, timezone
        from unittest.mock import patch
        from django.contrib.auth.tokens import default_token_generator

        self.assertEqual(settings.PASSWORD_RESET_TIMEOUT, 1800)

        self.client.post(self.reset_request_url, {'email': self.consumer_email}, format='json')
        self.assertIn('valid for 30 minutes', mail.outbox[0].body)
        uid, token = _extract_uid_token(mail.outbox[0].body)

        base_now = default_token_generator._now()

        # At 29 minutes (1740s): token MUST still be valid
        with patch.object(
            default_token_generator,
            '_now',
            return_value=base_now.replace() + __import__('datetime').timedelta(minutes=29),
        ):
            ok_resp = self.client.get(self.reset_validate_url, {'uid': uid, 'token': token})
            self.assertEqual(ok_resp.status_code, status.HTTP_200_OK)
            self.assertTrue(ok_resp.data['valid'])

        # At 31 minutes (1860s): token MUST be rejected as expired
        with patch.object(
            default_token_generator,
            '_now',
            return_value=base_now.replace() + __import__('datetime').timedelta(minutes=31),
        ):
            exp_val = self.client.get(self.reset_validate_url, {'uid': uid, 'token': token})
            self.assertEqual(exp_val.status_code, status.HTTP_400_BAD_REQUEST)
            exp_confirm = self.client.post(
                self.reset_confirm_url,
                {
                    'uid': uid,
                    'token': token,
                    'new_password': 'LateConsumerPass@2027',
                    'confirm_password': 'LateConsumerPass@2027',
                },
                format='json',
            )
            self.assertEqual(exp_confirm.status_code, status.HTTP_400_BAD_REQUEST)

    def test_cross_account_token_and_host_header_spoofing_blocked(self):
        from django.utils.encoding import force_bytes
        from django.utils.http import urlsafe_base64_encode

        # Request reset for Farmer, attempt to use Farmer's token with Consumer's uid
        self.client.post(
            self.reset_request_url,
            {'email': self.farmer_email},
            format='json',
            HTTP_HOST='evil-attacker.example.com',
        )
        # Even if host header is spoofed, reset link must use trusted FRONTEND_URL
        # (Django rejects disallowed hosts via ALLOWED_HOSTS, or if allowed uses FRONTEND_URL)
        self.assertEqual(len(mail.outbox), 0)  # DisallowedHost blocked by ALLOWED_HOSTS

        self.client.post(self.reset_request_url, {'email': self.farmer_email}, format='json')
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(f'{settings.FRONTEND_URL}/reset-password?uid=', mail.outbox[0].body)
        _, farmer_token = _extract_uid_token(mail.outbox[0].body)

        consumer = User.objects.get(email=self.consumer_email)
        consumer_uid = urlsafe_base64_encode(force_bytes(consumer.pk))
        spoof_resp = self.client.post(
            self.reset_confirm_url,
            {
                'uid': consumer_uid,
                'token': farmer_token,
                'new_password': 'HijackedPassword@2027',
                'confirm_password': 'HijackedPassword@2027',
            },
            format='json',
        )
        self.assertEqual(spoof_resp.status_code, status.HTTP_400_BAD_REQUEST)
        consumer.refresh_from_db()
        self.assertTrue(consumer.check_password(self.consumer_password))

    def test_consumer_password_reset_flow_and_session_invalidation(self):
        login_resp = self.client.post(
            self.login_url,
            {
                'email': self.consumer_email,
                'password': self.consumer_password,
                'remember_me': True,
            },
            format='json',
        )
        old_refresh = login_resp.cookies[settings.JWT_COOKIE_NAME].value

        self.client.post(self.reset_request_url, {'email': self.consumer_email}, format='json')
        uid, token = _extract_uid_token(mail.outbox[0].body)

        new_pw = 'FreshBuyerPass@2027'
        resp = self.client.post(
            self.reset_confirm_url,
            {
                'uid': uid,
                'token': token,
                'new_password': new_pw,
                'confirm_password': new_pw,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        # Old refresh invalidated, old password rejected, new password accepted
        old_client = APIClient()
        old_client.cookies[settings.JWT_COOKIE_NAME] = old_refresh
        self.assertEqual(old_client.post(self.refresh_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(
            self.client.post(
                self.login_url,
                {'email': self.consumer_email, 'password': self.consumer_password},
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.post(
                self.login_url,
                {'email': self.consumer_email, 'password': new_pw},
                format='json',
            ).status_code,
            status.HTTP_200_OK,
        )
