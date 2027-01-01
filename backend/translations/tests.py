import urllib.error
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework import status
from rest_framework.test import APIClient

from negotiations.models import Negotiation, NegotiationHistory
from orders.models import Order
from products.models import Category, Product

from .models import TranslationCache, TranslationUsageMetric
from .services import chunk_text

User = get_user_model()


def _mock_sarvam_response(translated_text):
    mock_resp = MagicMock()
    mock_resp.read.return_value = f'{{"translated_text": "{translated_text}"}}'.encode('utf-8')
    mock_resp.__enter__.return_value = mock_resp
    mock_resp.__exit__.return_value = None
    return mock_resp


@override_settings(SARVAM_API_KEY='test-dummy-key-never-real')
class SarvamTranslationAPITests(TestCase):
    def setUp(self):
        cache.clear()
        self.f1_c = self._reg('Farmer One', 'tr.f1@example.com', '9876509001', 'FARMER', 'StrongFarm1@2027')
        self.c1_c = self._reg('Consumer One', 'tr.c1@example.com', '9876509002', 'CONSUMER', 'StrongBuy1@2027')
        self.c2_c = self._reg('Consumer Two', 'tr.c2@example.com', '9876509003', 'CONSUMER', 'StrongBuy2@2027')

        self.f1 = User.objects.get(email='tr.f1@example.com')
        self.c1 = User.objects.get(email='tr.c1@example.com')
        self.fruits = Category.objects.get(slug='fruits')
        self.mango = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='Fresh organic mangoes',
            description='Sweet farm-direct mangoes harvested naturally.',
            price_per_unit=Decimal('120.00'),
            available_quantity=Decimal('25.00'),
            unit='KG',
            is_organic=True,
            is_active=True,
            source_language='en-IN',
        )

    def _reg(self, name, email, mob, role, pw):
        cache.clear()
        cl = APIClient()
        r = cl.post(
            '/api/auth/register/',
            {'full_name': name, 'email': email, 'mobile_number': mob, 'role': role, 'password': pw, 'confirm_password': pw},
            format='json',
        )
        self.assertEqual(r.status_code, status.HTTP_201_CREATED)
        cl.credentials(HTTP_AUTHORIZATION=f'Bearer {r.data["access"]}')
        return cl

    def test_languages_endpoint_public_and_returns_23_languages(self):
        anon = APIClient()
        r = anon.get('/api/translations/languages/')
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.assertEqual(r.data['count'], 23)
        self.assertEqual(r.data['model'], 'sarvam-translate:v1')
        self.assertEqual(r.data['mode'], 'formal')
        codes = {l['code'] for l in r.data['languages']}
        for code in ('en-IN', 'te-IN', 'hi-IN', 'ta-IN', 'kn-IN', 'ml-IN', 'od-IN', 'ur-IN', 'sa-IN', 'doi-IN'):
            self.assertIn(code, codes)
        ur = next(l for l in r.data['languages'] if l['code'] == 'ur-IN')
        self.assertTrue(ur['rtl'])

    def test_preference_persistence_and_auth_required(self):
        anon = APIClient()
        self.assertEqual(anon.get('/api/translations/preferences/').status_code, status.HTTP_401_UNAUTHORIZED)

        p = self.c1_c.patch('/api/translations/preferences/', {'preferred_language': 'te-IN'}, format='json')
        self.assertEqual(p.status_code, status.HTTP_200_OK)
        self.assertEqual(p.data['preferred_language'], 'te-IN')
        self.assertEqual(p.data['short_code'], 'te')

        # Odia maps od-IN <-> or cleanly
        p_od = self.c1_c.patch('/api/translations/preferences/', {'preferred_language': 'od-IN'}, format='json')
        self.assertEqual(p_od.status_code, status.HTTP_200_OK)
        self.assertEqual(p_od.data['preferred_language'], 'od-IN')

        self.assertEqual(
            self.c1_c.patch('/api/translations/preferences/', {'preferred_language': 'xx-YY'}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

    @patch('translations.services.urllib.request.urlopen')
    def test_translate_cache_hit_miss_same_lang_and_validation(self, mock_urlopen):
        mock_urlopen.return_value = _mock_sarvam_response('తాజా సేంద్రీయ టమాటాలు')

        # Validation errors
        self.assertEqual(self.c1_c.post('/api/translations/translate/', {'text': '', 'source_language': 'en-IN', 'target_language': 'te-IN'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.c1_c.post('/api/translations/translate/', {'text': 'x' * 5001, 'source_language': 'en-IN', 'target_language': 'te-IN'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.c1_c.post('/api/translations/translate/', {'text': 'Hi', 'source_language': 'bad', 'target_language': 'te-IN'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

        # Same language skips external API
        same = self.c1_c.post('/api/translations/translate/', {'text': 'Hello', 'source_language': 'en-IN', 'target_language': 'en-IN'}, format='json')
        self.assertEqual(same.status_code, status.HTTP_200_OK)
        self.assertTrue(same.data['skipped'])
        self.assertEqual(mock_urlopen.call_count, 0)

        # First call: cache miss -> external call
        r1 = self.c1_c.post('/api/translations/translate/', {'text': 'Fresh organic tomatoes', 'source_language': 'en-IN', 'target_language': 'te-IN'}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertFalse(r1.data['cached'])
        self.assertEqual(r1.data['translated_text'], 'తాజా సేంద్రీయ టమాటాలు')
        self.assertEqual(mock_urlopen.call_count, 1)

        # Second call: cache hit -> zero external call
        r2 = self.c1_c.post('/api/translations/translate/', {'text': 'Fresh organic tomatoes', 'source_language': 'en-IN', 'target_language': 'te-IN'}, format='json')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.assertTrue(r2.data['cached'])
        self.assertEqual(mock_urlopen.call_count, 1)
        self.assertTrue(TranslationUsageMetric.objects.filter(target_language='te-IN', cache_hits=1, api_calls=1).exists())

    @patch('translations.services.urllib.request.urlopen')
    def test_product_translation_cache_invalidation_and_multilingual_search(self, mock_urlopen):
        mock_urlopen.side_effect = [
            _mock_sarvam_response('తాజా సేంద్రీయ మామిడి'),
            _mock_sarvam_response('సహజంగా పండించిన తీపి మామిడి పండ్లు.'),
            _mock_sarvam_response('పండ్లు'),
        ]
        r = self.c1_c.post(f'/api/translations/products/{self.mango.id}/', {'target_language': 'te-IN'}, format='json')
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.assertEqual(r.data['translated']['name'], 'తాజా సేంద్రీయ మామిడి')
        self.assertEqual(r.data['original']['name'], 'Fresh organic mangoes')

        # Multilingual search finds product via cached Telugu translation!
        sr = self.c1_c.get('/api/products/marketplace/', {'q': 'మామిడి'})
        self.assertEqual(sr.status_code, status.HTTP_200_OK)
        self.assertEqual(sr.data['count'], 1)

        # Farmer edits product name -> outdated cache invalidated!
        self.assertEqual(
            self.f1_c.patch(f'/api/products/farmer/{self.mango.id}/', {'name': 'Organic Alphonso Mangoes'}, format='json').status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(TranslationCache.objects.filter(resource_type='PRODUCT', resource_id=self.mango.id).count(), 0)

        # Same-language product stays 200 skipped even if English category translation hits quota (402)
        te_prod = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='తాజా మామిడి',
            description='సహజమైన పండ్లు',
            price_per_unit=Decimal('140.00'),
            available_quantity=Decimal('10.00'),
            unit='KG',
            is_active=True,
            source_language='te-IN',
        )
        mock_urlopen.side_effect = urllib.error.HTTPError('url', 402, 'Payment Required', {}, None)
        same_p = self.c1_c.post(f'/api/translations/products/{te_prod.id}/', {'target_language': 'te-IN'}, format='json')
        self.assertEqual(same_p.status_code, status.HTTP_200_OK)
        self.assertTrue(same_p.data['skipped'])
        self.assertEqual(same_p.data['translated']['name'], 'తాజా మామిడి')
        self.assertEqual(same_p.data['translated']['category_name'], self.fruits.name)

    @patch('translations.services.urllib.request.urlopen')
    def test_negotiation_and_order_translation_privacy_and_permissions(self, mock_urlopen):
        # Negotiation message translation: outsiders get 404
        nr = self.c1_c.post('/api/negotiations/', {'product_id': self.mango.id, 'offered_price': '100', 'requested_quantity': '5', 'message': 'Can we do 100?'}, format='json')
        nid = nr.data['negotiation']['id']
        self.assertEqual(self.c2_c.post(f'/api/translations/negotiations/{nid}/', {'target_language': 'hi-IN'}, format='json').status_code, status.HTTP_404_NOT_FOUND)

        mock_urlopen.return_value = _mock_sarvam_response('क्या हम 100 में कर सकते हैं?')
        tr_n = self.f1_c.post(f'/api/translations/negotiations/{nid}/', {'target_language': 'hi-IN'}, format='json')
        self.assertEqual(tr_n.status_code, status.HTTP_200_OK)
        self.assertEqual(len(tr_n.data['messages']), 1)

        # Order translation sends ONLY consumer_notes (NEVER private delivery address/phone!)
        ord_r = self.c1_c.post('/api/orders/', {
            'product_id': self.mango.id,
            'quantity': '2',
            'delivery_recipient_name': 'Private Name',
            'delivery_phone': '9876543210',
            'delivery_address': 'TOP SECRET ADDRESS 99',
            'delivery_city': 'Hyderabad',
            'delivery_state': 'Telangana',
            'delivery_pin_code': '500001',
            'consumer_notes': 'Please pack carefully',
        }, format='json')
        oid = ord_r.data['order']['id']
        self.assertEqual(self.c2_c.post(f'/api/translations/orders/{oid}/', {'target_language': 'hi-IN'}, format='json').status_code, status.HTTP_404_NOT_FOUND)

        mock_urlopen.reset_mock()
        mock_urlopen.return_value = _mock_sarvam_response('कृपया सावधानी से पैक करें')
        tr_o = self.f1_c.post(f'/api/translations/orders/{oid}/', {'target_language': 'hi-IN'}, format='json')
        self.assertEqual(tr_o.status_code, status.HTTP_200_OK)
        sent_body = mock_urlopen.call_args[0][0].data.decode('utf-8')
        self.assertNotIn('TOP SECRET ADDRESS 99', sent_body)
        self.assertNotIn('9876543210', sent_body)

    @patch('translations.services.urllib.request.urlopen')
    def test_provider_errors_timeout_401_429_and_chunking(self, mock_urlopen):
        # Timeout -> 504
        mock_urlopen.side_effect = TimeoutError('timed out')
        r_to = self.c1_c.post('/api/translations/translate/', {'text': 'Hello timeout', 'source_language': 'en-IN', 'target_language': 'hi-IN'}, format='json')
        self.assertEqual(r_to.status_code, status.HTTP_504_GATEWAY_TIMEOUT)

        # 401 -> 502 (never exposes key)
        mock_urlopen.side_effect = urllib.error.HTTPError('url', 401, 'Unauthorized', {}, None)
        r_401 = self.c1_c.post('/api/translations/translate/', {'text': 'Hello auth', 'source_language': 'en-IN', 'target_language': 'ta-IN'}, format='json')
        self.assertEqual(r_401.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertNotIn('test-dummy-key', str(r_401.data))

        # 429 -> 429
        mock_urlopen.side_effect = urllib.error.HTTPError('url', 429, 'Too Many', {}, None)
        r_429 = self.c1_c.post('/api/translations/translate/', {'text': 'Hello limit', 'source_language': 'en-IN', 'target_language': 'kn-IN'}, format='json')
        self.assertEqual(r_429.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        # 402 -> 503 (quota/credits exhausted, never exposes key)
        mock_urlopen.side_effect = urllib.error.HTTPError('url', 402, 'Payment Required', {}, None)
        r_402 = self.c1_c.post('/api/translations/translate/', {'text': 'Hello quota', 'source_language': 'en-IN', 'target_language': 'ml-IN'}, format='json')
        self.assertEqual(r_402.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertIn('credits', str(r_402.data).lower())
        self.assertNotIn('test-dummy-key', str(r_402.data))

        # Chunking splits long text cleanly without truncation
        long_txt = 'Fresh organic farm produce delivered daily. ' * 60
        chunks = chunk_text(long_txt, 1800)
        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(len(c) <= 1800 for c in chunks))
        self.assertIn('Fresh organic', chunks[0])

    @override_settings(SARVAM_API_KEY='')
    def test_missing_api_key_returns_503(self):
        r = self.c1_c.post('/api/translations/translate/', {'text': 'Hello world', 'source_language': 'en-IN', 'target_language': 'hi-IN'}, format='json')
        self.assertEqual(r.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
