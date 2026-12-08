from decimal import Decimal
from django.db import transaction
from rest_framework.exceptions import ValidationError

from rest_framework import serializers
from .models import Product, Order, OrderItem, Expense, Customer, CashSession, UserProfile


class ProductSerializer(serializers.ModelSerializer):
    is_low_stock = serializers.ReadOnlyField()
    purchase_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    sale_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)

    class Meta:
        model = Product
        fields = ['id', 'name', 'barcode', 'purchase_price', 'sale_price', 'stock', 'low_stock_threshold', 'is_low_stock']


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ['id', 'name', 'phone']


class OrderItemSerializer(serializers.ModelSerializer):
    subtotal = serializers.ReadOnlyField()
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, read_only=True)

    class Meta:
        model = OrderItem
        fields = ['id', 'product', 'quantity', 'unit_price', 'subtotal']


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True)
    client_order_id = serializers.UUIDField(required=False, allow_null=True)

    class Meta:
        model = Order
        fields = ['id', 'client_order_id', 'cashier', 'customer', 'total', 'payment_status', 'created_at', 'items']
        read_only_fields = ['total', 'cashier', 'created_at']

    def validate(self, attrs):
        shop_id = self.context['request'].user.profile.shop_id
        client_order_id = attrs.get('client_order_id')
        if client_order_id:
            existing_order = Order.objects.filter(client_order_id=client_order_id).first()
            if existing_order:
                if existing_order.shop_id != shop_id:
                    raise ValidationError({'client_order_id': 'Cet identifiant de vente est déjà utilisé.'})
                return attrs

        customer = attrs.get('customer')
        if customer and customer.shop_id != shop_id:
            raise ValidationError({'customer': 'Ce client n’appartient pas à votre boutique.'})

        items = attrs.get('items', [])
        if not items:
            raise ValidationError({'items': 'La commande doit contenir au moins un article.'})
        requested_quantities = {}
        for item in items:
            product = item.get('product')
            quantity = item.get('quantity', 0)
            if product is None:
                raise ValidationError({'items': 'Chaque article doit référencer un produit.'})
            if product.shop_id != shop_id:
                raise ValidationError({'items': f'{product.name} n’appartient pas à votre boutique.'})
            if quantity <= 0:
                raise ValidationError({'items': 'La quantité doit être supérieure à zéro.'})
            requested_quantities[product.id] = requested_quantities.get(product.id, 0) + quantity
        for item in items:
            product = item['product']
            quantity = requested_quantities[product.id]
            if product.stock < quantity:
                raise serializers.ValidationError({'items': f'Stock insuffisant pour {product.name}.'})
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        client_order_id = validated_data.get('client_order_id')
        shop = validated_data['shop']
        if client_order_id:
            existing_order = Order.objects.filter(client_order_id=client_order_id).first()
            if existing_order:
                if existing_order.shop_id != shop.id:
                    raise ValidationError({'client_order_id': 'Cet identifiant de vente est déjà utilisé.'})
                return existing_order

        items_data = validated_data.pop('items')
        product_ids = {item['product'].id for item in items_data}
        products = Product.objects.select_for_update().filter(
            shop=shop, id__in=product_ids
        ).in_bulk()
        if len(products) != len(product_ids):
            raise ValidationError({'items': 'Un produit ne fait pas partie de votre boutique.'})
        if client_order_id:
            existing_order = Order.objects.filter(client_order_id=client_order_id).first()
            if existing_order:
                if existing_order.shop_id != shop.id:
                    raise ValidationError({'client_order_id': 'Cet identifiant de vente est déjà utilisé.'})
                return existing_order

        requested_quantities = {}
        for item in items_data:
            product_id = item['product'].id
            requested_quantities[product_id] = requested_quantities.get(product_id, 0) + item['quantity']
        for product_id, quantity in requested_quantities.items():
            product = products[product_id]
            if product.stock < quantity:
                raise ValidationError({'items': f'Stock insuffisant pour {product.name}.'})

        order = Order.objects.create(**validated_data)
        total = Decimal('0')
        for product_id, quantity in requested_quantities.items():
            product = products[product_id]
            product.stock -= quantity
            product.save(update_fields=['stock'])

        for item_data in items_data:
            product = products[item_data['product'].id]
            order_item = OrderItem.objects.create(
                order=order,
                product=product,
                quantity=item_data['quantity'],
                unit_price=product.sale_price,
            )
            total += order_item.subtotal
        order.total = total
        order.save(update_fields=['total'])
        return order


class ExpenseSerializer(serializers.ModelSerializer):
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)

    class Meta:
        model = Expense
        fields = ['id', 'label', 'amount', 'created_at']
        read_only_fields = ['created_at']


class CashSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = CashSession
        fields = ['id', 'cashier', 'opened_at', 'closed_at', 'expected_amount', 'declared_amount']
        read_only_fields = ['cashier', 'opened_at', 'expected_amount']


class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = UserProfile
        fields = ['username', 'email', 'role']
