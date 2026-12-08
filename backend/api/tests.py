from decimal import Decimal
from types import SimpleNamespace

from django.contrib.auth.models import User
from django.test import TestCase

from .models import Order, OrderItem, Product, Shop, UserProfile
from .serializers import OrderSerializer
from .views import OrderListCreate


class OrderSerializerTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='cashier', email='cashier@example.com')
        self.shop = Shop.objects.create(owner=self.user, name='Boutique Test')
        UserProfile.objects.create(user=self.user, shop=self.shop, role='cashier')
        self.product = Product.objects.create(
            shop=self.shop,
            name='Produit test',
            purchase_price=Decimal('100.00'),
            sale_price=Decimal('150.00'),
            stock=10,
        )

    def make_serializer(self, data):
        return OrderSerializer(
            data=data,
            context={'request': SimpleNamespace(user=self.user)},
        )

    def test_create_order_uses_catalogue_price_and_updates_stock(self):
        serializer = self.make_serializer({
            'payment_status': 'paid',
            'items': [
                {'product': self.product.id, 'quantity': 2, 'unit_price': '1.00'}
            ],
        })

        self.assertTrue(serializer.is_valid(), serializer.errors)
        order = serializer.save(shop=self.shop, cashier=self.user)

        self.product.refresh_from_db()
        self.assertEqual(self.product.stock, 8)
        self.assertEqual(order.total, Decimal('300.00'))
        self.assertEqual(OrderItem.objects.count(), 1)
        self.assertEqual(Order.objects.count(), 1)
        self.assertEqual(order.items.get().unit_price, Decimal('150.00'))

    def test_rejects_products_from_another_shop(self):
        other_owner = User.objects.create_user(username='other-owner')
        other_shop = Shop.objects.create(owner=other_owner, name='Autre boutique')
        other_product = Product.objects.create(
            shop=other_shop,
            name='Produit externe',
            purchase_price=Decimal('10.00'),
            sale_price=Decimal('20.00'),
            stock=5,
        )
        serializer = self.make_serializer({
            'payment_status': 'paid',
            'items': [{'product': other_product.id, 'quantity': 1}],
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn('items', serializer.errors)

    def test_rejects_combined_duplicate_lines_over_available_stock(self):
        serializer = self.make_serializer({
            'payment_status': 'paid',
            'items': [
                {'product': self.product.id, 'quantity': 6},
                {'product': self.product.id, 'quantity': 5},
            ],
        })

        self.assertFalse(serializer.is_valid())
        self.assertIn('items', serializer.errors)

    def test_repeated_offline_order_id_does_not_decrement_stock_twice(self):
        order_id = '14a3412d-f6c8-4dfb-b84e-cba8f1f145e3'
        data = {
            'client_order_id': order_id,
            'payment_status': 'paid',
            'items': [{'product': self.product.id, 'quantity': 2}],
        }
        first = self.make_serializer(data)
        self.assertTrue(first.is_valid(), first.errors)
        original_order = first.save(shop=self.shop, cashier=self.user)

        retry = self.make_serializer(data)
        self.assertTrue(retry.is_valid(), retry.errors)
        retried_order = retry.save(shop=self.shop, cashier=self.user)

        self.product.refresh_from_db()
        self.assertEqual(retried_order.id, original_order.id)
        self.assertEqual(self.product.stock, 8)
        self.assertEqual(Order.objects.count(), 1)

    def test_cashier_sees_only_own_orders(self):
        other_cashier = User.objects.create_user(username='other-cashier')
        UserProfile.objects.create(user=other_cashier, shop=self.shop, role='cashier')
        own_order = Order.objects.create(shop=self.shop, cashier=self.user)
        Order.objects.create(shop=self.shop, cashier=other_cashier)

        view = OrderListCreate()
        view.request = SimpleNamespace(user=self.user)

        self.assertEqual(list(view.get_queryset()), [own_order])
