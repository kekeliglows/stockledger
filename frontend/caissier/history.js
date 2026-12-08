import { getAuthenticatedUser, supabase } from '../supabase-client.js';
import { escapeHTML, getOrders } from '../supabase-data.js';
let lastDetailTrigger = null;

function fmt(n) { return Number(n).toLocaleString('fr-FR') + ' FCFA'; }

function toast(msg, type = 'success') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast show ${type}`;
    setTimeout(() => el.className = 'toast', 2500);
}

async function initialize() {
    try {
        const user = await getAuthenticatedUser();
        if (!user) { window.location.href = '../login.html'; return; }
        document.getElementById('user-info').textContent = user.email || '';
        await loadOrders();
    } catch (error) {
        console.error('Erreur de chargement des ventes.', error);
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

async function loadOrders() {
    try {
        const orders = await getOrders();
        const tbody = document.getElementById('orders-table');
        if (!orders.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Aucune vente enregistrée.</td></tr>';
            return;
        }
        tbody.innerHTML = orders.slice().reverse().map(o => `
            <tr>
                <td>#${o.id}</td>
                <td>${new Date(o.created_at).toLocaleString('fr-FR')}</td>
                <td>${o.items.length} article(s)</td>
                <td><strong>${fmt(o.total)}</strong></td>
                <td>
                    ${o.payment_status === 'paid'
                        ? '<span class="badge green">Payé</span>'
                        : o.payment_status === 'partial'
                            ? '<span class="badge orange">Partiel</span>'
                            : '<span class="badge red">En attente</span>'
                    }
                </td>
                <td><button type="button" class="btn-icon btn-edit" data-order-id="${o.id}" aria-label="Voir le détail de la vente numéro ${o.id}">Détail</button></td>
            </tr>
        `).join('');
        window._orders = orders;
    } catch (error) {
        console.error('Erreur de chargement des ventes.', error);
        toast('Erreur chargement', 'error');
    }
}

window.showDetail = function(id) {
    const o = window._orders.find(x => x.id === id);
    if (!o) return;
    const lines = o.items.map(i =>
        `<tr><td>${escapeHTML(i.product)}</td><td>${i.quantity}</td><td>${fmt(i.unit_price)}</td><td>${fmt(i.subtotal)}</td></tr>`
    ).join('');
    document.getElementById('detail-content').innerHTML = `
        <p class="detail-meta">
            ${new Date(o.created_at).toLocaleString('fr-FR')} — 
            <span class="badge ${o.payment_status === 'paid' ? 'green' : 'orange'}">${o.payment_status}</span>
        </p>
        <table>
            <thead><tr><th>Produit</th><th>Qté</th><th>Prix unit.</th><th>Sous-total</th></tr></thead>
            <tbody>${lines}</tbody>
        </table>
        <div class="detail-total">
            Total : ${fmt(o.total)}
        </div>
    `;
    document.getElementById('detail-modal').classList.remove('hidden');
    document.getElementById('close-detail').focus();
};

document.getElementById('orders-table').addEventListener('click', (event) => {
    const button = event.target.closest('[data-order-id]');
    if (!button) return;
    lastDetailTrigger = button;
    window.showDetail(Number(button.dataset.orderId));
});

function closeDetail() {
    document.getElementById('detail-modal').classList.add('hidden');
    if (lastDetailTrigger) lastDetailTrigger.focus();
}

document.getElementById('close-detail').addEventListener('click', closeDetail);
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.getElementById('detail-modal').classList.contains('hidden')) {
        closeDetail();
    }
});

initialize();
