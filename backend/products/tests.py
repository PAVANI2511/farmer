import os
import shutil
import tempfile
from decimal import Decimal
from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from products.models import Category, Product

User = get_user_model()
TEMP_MEDIA_ROOT = tempfile.mkdtemp(prefix='fm_prod_test_media_')


def _make_image_bytes(img_format='PNG', size=(48, 48), color=(22, 163, 74)):
    buf = BytesIO()
    Image.new('RGB', size, color=color).save(buf, format=img_format)
    buf.seek(0)
    return buf.getvalue()


@override_settings(MEDIA_ROOT=TEMP_MEDIA_ROOT)
class FarmerProductManagementTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        if os.path.exists(TEMP_MEDIA_ROOT):
            shutil.rmtree(TEMP_MEDIA_ROOT, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.register_url = '/api/auth/register/'
        self.categories_url = '/api/products/categories/'
        self.summary_url = '/api/products/farmer/summary/'
        self.list_create_url = '/api/products/farmer/'

        self.farmer1_client = self._register_and_auth(
            'Farmer One', 'f1.prod@example.com', '9876511001', 'FARMER', 'StrongFarm1@2026'
        )
        self.farmer2_client = self._register_and_auth(
            'Farmer Two', 'f2.prod@example.com', '9876511002', 'FARMER', 'StrongFarm2@2026'
        )
        self.consumer_client = self._register_and_auth(
            'Consumer One', 'c1.prod@example.com', '9876511003', 'CONSUMER', 'StrongBuy1@2026'
        )

        self.farmer1 = User.objects.get(email='f1.prod@example.com')
        self.farmer2 = User.objects.get(email='f2.prod@example.com')
        self.vegetables = Category.objects.get(slug='vegetables')
        self.fruits = Category.objects.get(slug='fruits')

        self.valid_payload = {
            'name': 'Fresh Organic Tomatoes',
            'category': self.vegetables.id,
            'description': 'Farm-fresh naturally grown red tomatoes harvested today.',
            'price_per_unit': '45.50',
            'available_quantity': '30.00',
            'unit': 'KG',
            'harvest_date': '2026-12-30',
            'is_organic': True,
            'is_active': True,
        }

    def _register_and_auth(self, name, email, mobile, role, password):
        cache.clear()
        client = APIClient()
        resp = client.post(
            self.register_url,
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

    def _create_product(self, client=None, **overrides):
        client = client or self.farmer1_client
        payload = dict(self.valid_payload, **overrides)
        return client.post(self.list_create_url, payload, format='multipart')

    def test_categories_seeded_and_units_listed(self):
        resp = self.farmer1_client.get(self.categories_url)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        names = [c['name'] for c in resp.data['categories']]
        self.assertEqual(len(names), 9)
        self.assertIn('Fruits', names)
        self.assertIn('Vegetables', names)
        self.assertIn('Rice', names)
        self.assertIn('Other Agricultural Products', names)
        unit_values = [u['value'] for u in resp.data['units']]
        self.assertEqual(unit_values, ['KG', 'GRAM', 'LITRE', 'PIECE', 'DOZEN', 'QUINTAL'])

    def test_farmer_create_list_detail_with_optional_blank_harvest_date(self):
        payload = dict(self.valid_payload)
        payload.pop('harvest_date')
        create_resp = self.farmer1_client.post(self.list_create_url, payload, format='json')
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        prod = create_resp.data['product']
        self.assertEqual(prod['farmer_id'], self.farmer1.id)
        self.assertEqual(prod['name'], 'Fresh Organic Tomatoes')
        self.assertEqual(prod['category_name'], 'Vegetables')
        self.assertEqual(prod['unit_label'], 'kg')
        self.assertIsNone(prod['harvest_date'])
        self.assertTrue(prod['is_organic'])
        self.assertTrue(prod['is_active'])
        self.assertTrue(prod['in_stock'])

        # List returns only farmer1's own products
        self._create_product(client=self.farmer2_client, name='Farmer2 Mangoes', category=self.fruits.id)
        list_resp = self.farmer1_client.get(self.list_create_url)
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data['count'], 1)
        self.assertEqual(list_resp.data['products'][0]['id'], prod['id'])

        # Detail
        detail_resp = self.farmer1_client.get(f'{self.list_create_url}{prod["id"]}/')
        self.assertEqual(detail_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_resp.data['product']['name'], 'Fresh Organic Tomatoes')

    def test_product_image_upload_replace_remove_and_delete_cleanup(self):
        png = SimpleUploadedFile('../../bad name.png', _make_image_bytes('PNG'), content_type='image/png')
        create_resp = self._create_product(image=png)
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        prod_id = create_resp.data['product']['id']
        url1 = create_resp.data['product']['image_url']
        self.assertTrue(url1.startswith('/media/product_images/'))
        self.assertNotIn('bad', url1)

        product = Product.objects.get(pk=prod_id)
        path1 = product.image.path
        self.assertTrue(os.path.exists(path1))

        # Replace with WebP — old PNG deleted
        webp = SimpleUploadedFile('fresh.webp', _make_image_bytes('WEBP', color=(34, 197, 94)), content_type='image/webp')
        upd_resp = self.farmer1_client.patch(
            f'{self.list_create_url}{prod_id}/',
            {'name': 'Updated Tomatoes', 'image': webp},
            format='multipart',
        )
        self.assertEqual(upd_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(upd_resp.data['product']['name'], 'Updated Tomatoes')
        url2 = upd_resp.data['product']['image_url']
        self.assertTrue(url2.endswith('.webp'))
        self.assertFalse(os.path.exists(path1))

        product.refresh_from_db()
        path2 = product.image.path
        self.assertTrue(os.path.exists(path2))

        # Delete product cleans up image file on disk
        del_resp = self.farmer1_client.delete(f'{self.list_create_url}{prod_id}/')
        self.assertEqual(del_resp.status_code, status.HTTP_200_OK)
        self.assertFalse(Product.objects.filter(pk=prod_id).exists())
        self.assertFalse(os.path.exists(path2))

    def test_remove_image_flag_clears_existing_image(self):
        jpg = SimpleUploadedFile('pic.jpg', _make_image_bytes('JPEG'), content_type='image/jpeg')
        prod_id = self._create_product(image=jpg).data['product']['id']
        old_path = Product.objects.get(pk=prod_id).image.path

        resp = self.farmer1_client.patch(
            f'{self.list_create_url}{prod_id}/',
            {'remove_image': 'true'},
            format='multipart',
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIsNone(resp.data['product']['image_url'])
        self.assertFalse(os.path.exists(old_path))

    def test_invalid_and_oversized_product_images_rejected(self):
        fake = SimpleUploadedFile('fake.jpg', b'not an image', content_type='image/jpeg')
        self.assertEqual(self._create_product(image=fake).status_code, status.HTTP_400_BAD_REQUEST)

        svg = SimpleUploadedFile('icon.svg', b'<svg></svg>', content_type='image/svg+xml')
        self.assertEqual(self._create_product(image=svg).status_code, status.HTTP_400_BAD_REQUEST)

        huge = SimpleUploadedFile('huge.png', b'0' * (5 * 1024 * 1024 + 10), content_type='image/png')
        self.assertEqual(self._create_product(image=huge).status_code, status.HTTP_400_BAD_REQUEST)

    def test_stock_update_and_status_toggle_and_summary(self):
        p1 = self._create_product(available_quantity='3.00', is_organic=True, is_active=True).data['product']
        p2 = self._create_product(name='Farm Onions', available_quantity='0.00', is_organic=False, is_active=False).data['product']

        # Summary KPIs
        summary = self.farmer1_client.get(self.summary_url)
        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        self.assertEqual(summary.data['stats']['total_products'], 2)
        self.assertEqual(summary.data['stats']['active_products'], 1)
        self.assertEqual(summary.data['stats']['inactive_products'], 1)
        self.assertEqual(summary.data['stats']['low_stock_products'], 1)
        self.assertEqual(summary.data['stats']['out_of_stock_products'], 1)
        self.assertEqual(summary.data['stats']['organic_products'], 1)

        # Stock update positive -> zero -> negative rejected
        s_ok = self.farmer1_client.patch(
            f'{self.list_create_url}{p1["id"]}/stock/',
            {'available_quantity': '0.00'},
            format='json',
        )
        self.assertEqual(s_ok.status_code, status.HTTP_200_OK)
        self.assertFalse(s_ok.data['product']['in_stock'])

        s_bad = self.farmer1_client.patch(
            f'{self.list_create_url}{p1["id"]}/stock/',
            {'available_quantity': '-5'},
            format='json',
        )
        self.assertEqual(s_bad.status_code, status.HTTP_400_BAD_REQUEST)

        # Activate / deactivate toggle
        act = self.farmer1_client.patch(
            f'{self.list_create_url}{p2["id"]}/status/',
            {'is_active': True},
            format='json',
        )
        self.assertEqual(act.status_code, status.HTTP_200_OK)
        self.assertTrue(act.data['product']['is_active'])

        deact = self.farmer1_client.patch(
            f'{self.list_create_url}{p1["id"]}/status/',
            {'is_active': False},
            format='json',
        )
        self.assertEqual(deact.status_code, status.HTTP_200_OK)
        self.assertFalse(deact.data['product']['is_active'])

    def test_validation_required_negative_price_qty_unit_and_category(self):
        # Empty payload
        empty = self.farmer1_client.post(self.list_create_url, {}, format='json')
        self.assertEqual(empty.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ('name', 'category', 'description', 'price_per_unit', 'available_quantity', 'unit'):
            self.assertIn(field, empty.data)

        # Invalid price & quantity
        self.assertEqual(self._create_product(price_per_unit='0').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(price_per_unit='-15.00').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(available_quantity='-1').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(unit='TON').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(category=99999).status_code, status.HTTP_400_BAD_REQUEST)

        # DB CheckConstraint enforcement
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Product.objects.create(
                    farmer=self.farmer1,
                    category=self.vegetables,
                    name='Bad DB Product',
                    description='Should fail DB check constraint.',
                    price_per_unit=Decimal('-5.00'),
                    available_quantity=Decimal('1.00'),
                    unit='KG',
                )

    def test_security_unauthenticated_consumer_cross_farmer_and_spoofing(self):
        p1 = self._create_product(client=self.farmer1_client).data['product']
        detail_url = f'{self.list_create_url}{p1["id"]}/'

        # Unauthenticated rejected (401)
        anon = APIClient()
        for url in (self.categories_url, self.summary_url, self.list_create_url, detail_url):
            self.assertEqual(anon.get(url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.post(self.list_create_url, self.valid_payload, format='json').status_code, status.HTTP_401_UNAUTHORIZED)

        # Consumer can read categories, but is blocked (403) from ALL farmer endpoints
        self.assertEqual(self.consumer_client.get(self.categories_url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.consumer_client.get(self.summary_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.consumer_client.get(self.list_create_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.consumer_client.post(self.list_create_url, self.valid_payload, format='json').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.consumer_client.get(detail_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.consumer_client.patch(detail_url, {'name': 'Hack'}, format='json').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.consumer_client.delete(detail_url).status_code, status.HTTP_403_FORBIDDEN)

        # Cross-farmer isolation (Farmer 2 gets 404 on Farmer 1's product)
        self.assertEqual(self.farmer2_client.get(detail_url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer2_client.patch(detail_url, {'name': 'Stolen'}, format='json').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer2_client.delete(detail_url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer2_client.patch(f'{detail_url}stock/', {'available_quantity': '999'}, format='json').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer2_client.patch(f'{detail_url}status/', {'is_active': False}, format='json').status_code, status.HTTP_404_NOT_FOUND)

        # Spoofing farmer / farmer_id rejected (400)
        spoof = dict(self.valid_payload, farmer=self.farmer2.id)
        self.assertEqual(self.farmer1_client.post(self.list_create_url, spoof, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        spoof_patch = self.farmer1_client.patch(detail_url, {'farmer_id': self.farmer2.id}, format='json')
        self.assertEqual(spoof_patch.status_code, status.HTTP_400_BAD_REQUEST)

    def test_edge_case_validations_types_special_chars_and_nonexistent_ids(self):
        # Alphabetic values in numeric fields
        self.assertEqual(self._create_product(price_per_unit='abc').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(available_quantity='xyz').status_code, status.HTTP_400_BAD_REQUEST)

        # Extremely large values exceeding DecimalField(max_digits=10, decimal_places=2)
        self.assertEqual(self._create_product(price_per_unit='9999999999.00').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(available_quantity='100000000.00').status_code, status.HTTP_400_BAD_REQUEST)

        # More than 2 decimal places
        self.assertEqual(self._create_product(price_per_unit='45.123').status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid harvest date
        self.assertEqual(self._create_product(harvest_date='2026-99-99').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(harvest_date='not-a-date').status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid data types & unexpected fields
        self.assertEqual(
            self.farmer1_client.post(
                self.list_create_url,
                dict(self.valid_payload, category='abc'),
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.farmer1_client.post(
                self.list_create_url,
                dict(self.valid_payload, is_active='maybe'),
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.farmer1_client.post(
                self.list_create_url,
                dict(self.valid_payload, unexpected_field='hack'),
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Short name / short description
        self.assertEqual(self._create_product(name='A').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_product(description='Too').status_code, status.HTTP_400_BAD_REQUEST)

        # Special characters & Unicode stored faithfully without server error
        special_name = "Banganapalli Mango (₹120/kg) — Organic & Fresh! <test>"
        special_desc = "Naturally ripened 100% farm-direct mangoes; notes: 'sweet', \"juicy\", తెలుగు."
        sp_resp = self._create_product(name=special_name, description=special_desc, category=self.fruits.id)
        self.assertEqual(sp_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(sp_resp.data['product']['name'], special_name)
        self.assertEqual(sp_resp.data['product']['description'], special_desc)

        # Nonexistent product ID returns 404 across every detail/sub-action endpoint
        missing_url = f'{self.list_create_url}999999/'
        self.assertEqual(self.farmer1_client.get(missing_url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer1_client.patch(missing_url, {'name': 'Ghost'}, format='json').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer1_client.delete(missing_url).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer1_client.patch(f'{missing_url}stock/', {'available_quantity': '5'}, format='json').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.farmer1_client.patch(f'{missing_url}status/', {'is_active': False}, format='json').status_code, status.HTTP_404_NOT_FOUND)

        # Invalid stock & status endpoint payloads
        prod_id = sp_resp.data['product']['id']
        prod_url = f'{self.list_create_url}{prod_id}/'
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}stock/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}stock/', {'available_quantity': 'abc'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}stock/', {'available_quantity': '999999999'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}stock/', {'available_quantity': '10', 'is_active': False}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}status/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}status/', {'is_active': 'maybe'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.farmer1_client.patch(f'{prod_url}status/', {'is_active': False, 'farmer_id': self.farmer2.id}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

    def test_expired_jwt_rejected_and_recovered_via_refresh_cookie(self):
        from datetime import timedelta
        from rest_framework_simplejwt.tokens import AccessToken

        expired = AccessToken.for_user(self.farmer1)
        expired.set_exp(lifetime=timedelta(seconds=-10))

        client = APIClient()
        login = client.post(
            '/api/auth/login/',
            {'email': 'f1.prod@example.com', 'password': 'StrongFarm1@2026'},
            format='json',
        )
        self.assertEqual(login.status_code, status.HTTP_200_OK)

        # Using expired access token fails with 401
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {str(expired)}')
        self.assertEqual(client.get(self.list_create_url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Refresh endpoint succeeds via HttpOnly cookie even while stale Bearer header is present
        csrf_token = client.cookies.get('csrftoken').value if 'csrftoken' in client.cookies else ''
        refresh_resp = client.post(
            '/api/auth/token/refresh/',
            {},
            format='json',
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(refresh_resp.status_code, status.HTTP_200_OK)
        self.assertIn('access', refresh_resp.data)

        # New access token works on farmer product endpoint
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {refresh_resp.data["access"]}')
        self.assertEqual(client.get(self.list_create_url).status_code, status.HTTP_200_OK)

    def test_stock_update_and_status_persist_and_keep_inactive_manageable(self):
        prod_id = self._create_product(available_quantity='20.00', is_active=True).data['product']['id']
        url = f'{self.list_create_url}{prod_id}/'

        # Deactivate product
        deact = self.farmer1_client.patch(f'{url}status/', {'is_active': False}, format='json')
        self.assertEqual(deact.status_code, status.HTTP_200_OK)
        self.assertFalse(deact.data['product']['is_active'])

        # Farmer can still list, view, edit, and update stock on inactive product
        listed = self.farmer1_client.get(self.list_create_url)
        self.assertTrue(any(p['id'] == prod_id and not p['is_active'] for p in listed.data['products']))
        self.assertEqual(self.farmer1_client.get(url).status_code, status.HTTP_200_OK)
        upd = self.farmer1_client.patch(url, {'price_per_unit': '52.00'}, format='json')
        self.assertEqual(upd.status_code, status.HTTP_200_OK)
        self.assertEqual(upd.data['product']['price_per_unit'], '52.00')
        stk = self.farmer1_client.patch(f'{url}stock/', {'available_quantity': '35.00'}, format='json')
        self.assertEqual(stk.status_code, status.HTTP_200_OK)
        self.assertEqual(stk.data['product']['available_quantity'], '35.00')

        # Reactivate
        act = self.farmer1_client.patch(f'{url}status/', {'is_active': True}, format='json')
        self.assertEqual(act.status_code, status.HTTP_200_OK)
        self.assertTrue(act.data['product']['is_active'])

    def test_consumer_blocked_on_stock_and_status_endpoints(self):
        prod_id = self._create_product().data['product']['id']
        url = f'{self.list_create_url}{prod_id}/'
        self.assertEqual(
            self.consumer_client.patch(f'{url}stock/', {'available_quantity': '1'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.consumer_client.patch(f'{url}status/', {'is_active': False}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
