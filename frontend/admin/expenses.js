import { getAuthenticatedUser, supabase } from '../supabase-client.js';
import { createExpense, escapeHTML, getExpenses } from '../supabase-data.js';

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
        await loadExpenses();
    } catch (error) {
        console.error('Erreur de chargement des dépenses.', error);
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

async function loadExpenses() {
    try {
        const expenses = await getExpenses();
        const total = expenses.reduce((s, e) => s + parseFloat(e.amount), 0);
        document.getElementById('total-expenses').textContent = fmt(total);
        document.getElementById('count-expenses').textContent = expenses.length;

        const tbody = document.getElementById('expenses-table');
        if (!expenses.length) {
            tbody.innerHTML = '<tr><td colspan="3" class="empty-state">Aucune dépense enregistrée.</td></tr>';
            return;
        }
        tbody.innerHTML = expenses.slice().reverse().map(ex => `
            <tr>
                <td>${escapeHTML(ex.label)}</td>
                <td><strong class="amount-negative">${fmt(ex.amount)}</strong></td>
                <td class="muted-text">${new Date(ex.created_at).toLocaleString('fr-FR')}</td>
            </tr>
        `).join('');
    } catch (error) {
        console.error('Erreur de chargement des dépenses.', error);
        toast('Erreur chargement', 'error');
    }
}

document.getElementById('expense-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
        await createExpense(body);
        toast('Dépense enregistrée !');
        e.target.reset();
        loadExpenses();
    } catch (error) {
        console.error('Erreur d’enregistrement de la dépense.', error);
        toast('Erreur enregistrement', 'error');
    }
});

initialize();
