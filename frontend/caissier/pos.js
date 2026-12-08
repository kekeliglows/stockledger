import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { API_BASE, escapeHTML } from '../api-config.js';

const firebaseConfig = {
    apiKey: "AIzaSyCV2UxUHcimdStfui6aRxSOInJJhLBYgK4",
    authDomain: "stockledger-7b8ec.firebaseapp.com",
    projectId: "stockledger-7b8ec",
    storageBucket: "stockledger-7b8ec.firebasestorage.app",
    messagingSenderId: "574456739117",
    appId: "1:574456739117:web:8180ed355451d9a9534fa4"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

let token = '';
let pendingKey = '';
let productCacheKey = '';
let products = [];
let cart = [];
let currentOrderId = null;

// ── UTILS ──

function fmt(n) { return Number(n).toLocaleString('fr-FR') + ' FCFA'; }

function toast(msg, type = 'success') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast show ${type}`;
    setTimeout(() => el.className = 'toast', 2500);
}

async function api(path, options = {}) {
    const res = await fetch(API_BASE + path, {
        ...options,
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', ...options.headers }
    });
    if (!res.ok) {
        const error = new Error(await res.text());
        error.status = res.status;
        throw error;
    }
    return res.json();
}

// ── AUTH ──

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '../login.html'; return; }
    pendingKey = `sl_pending:${user.uid}`;
    productCacheKey = `sl_products:${user.uid}`;
    const legacyPending = localStorage.getItem('sl_pending');
    if (legacyPending && !localStorage.getItem(pendingKey)) {
        let orders;
        try {
            orders = JSON.parse(legacyPending);
        } catch {
            toast('Anciennes ventes hors ligne illisibles; données conservées.', 'error');
        }
        if (Array.isArray(orders)) {
            orders = orders.map(order => ({
                ...order,
                client_order_id: order.client_order_id || crypto.randomUUID(),
            }));
            localStorage.setItem(pendingKey, JSON.stringify(orders));
            localStorage.removeItem('sl_pending');
        } else if (orders !== undefined) {
            toast('Anciennes ventes hors ligne invalides; données conservées.', 'error');
        }
    }
    token = await user.getIdToken();
    document.getElementById('user-info').textContent = user.email;
    loadProducts();
});

document.getElementById('logout-btn').addEventListener('click', () => signOut(auth).then(() => window.location.href = '../login.html'));

// ── CATALOGUE ──

async function loadProducts() {
    try {
        products = await api('/products/');
        renderProducts(products);
        // cache local pour mode hors-ligne
        localStorage.setItem(productCacheKey, JSON.stringify(products));
    } catch {
        const cached = localStorage.getItem(productCacheKey);
        if (cached) { products = JSON.parse(cached); renderProducts(products); toast('Mode hors-ligne', 'error'); }
    }
}

function renderProducts(list) {
    const grid = document.getElementById('product-grid');
    if (!list.length) { grid.innerHTML = '<p class="empty-state">Aucun produit trouvé.</p>'; return; }
    grid.innerHTML = list.map(p => `
        <button type="button" class="product-card ${p.stock === 0 ? 'out-of-stock' : ''}" data-id="${p.id}" onclick="addToCart(${p.id})" aria-label="Ajouter ${escapeHTML(p.name)} au panier, ${escapeHTML(fmt(p.sale_price))}, stock : ${p.stock === 0 ? 'rupture' : p.stock}" ${p.stock === 0 ? 'disabled' : ''}>
            <div class="p-name">${escapeHTML(p.name)}</div>
            <div class="p-price">${fmt(p.sale_price)}</div>
            <div class="p-stock ${p.stock === 0 ? 'empty' : p.is_low_stock ? 'low' : ''}">
                Stock : ${p.stock === 0 ? 'Rupture' : p.stock}
            </div>
        </button>
    `).join('');
}

// ── RECHERCHE + SCANNER ──

let barcodeBuffer = '';
let barcodeTimer = null;

document.getElementById('search').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    renderProducts(products.filter(p => p.name.toLowerCase().includes(q) || (p.barcode && p.barcode.includes(q))));
});

document.addEventListener('keydown', (e) => {
    if (document.activeElement.id === 'search') return;
    if (e.key === 'Enter') {
        const p = products.find(p => p.barcode === barcodeBuffer);
        if (p) addToCart(p.id);
        barcodeBuffer = '';
        return;
    }
    if (e.key.length === 1) {
        barcodeBuffer += e.key;
        clearTimeout(barcodeTimer);
        barcodeTimer = setTimeout(() => { barcodeBuffer = ''; }, 100);
    }
});

// ── PANIER ──

window.addToCart = function(id) {
    if (currentOrderId) { toast('Réessayez la vente en cours avant de modifier le panier.', 'error'); return; }
    const p = products.find(p => p.id === id);
    if (!p || p.stock === 0) return;
    const existing = cart.find(i => i.id === id);
    if (existing) {
        if (existing.qty >= p.stock) { toast('Stock insuffisant', 'error'); return; }
        existing.qty++;
    } else {
        cart.push({ id: p.id, name: p.name, price: parseFloat(p.sale_price), qty: 1, stock: p.stock });
    }
    renderCart();
};

window.changeQty = function(id, delta) {
    if (currentOrderId) { toast('Réessayez la vente en cours avant de modifier le panier.', 'error'); return; }
    const item = cart.find(i => i.id === id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) cart = cart.filter(i => i.id !== id);
    renderCart();
};

window.removeFromCart = function(id) {
    if (currentOrderId) { toast('Réessayez la vente en cours avant de modifier le panier.', 'error'); return; }
    cart = cart.filter(i => i.id !== id);
    renderCart();
};

function renderCart() {
    const container = document.getElementById('cart-items');
    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);

    document.getElementById('cart-count').textContent = cart.length ? `(${cart.length})` : '';
    document.getElementById('cart-total').textContent = fmt(total);
    document.getElementById('validate-btn').disabled = cart.length === 0;

    if (!cart.length) {
        container.innerHTML = '<p class="cart-empty">Panier vide</p>';
        return;
    }

    container.innerHTML = cart.map(i => `
        <div class="cart-item">
            <span class="ci-name">${escapeHTML(i.name)}</span>
            <div class="ci-qty">
                <button onclick="changeQty(${i.id}, -1)">−</button>
                <span>${i.qty}</span>
                <button onclick="changeQty(${i.id}, +1)">+</button>
            </div>
            <span class="ci-price">${fmt(i.price * i.qty)}</span>
            <button class="ci-remove" onclick="removeFromCart(${i.id})">✕</button>
        </div>
    `).join('');
}

// ── VALIDATION ──

document.getElementById('validate-btn').addEventListener('click', () => {
    const total = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const lines = cart.map(i => `${i.name.padEnd(20)} x${i.qty}  ${fmt(i.price * i.qty)}`).join('\n');
    document.getElementById('receipt-preview').textContent =
        `─────────────────────────────\n${lines}\n─────────────────────────────\nTOTAL : ${fmt(total)}\n─────────────────────────────`;
    document.getElementById('confirm-modal').classList.remove('hidden');
    document.getElementById('cancel-btn').focus();
});

document.getElementById('cancel-btn').addEventListener('click', () => {
    document.getElementById('confirm-modal').classList.add('hidden');
    document.getElementById('validate-btn').focus();
});

document.getElementById('confirm-btn').addEventListener('click', async () => {
    document.getElementById('confirm-modal').classList.add('hidden');
    document.getElementById('validate-btn').focus();
    const order = {
        items: cart.map(i => ({ product: i.id, quantity: i.qty, unit_price: i.price })),
        client_order_id: currentOrderId || (currentOrderId = crypto.randomUUID()),
        payment_status: 'paid'
    };

    if (!navigator.onLine) {
        const pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');
        pending.push(order);
        localStorage.setItem(pendingKey, JSON.stringify(pending));
        currentOrderId = null;
        cart = [];
        renderCart();
        toast('Vente sauvegardée hors-ligne', 'error');
    } else {
        try {
            await api('/orders/', { method: 'POST', body: JSON.stringify(order) });
            toast('Vente validée !');
            currentOrderId = null;
            cart = [];
            renderCart();
            loadProducts();
            window.print();
        } catch (e) {
            if (e.status && e.status < 500) currentOrderId = null;
            toast('Erreur lors de la vente', 'error');
        }
    }
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.getElementById('confirm-modal').classList.contains('hidden')) {
        document.getElementById('confirm-modal').classList.add('hidden');
        document.getElementById('validate-btn').focus();
    }
});

// ── SYNC HORS-LIGNE ──

window.addEventListener('online', async () => {
    const pending = JSON.parse(localStorage.getItem(pendingKey) || '[]');
    if (!pending.length) return;
    const remaining = [];
    for (const order of pending) {
        try {
            await api('/orders/', { method: 'POST', body: JSON.stringify(order) });
        } catch {
            remaining.push(order);
        }
    }
    if (remaining.length) localStorage.setItem(pendingKey, JSON.stringify(remaining));
    else localStorage.removeItem(pendingKey);
    const synced = pending.length - remaining.length;
    toast(remaining.length
        ? `${synced} vente(s) synchronisée(s), ${remaining.length} à réessayer`
        : `${synced} vente(s) synchronisée(s)`,
        remaining.length ? 'error' : 'success');
    loadProducts();
});
