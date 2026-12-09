import { getAuthenticatedUser, supabase } from './supabase-client.js';

const PRODUCT_FIELDS = 'id, name, barcode, purchase_price, sale_price, stock, low_stock_threshold';

function throwDatabaseError(error) {
    if (!error) return;

    const failure = new Error(error.message || 'La requête Supabase a échoué.');
    failure.code = error.code;
    failure.status = error.status || ({
        '42501': 403,
        '23503': 409,
        '23505': 409,
        '23514': 400,
        'P0001': 400,
    }[error.code] || 500);
    throw failure;
}

function unwrap(result) {
    throwDatabaseError(result.error);
    return result.data;
}

function formatProduct(product) {
    return {
        ...product,
        barcode: product.barcode || null,
        is_low_stock: product.stock <= product.low_stock_threshold,
    };
}

function productPayload(values) {
    return {
        name: String(values.name || '').trim(),
        barcode: String(values.barcode || '').trim() || null,
        purchase_price: Number(values.purchase_price),
        sale_price: Number(values.sale_price),
        stock: Number(values.stock),
        low_stock_threshold: values.low_stock_threshold === undefined || values.low_stock_threshold === ''
            ? 5
            : Number(values.low_stock_threshold),
    };
}

async function getCurrentShopId() {
    const user = await getAuthenticatedUser();
    if (!user) throw new Error('Une session active est nécessaire.');

    return unwrap(await supabase
        .from('profiles')
        .select('shop_id')
        .eq('id', user.id)
        .single()).shop_id;
}

export function escapeHTML(value) {
    const element = document.createElement('span');
    element.textContent = value == null ? '' : String(value);
    return element.innerHTML
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export async function getCurrentUserProfile() {
    const user = await getAuthenticatedUser();
    if (!user) return null;

    const profile = unwrap(await supabase
        .from('profiles')
        .select('id, shop_id, role, full_name, legacy_firebase_uid')
        .eq('id', user.id)
        .single());

    return { user, profile };
}

export async function getProducts() {
    const products = unwrap(await supabase
        .from('products')
        .select(PRODUCT_FIELDS)
        .order('id', { ascending: true }));
    return products.map(formatProduct);
}

export async function createProduct(values) {
    const product = unwrap(await supabase
        .from('products')
        .insert({ ...productPayload(values), shop_id: await getCurrentShopId() })
        .select(PRODUCT_FIELDS)
        .single());
    return formatProduct(product);
}

export async function updateProduct(id, values) {
    const product = unwrap(await supabase
        .from('products')
        .update(productPayload(values))
        .eq('id', Number(id))
        .select(PRODUCT_FIELDS)
        .single());
    return formatProduct(product);
}

export async function deleteProduct(id) {
    unwrap(await supabase
        .from('products')
        .delete()
        .eq('id', Number(id))
        .select('id')
        .single());
}

export async function getExpenses() {
    return unwrap(await supabase
        .from('expenses')
        .select('id, label, amount, created_at')
        .order('created_at', { ascending: true }));
}

export async function createExpense(values) {
    return unwrap(await supabase
        .from('expenses')
        .insert({
            shop_id: await getCurrentShopId(),
            label: String(values.label || '').trim(),
            amount: Number(values.amount),
        })
        .select('id, label, amount, created_at')
        .single());
}

function formatOrder(order) {
    return {
        ...order,
        cashier: order.cashier?.full_name || null,
        items: (order.items || []).map((item) => ({
            ...item,
            product: item.product?.name || 'Produit indisponible',
            subtotal: Number(item.unit_price) * item.quantity,
        })),
    };
}

export async function getOrders() {
    const orders = unwrap(await supabase
        .from('orders')
        .select(`
            id, client_order_id, cashier_id, customer_id, total, payment_status, created_at,
            cashier:profiles!orders_cashier_id_fkey(full_name),
            items:order_items(
                id, product_id, quantity, unit_price,
                product:products(name)
            )
        `)
        .order('created_at', { ascending: true }));

    return orders.map(formatOrder);
}

export async function createOrder(values) {
    const items = Array.isArray(values.items)
        ? values.items.map((item) => ({
            product: Number(item.product),
            quantity: Number(item.quantity),
        }))
        : [];

    const orderId = unwrap(await supabase.rpc('create_order', {
        p_items: items,
        p_payment_status: values.payment_status || 'paid',
        p_client_order_id: values.client_order_id || null,
        p_customer_id: values.customer ? Number(values.customer) : null,
    }));

    return orderId;
}

export async function getDashboard() {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const [ordersResult, expensesResult, productsResult] = await Promise.all([
        supabase
            .from('orders')
            .select('total')
            .eq('payment_status', 'paid')
            .gte('created_at', monthStart),
        supabase
            .from('expenses')
            .select('amount')
            .gte('created_at', monthStart),
        supabase
            .from('products')
            .select(PRODUCT_FIELDS)
            .order('id', { ascending: true }),
    ]);

    const orders = unwrap(ordersResult);
    const expensesList = unwrap(expensesResult);
    const products = unwrap(productsResult).map(formatProduct);
    const revenue = orders.reduce((total, order) => total + Number(order.total), 0);
    const expenses = expensesList.reduce((total, expense) => total + Number(expense.amount), 0);

    return {
        month: new Intl.DateTimeFormat('fr-FR', {
            month: 'long',
            year: 'numeric',
            timeZone: 'Africa/Abidjan',
        }).format(now),
        revenue,
        expenses,
        profit: revenue - expenses,
        low_stock_products: products.filter((product) => product.is_low_stock),
    };
}

function csvCell(value) {
    return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export async function downloadSalesCsv() {
    const orders = await getOrders();
    const rows = [['Date', 'Produit', 'Quantité', 'Prix unitaire', 'Sous-total', 'Statut']];

    for (const order of orders) {
        for (const item of order.items) {
            rows.push([
                new Date(order.created_at).toLocaleString('fr-FR'),
                item.product,
                item.quantity,
                item.unit_price,
                item.subtotal,
                order.payment_status,
            ]);
        }
    }

    const csv = rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const date = new Date();
    anchor.href = url;
    anchor.download = `ventes_${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
}
