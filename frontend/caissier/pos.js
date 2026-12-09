import { getCurrentUserProfile } from '../supabase-data.js';
import { supabase } from '../supabase-client.js';
import { createOrder, escapeHTML, getProducts } from '../supabase-data.js';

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

// ── AUTH ──

function migratePendingOrders(sourceKeys) {
    try {
        const destinationValue = localStorage.getItem(pendingKey);
        const pending = destinationValue ? JSON.parse(destinationValue) : [];
        if (!Array.isArray(pending)) {
            throw new Error('La file de ventes existante n’est pas une liste.');
        }

        const seenIds = new Set();
        for (const order of pending) {
            if (!order.client_order_id) order.client_order_id = crypto.randomUUID();
            seenIds.add(order.client_order_id);
        }

        const consumedKeys = [];
        for (const sourceKey of sourceKeys) {
            const raw = localStorage.getItem(sourceKey);
            if (!raw) continue;

            const sourceOrders = JSON.parse(raw);
            if (!Array.isArray(sourceOrders)) {
                throw new Error(`La file locale ${sourceKey} n’est pas une liste.`);
            }
            for (const order of sourceOrders) {
                const normalizedOrder = {
                    ...order,
                    client_order_id: order.client_order_id || crypto.randomUUID(),
                };
                if (!seenIds.has(normalizedOrder.client_order_id)) {
                    pending.push(normalizedOrder);
                    seenIds.add(normalizedOrder.client_order_id);
                }
            }
            consumedKeys.push(sourceKey);
        }

        if (!consumedKeys.length) return;
        localStorage.setItem(pendingKey, JSON.stringify(pending));
        consumedKeys.forEach((sourceKey) => localStorage.removeItem(sourceKey));
    } catch (error) {
        console.error('Impossible de migrer la file de ventes locale.', error);
        toast('Anciennes ventes hors ligne conservées mais non importées.', 'error');
    }
}

function migrateProductCache(legacyUid) {
    if (!legacyUid || legacyUid === currentUserId) return;
    const oldCacheKey = `sl_products:${legacyUid}`;
    try {
        const oldCache = localStorage.getItem(oldCacheKey);
        if (!oldCache || localStorage.getItem(productCacheKey)) return;
        localStorage.setItem(productCacheKey, oldCache);
        localStorage.removeItem(oldCacheKey);
    } catch (error) {
        console.error('Impossible de migrer le cache produits local.', error);
        toast('Ancien cache produits conservé; catalogue en ligne requis.', 'error');
    }
}

let currentUserId = '';

async function initialize() {
    try {
        const account = await getCurrentUserProfile();
        if (!account) { window.location.href = '../login.html'; return; }
        const { user, profile } = account;
        currentUserId = user.id;
        pendingKey = `sl_pending:${user.id}`;
        productCacheKey = `sl_products:${user.id}`;
        const pendingSources = [
            profile.legacy_firebase_uid ? `sl_pending:${profile.legacy_firebase_uid}` : '',
            'sl_pending',
        ].filter((key) => key && key !== pendingKey);
        migratePendingOrders(pendingSources);
        migrateProductCache(profile.legacy_firebase_uid);
        document.getElementById('user-info').textContent = user.email || '';
        await loadProducts();
    } catch (error) {
        console.error('Erreur d’initialisation de la caisse.', error);
        toast('Connexion ou chargement impossible.', 'error');
    }
}

document.getElementById('logout-btn').addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
        console.error('Impossible de fermer la session.', error);
        toast('Déconnexion impossible. Réessayez.', 'error');
        return;
    }
    window.location.href = '../login.html';
});

// ── CATALOGUE ──

async function loadProducts() {
    try {
        products = await getProducts();
        renderProducts(products);
        // cache local pour mode hors-ligne
        localStorage.setItem(productCacheKey, JSON.stringify(products));
    } catch (error) {
        console.error('Erreur de chargement des produits.', error);
        const cached = localStorage.getItem(productCacheKey);
        if (cached) {
            try {
                products = JSON.parse(cached);
                renderProducts(products);
                toast('Mode hors-ligne', 'error');
            } catch (cacheError) {
                console.error('Cache produits illisible.', cacheError);
                toast('Cache hors ligne illisible.', 'error');
            }
        } else {
            toast('Impossible de charger le catalogue.', 'error');
        }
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
                <button type="button" aria-label="Diminuer la quantité de ${escapeHTML(i.name)}" onclick="changeQty(${i.id}, -1)">−</button>
                <span>${i.qty}</span>
                <button type="button" aria-label="Augmenter la quantité de ${escapeHTML(i.name)}" onclick="changeQty(${i.id}, +1)">+</button>
            </div>
            <span class="ci-price">${fmt(i.price * i.qty)}</span>
            <button type="button" class="ci-remove" aria-label="Retirer ${escapeHTML(i.name)} du panier" onclick="removeFromCart(${i.id})">✕</button>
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
            await createOrder(order);
            toast('Vente validée !');
            currentOrderId = null;
            cart = [];
            renderCart();
            loadProducts();
            window.print();
        } catch (e) {
            console.error('Erreur lors de l’enregistrement de la vente.', e);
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
            await createOrder(order);
        } catch (error) {
            console.error('Erreur de synchronisation des ventes hors ligne.', error);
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

initialize();
