from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import FarmerProfile
from products.models import Category, Product

from .models import Negotiation, NegotiationHistory, NegotiationNotification

User = get_user_model()


class PriceNegotiationAPITests(TestCase):
    def setUp(self):
        cache.clear()
        self.base = '/api/negotiations/'

        self.f1_client = self._reg('Farmer One', 'neg.f1@example.com', '9876541001', 'FARMER', 'StrongFarm1@2026')
        self.f2_client = self._reg('Farmer Two', 'neg.f2@example.com', '9876541002', 'FARMER', 'StrongFarm2@2026')
        self.c1_client = self._reg('Consumer One', 'neg.c1@example.com', '9876541003', 'CONSUMER', 'StrongBuy1@2026')
        self.c2_client = self._reg('Consumer Two', 'neg.c2@example.com', '9876541004', 'CONSUMER', 'StrongBuy2@2026')

        self.f1 = User.objects.get(email='neg.f1@example.com')
        self.f2 = User.objects.get(email='neg.f2@example.com')
        self.c1 = User.objects.get(email='neg.c1@example.com')
        self.c2 = User.objects.get(email='neg.c2@example.com')

        FarmerProfile.objects.update_or_create(
            user=self.f1,
            defaults={
                'farm_name': 'Green Orchard',
                'village': 'SecretVillage',
                'district': 'Chittoor',
                'state': 'Andhra Pradesh',
                'pin_code': '517001',
            },
        )

        self.fruits = Category.objects.get(slug='fruits')
        self.mango = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='Banganapalli Mango',
            description='Sweet farm-direct mangoes.',
            price_per_unit=Decimal('120.00'),
            available_quantity=Decimal('50.00'),
            unit='KG',
            is_organic=True,
            is_active=True,
        )
        self.oos = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='Zero Stock Apple',
            description='Currently sold out.',
            price_per_unit=Decimal('150.00'),
            available_quantity=Decimal('0.00'),
            unit='KG',
            is_active=True,
        )
        self.inactive = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='Inactive Guava',
            description='Hidden listing.',
            price_per_unit=Decimal('60.00'),
            available_quantity=Decimal('10.00'),
            unit='KG',
            is_active=False,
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

    def _create_neg(self, client=None, product=None, price='100.00', qty='10.00', message='Initial offer'):
        client = client or self.c1_client
        product = product or self.mango
        return client.post(
            self.base,
            {
                'product_id': product.id,
                'offered_price': price,
                'requested_quantity': qty,
                'message': message,
            },
            format='json',
        )

    def test_full_counteroffer_to_agreed_workflow_and_stock_unchanged(self):
        # 1. Consumer offers ₹100 for 10 kg
        r1 = self._create_neg(price='100.00', qty='10.00', message='Can we do ₹100/kg?')
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        nid = r1.data['negotiation']['id']
        self.assertEqual(r1.data['negotiation']['status'], 'PENDING')
        self.assertEqual(r1.data['negotiation']['original_price'], '120.00')
        self.assertEqual(r1.data['negotiation']['estimated_total'], '1000.00')

        # Farmer received NEW_OFFER notification
        f_notifs = self.f1_client.get(f'{self.base}notifications/')
        self.assertEqual(f_notifs.data['unread_count'], 1)
        self.assertEqual(f_notifs.data['notifications'][0]['event_type'], 'NEW_OFFER')

        # 2. Farmer sends counteroffer ₹110
        r2 = self.f1_client.post(
            f'{self.base}{nid}/counteroffer/',
            {'offered_price': '110.00', 'message': 'Best price is ₹110/kg.'},
            format='json',
        )
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.assertEqual(r2.data['negotiation']['status'], 'COUNTEROFFER')
        self.assertEqual(r2.data['negotiation']['current_offered_price'], '110.00')

        # Consumer cannot accept before counter? Already counteroffered — now consumer accepts ₹110
        r3 = self.c1_client.post(f'{self.base}{nid}/accept/', {'message': 'Deal!'}, format='json')
        self.assertEqual(r3.status_code, status.HTTP_200_OK)
        neg_data = r3.data['negotiation']
        self.assertEqual(neg_data['status'], 'AGREED')
        self.assertEqual(neg_data['agreed_price'], '110.00')
        self.assertEqual(neg_data['estimated_total'], '1100.00')

        # History contains all 3 chronological steps
        hist = self.c1_client.get(f'{self.base}{nid}/history/')
        self.assertEqual([h['action'] for h in hist.data['history']], ['CREATED', 'COUNTEROFFERED', 'ACCEPTED'])

        # Stock was NOT reduced!
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('50.00'))

        # Further modifications on Agreed negotiation are blocked (400)
        self.assertEqual(self.f1_client.post(f'{self.base}{nid}/reject/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.c1_client.post(f'{self.base}{nid}/withdraw/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.c1_client.post(f'{self.base}{nid}/revise/', {'offered_price': '105'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

    def test_revise_accept_reject_and_withdraw_transitions(self):
        # Consumer offer -> Farmer counter -> Consumer revise -> Farmer accept
        nid = self._create_neg(price='95.00').data['negotiation']['id']
        self.assertEqual(self.f1_client.post(f'{self.base}{nid}/counteroffer/', {'offered_price': '115.00'}, format='json').status_code, status.HTTP_200_OK)
        rev = self.c1_client.post(f'{self.base}{nid}/revise/', {'offered_price': '105.00', 'message': 'Meet near ₹105'}, format='json')
        self.assertEqual(rev.status_code, status.HTTP_200_OK)
        self.assertEqual(rev.data['negotiation']['status'], 'REVISED')
        acc = self.f1_client.post(f'{self.base}{nid}/accept/', {}, format='json')
        self.assertEqual(acc.status_code, status.HTTP_200_OK)
        self.assertEqual(acc.data['negotiation']['agreed_price'], '105.00')

        # Farmer reject on PENDING
        nid2 = self._create_neg(price='50.00').data['negotiation']['id']
        rej = self.f1_client.post(f'{self.base}{nid2}/reject/', {'message': 'Too low'}, format='json')
        self.assertEqual(rej.status_code, status.HTTP_200_OK)
        self.assertEqual(rej.data['negotiation']['status'], 'REJECTED')

        # Consumer withdraw on PENDING
        nid3 = self._create_neg(price='90.00').data['negotiation']['id']
        wd = self.c1_client.post(f'{self.base}{nid3}/withdraw/', {'message': 'Changed plans'}, format='json')
        self.assertEqual(wd.status_code, status.HTTP_200_OK)
        self.assertEqual(wd.data['negotiation']['status'], 'WITHDRAWN')

        # Consumer reject counteroffer
        nid4 = self._create_neg(price='92.00').data['negotiation']['id']
        self.f1_client.post(f'{self.base}{nid4}/counteroffer/', {'offered_price': '118.00'}, format='json')
        crej = self.c1_client.post(f'{self.base}{nid4}/reject/', {'message': 'Over budget'}, format='json')
        self.assertEqual(crej.status_code, status.HTTP_200_OK)
        self.assertEqual(crej.data['negotiation']['status'], 'REJECTED')

    def test_validation_duplicate_stock_inactive_and_expired(self):
        # Invalid prices & quantities
        self.assertEqual(self._create_neg(price='0').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_neg(price='-10').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_neg(qty='0').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_neg(qty='-2').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_neg(qty='999').status_code, status.HTTP_400_BAD_REQUEST)

        # Out of stock & inactive blocked
        self.assertEqual(self._create_neg(product=self.oos).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._create_neg(product=self.inactive).status_code, status.HTTP_404_NOT_FOUND)

        # Duplicate active negotiation blocked with 409
        r1 = self._create_neg()
        self.assertEqual(r1.status_code, status.HTTP_201_CREATED)
        nid = r1.data['negotiation']['id']
        r_dup = self._create_neg()
        self.assertEqual(r_dup.status_code, status.HTTP_409_CONFLICT)

        # Consumer cannot accept their own pending offer before counteroffer
        self.assertEqual(self.c1_client.post(f'{self.base}{nid}/accept/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

        # Expired negotiation automatically becomes EXPIRED and cannot be accepted
        Negotiation.objects.filter(pk=nid).update(expires_at=timezone.now() - timedelta(minutes=5))
        exp_resp = self.f1_client.post(f'{self.base}{nid}/accept/', {}, format='json')
        self.assertEqual(exp_resp.status_code, status.HTTP_400_BAD_REQUEST)
        neg = Negotiation.objects.get(pk=nid)
        self.assertEqual(neg.status, 'EXPIRED')
        self.assertTrue(NegotiationHistory.objects.filter(negotiation=neg, action='EXPIRED').exists())
        self.assertTrue(NegotiationNotification.objects.filter(negotiation=neg, event_type='EXPIRED', recipient=self.c1).exists())
        self.assertTrue(NegotiationNotification.objects.filter(negotiation=neg, event_type='EXPIRED', recipient=self.f1).exists())

    def test_accept_revalidates_stock_and_preserves_history_after_product_delete(self):
        nid = self._create_neg(qty='30.00').data['negotiation']['id']
        # Reduce stock below requested qty -> accept blocked (400)
        self.mango.available_quantity = Decimal('10.00')
        self.mango.save(update_fields=['available_quantity'])
        self.assertEqual(self.f1_client.post(f'{self.base}{nid}/accept/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

        # Restore stock & accept
        self.mango.available_quantity = Decimal('40.00')
        self.mango.save(update_fields=['available_quantity'])
        ok = self.f1_client.post(f'{self.base}{nid}/accept/', {}, format='json')
        self.assertEqual(ok.status_code, status.HTTP_200_OK)

        # Delete product -> negotiation & history preserved via SET_NULL snapshots!
        self.mango.delete()
        detail = self.c1_client.get(f'{self.base}{nid}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertIsNone(detail.data['negotiation']['product_id'])
        self.assertEqual(detail.data['negotiation']['product_name_snapshot'], 'Banganapalli Mango')
        self.assertEqual(detail.data['negotiation']['agreed_price'], '100.00')
        self.assertEqual(len(detail.data['negotiation']['history']), 2)

    def test_security_privacy_cross_account_and_notifications(self):
        nid = self._create_neg().data['negotiation']['id']

        # Unauthenticated -> 401
        anon = APIClient()
        self.assertEqual(anon.get(f'{self.base}{nid}/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.post(self.base, {}, format='json').status_code, status.HTTP_401_UNAUTHORIZED)

        # Farmer cannot create negotiation -> 403
        self.assertEqual(self._create_neg(client=self.f1_client).status_code, status.HTTP_403_FORBIDDEN)

        # Non-participants (Farmer 2 & Consumer 2) get 404 everywhere
        for other in (self.f2_client, self.c2_client):
            self.assertEqual(other.get(f'{self.base}{nid}/').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(other.get(f'{self.base}{nid}/history/').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(other.post(f'{self.base}{nid}/accept/', {}, format='json').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(other.post(f'{self.base}{nid}/reject/', {}, format='json').status_code, status.HTTP_404_NOT_FOUND)

        # Zero private info leaked to either side
        c_view = self.c1_client.get(f'{self.base}{nid}/').data['negotiation']
        f_view = self.f1_client.get(f'{self.base}{nid}/').data['negotiation']
        for payload in (c_view, f_view):
            text = str(payload)
            for secret in ('neg.f1@example.com', 'neg.c1@example.com', '9876541001', '9876541003', 'SecretVillage', '517001'):
                self.assertNotIn(secret, text)

        # Notification ownership & mark read / read-all
        f_notifs = self.f1_client.get(f'{self.base}notifications/')
        notif_id = f_notifs.data['notifications'][0]['id']
        self.assertEqual(self.f2_client.post(f'{self.base}notifications/{notif_id}/read/').status_code, status.HTTP_404_NOT_FOUND)
        mark = self.f1_client.post(f'{self.base}notifications/{notif_id}/read/')
        self.assertEqual(mark.status_code, status.HTTP_200_OK)
        self.assertEqual(mark.data['unread_count'], 0)
        mark_all = self.f1_client.post(f'{self.base}notifications/read-all/')
        self.assertEqual(mark_all.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_all.data['unread_count'], 0)

    def test_is_negotiable_default_create_update_persistence_and_permissions(self):
        # Default is True on existing model instance
        self.assertTrue(self.mango.is_negotiable)

        # Create negotiable & fixed-price products via Farmer API
        base_prod = {
            'category': self.fruits.id,
            'description': 'Fresh seasonal fruit listing.',
            'price_per_unit': '80.00',
            'available_quantity': '20.00',
            'unit': 'KG',
            'is_active': True,
        }
        r_default = self.f1_client.post('/api/products/farmer/', dict(base_prod, name='Default Neg Fruit'), format='json')
        self.assertEqual(r_default.status_code, status.HTTP_201_CREATED)
        self.assertTrue(r_default.data['product']['is_negotiable'])

        r_fixed = self.f1_client.post('/api/products/farmer/', dict(base_prod, name='Fixed Price Fruit', is_negotiable=False), format='json')
        self.assertEqual(r_fixed.status_code, status.HTTP_201_CREATED)
        self.assertFalse(r_fixed.data['product']['is_negotiable'])
        fixed_id = r_fixed.data['product']['id']

        # Invalid boolean input rejected (400)
        self.assertEqual(
            self.f1_client.patch(f'/api/products/farmer/{fixed_id}/', {'is_negotiable': 'maybe'}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Consumer cannot modify setting (403); Farmer 2 cannot modify Farmer 1's setting (404)
        self.assertEqual(
            self.c1_client.patch(f'/api/products/farmer/{fixed_id}/', {'is_negotiable': True}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.f2_client.patch(f'/api/products/farmer/{fixed_id}/', {'is_negotiable': True}, format='json').status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Update False -> True -> False and verify persistence + consumer marketplace response
        self.assertEqual(
            self.f1_client.patch(f'/api/products/farmer/{fixed_id}/', {'is_negotiable': True}, format='json').status_code,
            status.HTTP_200_OK,
        )
        self.assertTrue(self.c1_client.get(f'/api/products/marketplace/{fixed_id}/').data['product']['is_negotiable'])

        self.assertEqual(
            self.f1_client.patch(f'/api/products/farmer/{fixed_id}/', {'is_negotiable': False}, format='json').status_code,
            status.HTTP_200_OK,
        )
        self.assertFalse(Product.objects.get(pk=fixed_id).is_negotiable)
        self.assertFalse(self.c1_client.get(f'/api/products/marketplace/{fixed_id}/').data['product']['is_negotiable'])

    def test_fixed_price_blocks_new_offers_preserves_existing_and_reenables(self):
        # Fixed price product blocks direct API offer with exact required message
        fixed = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='No Haggle Apple',
            description='Fixed price premium apples.',
            price_per_unit=Decimal('180.00'),
            available_quantity=Decimal('15.00'),
            unit='KG',
            is_active=True,
            is_negotiable=False,
        )
        blocked = self.c1_client.post(
            self.base,
            {'product_id': fixed.id, 'offered_price': '150.00', 'requested_quantity': '2.00'},
            format='json',
        )
        self.assertEqual(blocked.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(blocked.data['detail'], 'Price negotiation is not available for this product.')

        # Create offer on negotiable mango, then disable negotiation
        neg_resp = self._create_neg(client=self.c1_client, product=self.mango, price='100.00', qty='5.00')
        self.assertEqual(neg_resp.status_code, status.HTTP_201_CREATED)
        nid = neg_resp.data['negotiation']['id']

        self.assertEqual(
            self.f1_client.patch(f'/api/products/farmer/{self.mango.id}/', {'is_negotiable': False}, format='json').status_code,
            status.HTTP_200_OK,
        )

        # New offer by Consumer 2 is BLOCKED while disabled
        c2_blocked = self._create_neg(client=self.c2_client, product=self.mango, price='105.00', qty='5.00')
        self.assertEqual(c2_blocked.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(c2_blocked.data['detail'], 'Price negotiation is not available for this product.')

        # Existing pending offer & history remain intact, status unchanged, exposes product_is_negotiable=False
        detail = self.f1_client.get(f'{self.base}{nid}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(detail.data['negotiation']['status'], 'PENDING')
        self.assertFalse(detail.data['negotiation']['product_is_negotiable'])
        self.assertEqual(len(detail.data['negotiation']['history']), 1)

        # Existing pending offer can still be cleanly accepted -> AGREED stays visible!
        acc = self.f1_client.post(f'{self.base}{nid}/accept/', {'message': 'Honor prior offer.'}, format='json')
        self.assertEqual(acc.status_code, status.HTTP_200_OK)
        self.assertEqual(acc.data['negotiation']['status'], 'AGREED')
        self.assertEqual(self.c1_client.get(f'{self.base}{nid}/').data['negotiation']['status'], 'AGREED')

        # Re-enabling negotiation allows new offers again
        self.assertEqual(
            self.f1_client.patch(f'/api/products/farmer/{self.mango.id}/', {'is_negotiable': True}, format='json').status_code,
            status.HTTP_200_OK,
        )
        c2_ok = self._create_neg(client=self.c2_client, product=self.mango, price='108.00', qty='5.00')
        self.assertEqual(c2_ok.status_code, status.HTTP_201_CREATED)
        self.assertTrue(c2_ok.data['negotiation']['product_is_negotiable'])
