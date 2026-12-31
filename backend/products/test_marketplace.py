import os
import shutil
import tempfile
from datetime import timedelta
from decimal import Decimal
from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from accounts.models import FarmerProfile
from products.models import Category, Product

User = get_user_model()
TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix='fm_mkt_test_media_')


def _make_png(color=(22, 163, 74)):
    buf = BytesIO()
    Image.new('RGB', (40, 40), color=color).save(buf, format='PNG')
    buf.seek(0)
    return buf.getvalue()


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class ConsumerMarketplaceAPITests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        if os.path.exists(TEMP_MEDIA_ROOT):
            shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.list_url = '/api/products/marketplace/'
        self.farmer_url = '/api/products/farmer/'

        self.farmer1_client = self._reg('Ramesh Reddy', 'mkt.f1@example.com', '9876531001', 'FARMER', 'StrongFarm1@2026')
        self.farmer2_client = self._reg('Sita Devi', 'mkt.f2@example.com', '9876531002', 'FARMER', 'StrongFarm2@2026')
        self.consumer_client = self._reg('Ananya Rao', 'mkt.c1@example.com', '9876531003', 'CONSUMER', 'StrongBuy1@2026')

        self.farmer1 = User.objects.get(email='mkt.f1@example.com')
        self.farmer2 = User.objects.get(email='mkt.f2@example.com')
        self.consumer = User.objects.get(email='mkt.c1@example.com')

        # Populate Farmer 1 public & private profile fields to verify zero private leak
        FarmerProfile.objects.update_or_create(
            user=self.farmer1,
            defaults={
                'farm_name': 'Green Valley Orchard',
                'farming_method': 'ORGANIC',
                'farming_experience_years': 12,
                'farm_description': 'Certified natural orchard producing seasonal fruits.',
                'village': 'SecretVillage',
                'mandal_taluk': 'SecretMandal',
                'district': 'Chittoor',
                'state': 'Andhra Pradesh',
                'pin_code': '517001',
                'country': 'India',
            },
        )

        self.fruits = Category.objects.get(slug='fruits')
        self.vegetables = Category.objects.get(slug='vegetables')
        self.rice = Category.objects.get(slug='rice')
        self.spices = Category.objects.get(slug='spices')

        # Visible active, in-stock products
        self.mango = Product.objects.create(
            farmer=self.farmer1,
            category=self.fruits,
            name='Banganapalli Mango',
            description="Sweet naturally ripened mangoes; 'fresh' & ₹120/kg!",
            image=SimpleUploadedFile('mango.png', _make_png((245, 158, 11)), content_type='image/png'),
            price_per_unit=Decimal('120.00'),
            available_quantity=Decimal('50.00'),
            unit='KG',
            harvest_date='2026-12-30',
            is_organic=True,
            is_active=True,
        )
        self.tomato = Product.objects.create(
            farmer=self.farmer1,
            category=self.vegetables,
            name='Desi Tomato',
            description='Juicy red country tomatoes.',
            price_per_unit=Decimal('40.00'),
            available_quantity=Decimal('25.00'),
            unit='KG',
            is_organic=False,
            is_active=True,
        )
        self.sona_rice = Product.objects.create(
            farmer=self.farmer2,
            category=self.rice,
            name='Sona Masoori Rice',
            description='Aged Krishna delta rice.',
            price_per_unit=Decimal('68.50'),
            available_quantity=Decimal('100.00'),
            unit='KG',
            is_organic=False,
            is_active=True,
        )
        self.turmeric = Product.objects.create(
            farmer=self.farmer2,
            category=self.spices,
            name='Organic Erode Turmeric',
            description='Pure heirloom turmeric powder.',
            price_per_unit=Decimal('220.00'),
            available_quantity=Decimal('15.00'),
            unit='KG',
            is_organic=True,
            is_active=True,
        )

        # Hidden products (must NEVER appear in consumer marketplace)
        self.inactive_prod = Product.objects.create(
            farmer=self.farmer1,
            category=self.fruits,
            name='Hidden Inactive Guava',
            description='Should not appear.',
            price_per_unit=Decimal('55.00'),
            available_quantity=Decimal('20.00'),
            unit='KG',
            is_organic=True,
            is_active=False,
        )
        self.oos_prod = Product.objects.create(
            farmer=self.farmer1,
            category=self.vegetables,
            name='Hidden Zero Stock Onion',
            description='Out of stock item.',
            price_per_unit=Decimal('30.00'),
            available_quantity=Decimal('0.00'),
            unit='KG',
            is_organic=False,
            is_active=True,
        )
        self.disabled_farmer = User.objects.create_user(
            username='disabled_farmer_mkt',
            email='disabled.f@example.com',
            password='StrongPassword@2026',
            is_active=False,
        )
        from accounts.models import UserProfile
        UserProfile.objects.create(
            user=self.disabled_farmer,
            full_name='Disabled Farmer',
            mobile_number='9876531999',
            role='FARMER',
        )
        self.disabled_farmer_prod = Product.objects.create(
            farmer=self.disabled_farmer,
            category=self.fruits,
            name='Hidden Disabled Farmer Apple',
            description='Should not appear.',
            price_per_unit=Decimal('90.00'),
            available_quantity=Decimal('10.00'),
            unit='KG',
            is_organic=False,
            is_active=True,
        )

    def _reg(self, name, email, mobile, role, password):
        cache.clear()
        client = APIClient()
        resp = client.post(
            '/api/auth/register/',
            {
                'full_name': name,
                'email': email,
                'mobile_number': mobile,
                'role': role,
                'password': password,
                'confirm_password': password,
            },
            format='json',
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {resp.data["access"]}')
        return client

    def test_visibility_rules_exclude_inactive_oos_and_disabled_farmer(self):
        resp = self.consumer_client.get(self.list_url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['count'], 4)
        ids = {p['id'] for p in resp.data['results']}
        self.assertEqual(ids, {self.mango.id, self.tomato.id, self.sona_rice.id, self.turmeric.id})
        self.assertNotIn(self.inactive_prod.id, ids)
        self.assertNotIn(self.oos_prod.id, ids)
        self.assertNotIn(self.disabled_farmer_prod.id, ids)

        # Direct detail access to hidden products returns 404
        for hidden_id in (self.inactive_prod.id, self.oos_prod.id, self.disabled_farmer_prod.id, 999999):
            self.assertEqual(self.consumer_client.get(f'{self.list_url}{hidden_id}/').status_code, status.HTTP_404_NOT_FOUND)

    def test_product_detail_exposes_only_public_farmer_info(self):
        resp = self.consumer_client.get(f'{self.list_url}{self.mango.id}/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        prod = resp.data['product']
        self.assertEqual(prod['name'], 'Banganapalli Mango')
        self.assertTrue(prod['image_url'].startswith('/media/product_images/'))
        self.assertEqual(prod['harvest_date'], '2026-12-30')

        farmer = prod['farmer']
        self.assertEqual(farmer['farmer_name'], 'Ramesh Reddy')
        self.assertEqual(farmer['farm_name'], 'Green Valley Orchard')
        self.assertEqual(farmer['farming_method_label'], 'Organic')
        self.assertEqual(farmer['farming_experience_years'], 12)
        self.assertEqual(farmer['district'], 'Chittoor')
        self.assertEqual(farmer['state'], 'Andhra Pradesh')
        self.assertEqual(farmer['country'], 'India')

        # Strictly ensure zero private fields appear anywhere in response
        for forbidden in ('email', 'mobile_number', 'password', 'username', 'village', 'mandal_taluk', 'pin_code', 'is_staff', 'is_superuser'):
            self.assertNotIn(forbidden, farmer)
            self.assertNotIn(forbidden, prod)

    def test_search_by_name_category_description_farmer_and_special_chars(self):
        # Product name (case-insensitive)
        r_name = self.consumer_client.get(self.list_url, {'q': 'MANGO'})
        self.assertEqual([p['id'] for p in r_name.data['results']], [self.mango.id])

        # Category name
        r_cat = self.consumer_client.get(self.list_url, {'q': 'spices'})
        self.assertEqual([p['id'] for p in r_cat.data['results']], [self.turmeric.id])

        # Description
        r_desc = self.consumer_client.get(self.list_url, {'q': 'krishna delta'})
        self.assertEqual([p['id'] for p in r_desc.data['results']], [self.sona_rice.id])

        # Farmer name
        r_farmer = self.consumer_client.get(self.list_url, {'q': 'sita devi'})
        self.assertEqual(r_farmer.data['count'], 2)

        # Spaces & special characters safely handled
        r_sp = self.consumer_client.get(self.list_url, {'q': "  'fresh' & ₹120/kg!  "})
        self.assertEqual(r_sp.status_code, status.HTTP_200_OK)
        self.assertEqual([p['id'] for p in r_sp.data['results']], [self.mango.id])

        # SQL injection-like input safely returns empty list
        r_sqli = self.consumer_client.get(self.list_url, {'q': "' OR 1=1 --"})
        self.assertEqual(r_sqli.status_code, status.HTTP_200_OK)
        self.assertEqual(r_sqli.data['count'], 0)

    def test_filters_sorting_combined_and_validation(self):
        # Category by ID and slug
        self.assertEqual(self.consumer_client.get(self.list_url, {'category': self.fruits.id}).data['count'], 1)
        self.assertEqual(self.consumer_client.get(self.list_url, {'category': 'rice'}).data['count'], 1)

        # Price range
        r_price = self.consumer_client.get(self.list_url, {'min_price': '50', 'max_price': '150'})
        self.assertEqual({p['id'] for p in r_price.data['results']}, {self.mango.id, self.sona_rice.id})

        # Organic filter
        r_org = self.consumer_client.get(self.list_url, {'organic': 'true'})
        self.assertEqual({p['id'] for p in r_org.data['results']}, {self.mango.id, self.turmeric.id})
        r_conv = self.consumer_client.get(self.list_url, {'organic': 'false'})
        self.assertEqual({p['id'] for p in r_conv.data['results']}, {self.tomato.id, self.sona_rice.id})

        # Sorting
        p_asc = [p['name'] for p in self.consumer_client.get(self.list_url, {'sort': 'price_asc'}).data['results']]
        self.assertEqual(p_asc, ['Desi Tomato', 'Sona Masoori Rice', 'Banganapalli Mango', 'Organic Erode Turmeric'])
        p_desc = [p['name'] for p in self.consumer_client.get(self.list_url, {'sort': 'price_desc'}).data['results']]
        self.assertEqual(p_desc, list(reversed(p_asc)))
        n_asc = [p['name'] for p in self.consumer_client.get(self.list_url, {'sort': 'name_asc'}).data['results']]
        self.assertEqual(n_asc, ['Banganapalli Mango', 'Desi Tomato', 'Organic Erode Turmeric', 'Sona Masoori Rice'])
        n_desc = [p['name'] for p in self.consumer_client.get(self.list_url, {'sort': 'name_desc'}).data['results']]
        self.assertEqual(n_desc, list(reversed(n_asc)))
        o_asc = [p['id'] for p in self.consumer_client.get(self.list_url, {'sort': 'oldest'}).data['results']]
        self.assertEqual(o_asc[0], self.mango.id)
        n_new = [p['id'] for p in self.consumer_client.get(self.list_url, {'sort': 'newest'}).data['results']]
        self.assertEqual(n_new[0], self.turmeric.id)

        # Combined search + filter + sort
        r_combo = self.consumer_client.get(
            self.list_url,
            {'q': 'r', 'organic': 'true', 'min_price': '100', 'max_price': '250', 'sort': 'price_desc'},
        )
        self.assertEqual([p['id'] for p in r_combo.data['results']], [self.turmeric.id, self.mango.id])

        # Invalid query parameters rejected with 400
        bad_params = [
            {'category': 'nonexistent'},
            {'min_price': '-5'},
            {'max_price': 'abc'},
            {'min_price': '200', 'max_price': '50'},
            {'organic': 'maybe'},
            {'in_stock': 'false'},
            {'sort': 'random'},
            {'page': '0'},
            {'page': 'abc'},
            {'page_size': '100'},
            {'q': 'x' * 101},
        ]
        for bp in bad_params:
            self.assertEqual(self.consumer_client.get(self.list_url, bp).status_code, status.HTTP_400_BAD_REQUEST, msg=str(bp))

    def test_pagination(self):
        p1 = self.consumer_client.get(self.list_url, {'page': '1', 'page_size': '2', 'sort': 'price_asc'})
        self.assertEqual(p1.status_code, status.HTTP_200_OK)
        self.assertEqual(p1.data['count'], 4)
        self.assertEqual(p1.data['total_pages'], 2)
        self.assertTrue(p1.data['has_next'])
        self.assertFalse(p1.data['has_previous'])
        self.assertEqual(len(p1.data['results']), 2)

        p2 = self.consumer_client.get(self.list_url, {'page': '2', 'page_size': '2', 'sort': 'price_asc'})
        self.assertEqual(p2.data['page'], 2)
        self.assertFalse(p2.data['has_next'])
        self.assertTrue(p2.data['has_previous'])
        self.assertEqual(len(p2.data['results']), 2)
        self.assertNotEqual(p1.data['results'][0]['id'], p2.data['results'][0]['id'])

    def test_farmer_to_consumer_live_lifecycle_sync(self):
        # Farmer updates price & stock -> reflected immediately for consumer
        self.farmer1_client.patch(
            f'{self.farmer_url}{self.mango.id}/',
            {'price_per_unit': '145.00', 'available_quantity': '30.00'},
            format='json',
        )
        d1 = self.consumer_client.get(f'{self.list_url}{self.mango.id}/')
        self.assertEqual(d1.data['product']['price_per_unit'], '145.00')
        self.assertEqual(d1.data['product']['available_quantity'], '30.00')

        # Farmer deactivates -> disappears from list & detail returns 404
        self.farmer1_client.patch(f'{self.farmer_url}{self.mango.id}/status/', {'is_active': False}, format='json')
        self.assertEqual(self.consumer_client.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_404_NOT_FOUND)
        self.assertNotIn(self.mango.id, [p['id'] for p in self.consumer_client.get(self.list_url).data['results']])

        # Farmer reactivates -> reappears
        self.farmer1_client.patch(f'{self.farmer_url}{self.mango.id}/status/', {'is_active': True}, format='json')
        self.assertEqual(self.consumer_client.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_200_OK)

        # Farmer sets stock to 0 -> disappears
        self.farmer1_client.patch(f'{self.farmer_url}{self.mango.id}/stock/', {'available_quantity': '0'}, format='json')
        self.assertEqual(self.consumer_client.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_404_NOT_FOUND)

        # Restore stock then delete -> permanently 404
        self.farmer1_client.patch(f'{self.farmer_url}{self.mango.id}/stock/', {'available_quantity': '12'}, format='json')
        self.assertEqual(self.consumer_client.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_200_OK)
        self.farmer1_client.delete(f'{self.farmer_url}{self.mango.id}/')
        self.assertEqual(self.consumer_client.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_404_NOT_FOUND)

    def test_security_auth_roles_and_expired_jwt_recovery(self):
        # Unauthenticated -> 401
        anon = APIClient()
        self.assertEqual(anon.get(self.list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_401_UNAUTHORIZED)

        # Farmer blocked from consumer marketplace endpoints -> 403
        self.assertEqual(self.farmer1_client.get(self.list_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.farmer1_client.get(f'{self.list_url}{self.mango.id}/').status_code, status.HTTP_403_FORBIDDEN)

        # Consumer cannot mutate via marketplace or farmer endpoints -> 405 / 403
        self.assertEqual(self.consumer_client.post(self.list_url, {}, format='json').status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.consumer_client.patch(f'{self.farmer_url}{self.mango.id}/', {'price_per_unit': '1'}, format='json').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.consumer_client.delete(f'{self.farmer_url}{self.mango.id}/').status_code, status.HTTP_403_FORBIDDEN)

        # Expired JWT -> 401, refresh cookie recovers -> 200
        client = APIClient()
        login = client.post('/api/auth/login/', {'email': 'mkt.c1@example.com', 'password': 'StrongBuy1@2026'}, format='json')
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        expired = AccessToken.for_user(self.consumer)
        expired.set_exp(lifetime=timedelta(seconds=-10))
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {str(expired)}')
        self.assertEqual(client.get(self.list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        csrf = client.cookies.get('csrftoken').value if 'csrftoken' in client.cookies else ''
        ref = client.post('/api/auth/token/refresh/', {}, format='json', HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(ref.status_code, status.HTTP_200_OK)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {ref.data["access"]}')
        self.assertEqual(client.get(self.list_url).status_code, status.HTTP_200_OK)
