from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from negotiations.models import Negotiation
from products.models import Category, Product

from .models import Order, OrderNotification, OrderStatusHistory

User = get_user_model()

VALID_DELIVERY = {
    'delivery_recipient_name': 'Ananya Rao',
    'delivery_phone': '9876543210',
    'delivery_address': 'Flat 302, Green Park Residency',
    'delivery_city': 'Hyderabad',
    'delivery_district': 'Hyderabad',
    'delivery_state': 'Telangana',
    'delivery_pin_code': '500001',
    'consumer_notes': 'Call on arrival.',
}


class OrderManagementAPITests(TestCase):
    def setUp(self):
        cache.clear()
        self.base = '/api/orders/'

        self.f1_c = self._reg('Farmer One', 'ord.f1@example.com', '9876519001', 'FARMER', 'StrongFarm1@2027')
        self.f2_c = self._reg('Farmer Two', 'ord.f2@example.com', '9876519002', 'FARMER', 'StrongFarm2@2027')
        self.c1_c = self._reg('Consumer One', 'ord.c1@example.com', '9876519003', 'CONSUMER', 'StrongBuy1@2027')
        self.c2_c = self._reg('Consumer Two', 'ord.c2@example.com', '9876519004', 'CONSUMER', 'StrongBuy2@2027')

        self.f1 = User.objects.get(email='ord.f1@example.com')
        self.f2 = User.objects.get(email='ord.f2@example.com')
        self.c1 = User.objects.get(email='ord.c1@example.com')
        self.c2 = User.objects.get(email='ord.c2@example.com')

        self.fruits = Category.objects.get(slug='fruits')
        self.spices = Category.objects.get(slug='spices')

        self.mango = Product.objects.create(
            farmer=self.f1,
            category=self.fruits,
            name='Banganapalli Mango',
            description='Fresh orchard mangoes.',
            price_per_unit=Decimal('120.50'),
            available_quantity=Decimal('50.00'),
            unit='KG',
            is_organic=True,
            is_active=True,
            is_negotiable=True,
        )
        self.saffron = Product.objects.create(
            farmer=self.f1,
            category=self.spices,
            name='Fixed Saffron',
            description='Premium fixed price saffron.',
            price_per_unit=Decimal('300.00'),
            available_quantity=Decimal('10.00'),
            unit='GRAM',
            is_active=True,
            is_negotiable=False,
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

    def _place_listed(self, client=None, product=None, qty='4.00', **extra):
        client = client or self.c1_c
        product = product or self.mango
        payload = dict(VALID_DELIVERY, product_id=product.id, quantity=qty, **extra)
        return client.post(self.base, payload, format='json')

    def test_listed_and_fixed_price_order_creation_and_decimal_precision(self):
        r = self._place_listed(qty='3.50')
        self.assertEqual(r.status_code, status.HTTP_201_CREATED)
        ord_data = r.data['order']
        self.assertTrue(ord_data['order_number'].startswith('FM-'))
        self.assertEqual(ord_data['order_source'], 'LISTED_PRICE')
        self.assertEqual(ord_data['payment_status'], 'UNPAID')
        self.assertEqual(ord_data['unit_price'], '120.50')
        # 3.50 * 120.50 = 421.75 exact Decimal
        self.assertEqual(ord_data['total_amount'], '421.75')
        self.assertEqual(ord_data['status'], 'PENDING')

        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('46.50'))

        # Fixed price product can be ordered
        rf = self._place_listed(product=self.saffron, qty='2.00')
        self.assertEqual(rf.status_code, status.HTTP_201_CREATED)
        self.assertEqual(rf.data['order']['total_amount'], '600.00')

        # Farmer received 2 NEW_ORDER notifications
        fn = self.f1_c.get(f'{self.base}notifications/')
        self.assertEqual(fn.data['unread_count'], 2)

    def test_negotiated_price_order_duplicate_and_invalid_negotiation(self):
        # Create negotiation -> counteroffer -> accept (₹105 × 10 kg)
        nr = self.c1_c.post('/api/negotiations/', {'product_id': self.mango.id, 'offered_price': '100', 'requested_quantity': '10'}, format='json')
        nid = nr.data['negotiation']['id']

        # Cannot order while still PENDING
        self.assertEqual(
            self.c1_c.post(self.base, dict(VALID_DELIVERY, negotiation_id=nid), format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Farmer accepts -> AGREED
        self.assertEqual(self.f1_c.post(f'/api/negotiations/{nid}/accept/', {}, format='json').status_code, status.HTTP_200_OK)

        # Another consumer cannot use C1's agreed negotiation (404)
        self.assertEqual(
            self.c2_c.post(self.base, dict(VALID_DELIVERY, negotiation_id=nid), format='json').status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # C1 places negotiated order
        ro = self.c1_c.post(self.base, dict(VALID_DELIVERY, negotiation_id=nid), format='json')
        self.assertEqual(ro.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ro.data['order']['order_source'], 'NEGOTIATED_PRICE')
        self.assertEqual(ro.data['order']['unit_price'], '100.00')
        self.assertEqual(ro.data['order']['total_amount'], '1000.00')
        self.assertEqual(ro.data['order']['negotiation_id'], nid)

        # Stock deducted from 50 -> 40
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('40.00'))

        # Duplicate order from same negotiation blocked (409)
        rdup = self.c1_c.post(self.base, dict(VALID_DELIVERY, negotiation_id=nid), format='json')
        self.assertEqual(rdup.status_code, status.HTTP_409_CONFLICT)

        # Stock NOT deducted a second time
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('40.00'))

        # Negotiation detail reports linked_order_id & linked_order_number
        nd = self.c1_c.get(f'/api/negotiations/{nid}/').data['negotiation']
        self.assertEqual(nd['linked_order_id'], ro.data['order']['id'])
        self.assertEqual(nd['linked_order_number'], ro.data['order']['order_number'])

    def test_validation_spoofing_and_stock_guards(self):
        # Spoof unit_price / total_amount rejected (400)
        self.assertEqual(self._place_listed(unit_price='1.00').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._place_listed(total_amount='1.00').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._place_listed(status='DELIVERED').status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid quantities
        self.assertEqual(self._place_listed(qty='0').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._place_listed(qty='-3').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._place_listed(qty='1.123').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self._place_listed(qty='999').status_code, status.HTTP_400_BAD_REQUEST)

        # Unavailable product
        self.mango.is_active = False
        self.mango.save(update_fields=['is_active'])
        self.assertEqual(self._place_listed(qty='1').status_code, status.HTTP_404_NOT_FOUND)

    def test_full_fulfillment_lifecycle_and_invalid_transitions(self):
        oid = self._place_listed(qty='5.00').data['order']['id']
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('45.00'))

        # Skip ahead PENDING -> SHIPPED rejected (400)
        self.assertEqual(self.f1_c.post(f'{self.base}{oid}/status/', {'status': 'SHIPPED'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

        # Farmer accepts — stock stays 45.00 (no double deduct!)
        acc = self.f1_c.post(f'{self.base}{oid}/accept/', {}, format='json')
        self.assertEqual(acc.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(acc.data['order']['accepted_at'])
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('45.00'))

        # Duplicate accept rejected (400)
        self.assertEqual(self.f1_c.post(f'{self.base}{oid}/accept/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        # Consumer cannot cancel ACCEPTED order (400)
        self.assertEqual(self.c1_c.post(f'{self.base}{oid}/cancel/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

        # ACCEPTED -> PACKING -> SHIPPED -> DELIVERED
        self.assertEqual(self.f1_c.post(f'{self.base}{oid}/status/', {'status': 'PACKING'}, format='json').status_code, status.HTTP_200_OK)
        # Backward PACKING -> ACCEPTED rejected
        self.assertEqual(self.f1_c.post(f'{self.base}{oid}/accept/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.f1_c.post(f'{self.base}{oid}/status/', {'status': 'SHIPPED'}, format='json').status_code, status.HTTP_200_OK)
        deliv = self.f1_c.post(f'{self.base}{oid}/status/', {'status': 'DELIVERED'}, format='json')
        self.assertEqual(deliv.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(deliv.data['order']['delivered_at'])

        # Terminal DELIVERED rejects further changes; stock stays 45.00
        self.assertEqual(self.f1_c.post(f'{self.base}{oid}/reject/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.c1_c.post(f'{self.base}{oid}/cancel/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('45.00'))

        # History contains all 5 steps chronologically
        hist = self.c1_c.get(f'{self.base}{oid}/history/').data['history']
        self.assertEqual([h['new_status'] for h in hist], ['PENDING', 'ACCEPTED', 'PACKING', 'SHIPPED', 'DELIVERED'])

        # Consumer received ACCEPTED, PACKING, SHIPPED, DELIVERED (4 notifications)
        cn = self.c1_c.get(f'{self.base}notifications/')
        self.assertEqual(cn.data['count'], 4)

        # Summary KPIs reflect 1 delivered
        stats = self.f1_c.get(f'{self.base}farmer/summary/').data['stats']
        self.assertEqual(stats['total'], 1)
        self.assertEqual(stats['delivered'], 1)

        # Edit/delete product preserves order snapshot!
        self.mango.name = 'Renamed Mango'
        self.mango.price_per_unit = Decimal('999.00')
        self.mango.save()
        self.mango.delete()
        conf = self.c1_c.get(f'{self.base}{oid}/confirmation/').data['confirmation']
        self.assertEqual(conf['product_name_snapshot'], 'Banganapalli Mango')
        self.assertEqual(conf['unit_price'], '120.50')

    def test_reject_and_cancel_restore_stock_once(self):
        # Reject restores stock
        o1 = self._place_listed(qty='10.00').data['order']['id']
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('40.00'))

        rej = self.f1_c.post(f'{self.base}{o1}/reject/', {'reason': 'Quality issue'}, format='json')
        self.assertEqual(rej.status_code, status.HTTP_200_OK)
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('50.00'))

        # Duplicate reject blocked -> stock stays 50.00
        self.assertEqual(self.f1_c.post(f'{self.base}{o1}/reject/', {'reason': 'again'}, format='json').status_code, status.HTTP_400_BAD_REQUEST)
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('50.00'))

        # Cancel restores stock
        o2 = self._place_listed(qty='12.00').data['order']['id']
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('38.00'))
        can = self.c1_c.post(f'{self.base}{o2}/cancel/', {'reason': 'Changed mind'}, format='json')
        self.assertEqual(can.status_code, status.HTTP_200_OK)
        self.mango.refresh_from_db()
        self.assertEqual(self.mango.available_quantity, Decimal('50.00'))
        self.assertEqual(self.c1_c.post(f'{self.base}{o2}/cancel/', {}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

    def test_security_cross_account_roles_and_notifications(self):
        oid = self._place_listed(qty='2.00').data['order']['id']
        anon = APIClient()
        self.assertEqual(anon.get(f'{self.base}{oid}/').status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(anon.post(self.base, VALID_DELIVERY, format='json').status_code, status.HTTP_401_UNAUTHORIZED)

        # Farmer cannot place consumer order; consumer cannot accept/reject/fulfill
        self.assertEqual(self._place_listed(client=self.f1_c, qty='1').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.c1_c.post(f'{self.base}{oid}/accept/', {}, format='json').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.c1_c.post(f'{self.base}{oid}/reject/', {}, format='json').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.c1_c.post(f'{self.base}{oid}/status/', {'status': 'PACKING'}, format='json').status_code, status.HTTP_403_FORBIDDEN)

        # Non-participants (F2, C2) get 404 everywhere
        for other in (self.f2_c, self.c2_c):
            self.assertEqual(other.get(f'{self.base}{oid}/').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(other.get(f'{self.base}{oid}/history/').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(other.get(f'{self.base}{oid}/confirmation/').status_code, status.HTTP_404_NOT_FOUND)

        # Notification ownership & mark read
        nid = self.f1_c.get(f'{self.base}notifications/').data['notifications'][0]['id']
        self.assertEqual(self.f2_c.post(f'{self.base}notifications/{nid}/read/').status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.f1_c.post(f'{self.base}notifications/{nid}/read/').data['unread_count'], 0)
        self.assertEqual(self.f1_c.post(f'{self.base}notifications/read-all/').status_code, status.HTTP_200_OK)
