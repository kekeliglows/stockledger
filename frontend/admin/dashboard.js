import { getAuthenticatedUser, supabase } from '../supabase-client.js';
import {
    createExpense,
    createProduct,
    deleteProduct,
    downloadSalesCsv,
    escapeHTML,
    getDashboard,
    getExpenses,
    getProducts,
    updateProduct,
} from '../supabase-data.js';

let allProducts = [];
let lastEditTrigger = null;

// ── UTILS ──

function fmt(n) { return Number(n).toLocaleString('fr-FR') + ' FCFA'; }

function toast(msg, type = 'success') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast show ${type}`;
    setTimeout(() => el.className = 'toast', 2500);
}

// ── AUTH ──

async function initialize() {
    try {
        const user = await getAuthenticatedUser();
        if (!user) { window.location.href = '../login.html'; return; }
        document.getElementById('user-info').textContent = user.email || '';
        await loadAll();
    } catch (error) {
        console.error('Impossible de charger le tableau de bord.', error);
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

// ── CHARGEMENT GLOBAL ──

async function loadAll() {
    await Promise.all([loadDashboard(), loadProducts(), loadExpenses()]);
}

// ── DASHBOARD P&L ──

async function loadDashboard() {
    try {
        const data = await getDashboard();
        document.getElementById('month-title').textContent = `Dashboard — ${data.month || 'ce mois'}`;
        document.getElementById('stat-revenue').textContent = fmt(data.revenue);
        document.getElementById('stat-expenses').textContent = fmt(data.expenses);
        const profitEl = document.getElementById('stat-profit');
        profitEl.textContent = fmt(data.profit);
        profitEl.className = `value ${data.profit >= 0 ? 'green' : 'red'}`;

        const lowList = document.getElementById('low-stock-list');
        if (!data.low_stock_products.length) {
            lowList.innerHTML = '<p class="empty-state">Aucune rupture de stock.</p>';
        } else {
            lowList.innerHTML = data.low_stock_products.map(p => `
                <span class="badge orange stock-badge">${escapeHTML(p.name)} (${p.stock} restants)</span>
            `).join('');
        }
    } catch (error) {
        console.error('Erreur de chargement du tableau de bord.', error);
        toast('Erreur chargement dashboard', 'error');
    }
}

// ── PRODUITS ──

async function loadProducts() {
    try {
        const products = await getProducts();
        allProducts = products;
        const tbody = document.getElementById('products-table');
        tbody.innerHTML = products.map(p => `
            <tr>
                <td><strong>${escapeHTML(p.name)}</strong>${p.barcode ? `<br><small class="muted-text">${escapeHTML(p.barcode)}</small>` : ''}</td>
                <td>${fmt(p.purchase_price)}</td>
                <td>${fmt(p.sale_price)}</td>
                <td>${p.stock}</td>
                <td>
                    ${p.stock === 0
                        ? '<span class="badge red">Rupture</span>'
                        : p.is_low_stock
                            ? '<span class="badge orange">Stock bas</span>'
                            : '<span class="badge green">OK</span>'
                    }
                </td>
                <td>
                    <button type="button" class="btn-icon btn-edit" data-action="edit" data-product-id="${p.id}" aria-label="Modifier ${escapeHTML(p.name)}">Éditer</button>
                    <button type="button" class="btn-icon btn-delete" data-action="delete" data-product-id="${p.id}" aria-label="Supprimer ${escapeHTML(p.name)}">Supprimer</button>
                </td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Erreur de chargement des produits.', error);
        toast('Erreur chargement produits', 'error');
    }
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

document.getElementById('product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd);
    try {
        await createProduct(body);
        toast('Produit ajouté !');
        e.target.reset();
        loadProducts();
        loadDashboard();
    } catch (error) {
        console.error('Erreur d’ajout du produit.', error);
        toast('Erreur ajout produit', 'error');
    }
});

window.openEdit = function(p) {
    const form = document.getElementById('edit-form');
    form.id_field = p.id;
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
    const id = form.id_field;
    const body = {
        name: form.name.value,
        barcode: form.barcode.value || null,
        purchase_price: form.purchase_price.value,
        sale_price: form.sale_price.value,
        stock: form.stock.value,
        low_stock_threshold: form.low_stock_threshold.value,
    };
    try {
        await updateProduct(id, body);
        toast('Produit modifié !');
        closeEdit();
        loadProducts();
        loadDashboard();
    } catch (error) {
        console.error('Erreur de modification du produit.', error);
        toast('Erreur modification', 'error');
    }
});

window.deleteProduct = async function(id) {
    if (!confirm('Supprimer ce produit ?')) return;
    try {
        await deleteProduct(id);
        toast('Produit supprimé');
        loadProducts();
    } catch (error) {
        console.error('Erreur de suppression du produit.', error);
        toast(error.status === 409
            ? 'Ce produit est lié à des ventes et ne peut pas être supprimé.'
            : 'Erreur suppression', 'error');
    }
};

// ── DÉPENSES ──

async function loadExpenses() {
    try {
        const expenses = await getExpenses();
        const tbody = document.getElementById('expenses-table');
        tbody.innerHTML = expenses.map(ex => `
            <tr>
                <td>${escapeHTML(ex.label)}</td>
                <td><strong>${fmt(ex.amount)}</strong></td>
                <td class="muted-text">${new Date(ex.created_at).toLocaleDateString('fr-FR')}</td>
            </tr>
        `).join('') || '<tr><td colspan="3" class="empty-state">Aucune dépense ce mois.</td></tr>';
    } catch (error) {
        console.error('Erreur de chargement des dépenses.', error);
        toast('Erreur chargement dépenses', 'error');
    }
}

document.getElementById('expense-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd);
    try {
        await createExpense(body);
        toast('Dépense enregistrée !');
        e.target.reset();
        loadExpenses();
        loadDashboard();
    } catch (error) {
        console.error('Erreur d’enregistrement de la dépense.', error);
        toast('Erreur ajout dépense', 'error');
    }
});

// ── EXPORT CSV ──

window.exportCSV = async function() {
    try {
        await downloadSalesCsv();
    } catch (error) {
        console.error('Erreur d’export des ventes.', error);
        toast('Erreur export des ventes', 'error');
    }
};

initialize();
