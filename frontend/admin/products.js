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
let allProducts = [];
let lastEditTrigger = null;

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
    if (!res.ok) throw new Error(await res.text());
    if (options.method === 'DELETE') return;
    return res.json();
}

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = '../login.html'; return; }
    token = await user.getIdToken();
    document.getElementById('user-info').textContent = user.email;
    loadProducts();
});

document.getElementById('logout-btn').addEventListener('click', () =>
    signOut(auth).then(() => window.location.href = '../login.html')
);

async function loadProducts() {
    try {
        allProducts = await api('/products/');
        renderProducts(allProducts);
    } catch { toast('Erreur chargement', 'error'); }
}

function renderProducts(list) {
    document.getElementById('product-count').textContent = list.length;
    const tbody = document.getElementById('products-table');
    if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Aucun produit.</td></tr>';
        return;
    }
    tbody.innerHTML = list.map(p => {
        const margin = p.purchase_price > 0
            ? Math.round((p.sale_price - p.purchase_price) / p.purchase_price * 100)
            : 0;
        return `
        <tr>
            <td><strong>${escapeHTML(p.name)}</strong></td>
            <td class="muted-text small-text">${escapeHTML(p.barcode || '—')}</td>
            <td>${fmt(p.purchase_price)}</td>
            <td>${fmt(p.sale_price)}</td>
            <td class="margin-cell ${margin >= 0 ? 'positive' : 'negative'}">${margin}%</td>
            <td>${p.stock}</td>
            <td>
                ${p.stock === 0
                    ? '<span class="badge red">Rupture</span>'
                    : p.is_low_stock
                        ? '<span class="badge orange">Stock bas</span>'
                        : '<span class="badge green">OK</span>'
                }
            </td>
            <td class="actions-cell">
                <button type="button" class="btn-icon btn-edit" data-action="edit" data-product-id="${p.id}" aria-label="Modifier ${escapeHTML(p.name)}">Éditer</button>
                <button type="button" class="btn-icon btn-delete" data-action="delete" data-product-id="${p.id}" aria-label="Supprimer ${escapeHTML(p.name)}">Supprimer</button>
            </td>
        </tr>`;
    }).join('');
}

document.getElementById('products-table').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const product = allProducts.find(item => item.id === Number(button.dataset.productId));
    if (!product) return;
    if (button.dataset.action === 'edit') {
        lastEditTrigger = button;
        window.openEdit(product);
    }
    if (button.dataset.action === 'delete') window.deleteProduct(product.id);
});

document.getElementById('search').addEventListener('input', (e) => {
    const q = e.target.value.toLowerCase();
    renderProducts(allProducts.filter(p =>
        p.name.toLowerCase().includes(q) || (p.barcode && p.barcode.includes(q))
    ));
});

document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
        await api('/products/', { method: 'POST', body: JSON.stringify(body) });
        toast('Produit ajouté !');
        e.target.reset();
        loadProducts();
    } catch { toast('Erreur ajout produit', 'error'); }
});

window.openEdit = function(p) {
    const form = document.getElementById('edit-form');
    form._id = p.id;
    form.name.value = p.name;
    form.barcode.value = p.barcode || '';
    form.purchase_price.value = p.purchase_price;
    form.sale_price.value = p.sale_price;
    form.stock.value = p.stock;
    form.low_stock_threshold.value = p.low_stock_threshold;
    document.getElementById('edit-modal').classList.remove('hidden');
    form.querySelector('[name="name"]').focus();
};

function closeEdit() {
    document.getElementById('edit-modal').classList.add('hidden');
    if (lastEditTrigger && lastEditTrigger.isConnected) lastEditTrigger.focus();
}

document.getElementById('edit-cancel').addEventListener('click', closeEdit);
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.getElementById('edit-modal').classList.contains('hidden')) {
        closeEdit();
    }
});

document.getElementById('edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const body = {
        name: form.name.value,
        barcode: form.barcode.value || null,
        purchase_price: form.purchase_price.value,
        sale_price: form.sale_price.value,
        stock: form.stock.value,
        low_stock_threshold: form.low_stock_threshold.value,
    };
    try {
        await api(`/products/${form._id}/`, { method: 'PATCH', body: JSON.stringify(body) });
        toast('Produit modifié !');
        closeEdit();
        loadProducts();
    } catch { toast('Erreur modification', 'error'); }
});

window.deleteProduct = async function(id) {
    if (!confirm('Supprimer ce produit définitivement ?')) return;
    try {
        await api(`/products/${id}/`, { method: 'DELETE' });
        toast('Produit supprimé');
        loadProducts();
    } catch { toast('Erreur suppression', 'error'); }
};
