import { getAuthenticatedUser, supabase } from './supabase-client.js';

let destination = '';

function redirectToLogin() {
    window.location.replace(new URL('./login.html', window.location.href).toString());
}

function showProfileError(error) {
    console.error('Impossible de charger le profil Supabase.', error);
    document.getElementById('progress').style.width = '0%';
    document.getElementById('welcome-msg').textContent =
        'Votre connexion est réussie, mais le profil de boutique ne peut pas être chargé.';
    document.getElementById('redirect-msg').textContent =
        'Vérifiez que le schéma Supabase a été appliqué et réessayez.';
    const retryButton = document.getElementById('btn-now');
    retryButton.textContent = 'Réessayer';
    retryButton.addEventListener('click', () => window.location.reload(), { once: true });
}

async function initializeWelcome() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) {
        redirectToLogin();
        return;
    }

    const user = await getAuthenticatedUser();
    if (!user) {
        redirectToLogin();
        return;
    }

    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('role, full_name')
        .eq('id', user.id)
        .single();
    if (profileError) throw profileError;
    if (profile.role !== 'admin' && profile.role !== 'cashier') {
        throw new Error('Le profil ne contient pas un rôle valide.');
    }

    const name = profile.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '';
    document.getElementById('welcome-name').textContent = name;
    const roleBadge = document.getElementById('role-badge');
    roleBadge.innerHTML = profile.role === 'admin'
        ? '<i class="fa-solid fa-crown"></i> Administrateur'
        : '<i class="fa-solid fa-receipt"></i> Caissier';
    roleBadge.className = `role-badge ${profile.role}`;
    roleBadge.classList.remove('hidden');

    if (profile.role === 'admin') {
        destination = 'admin/dashboard.html';
        document.getElementById('welcome-msg').textContent =
            'Votre espace administrateur est prêt. Gérez vos produits, ventes et finances.';
    } else {
        destination = 'caissier/pos.html';
        document.getElementById('welcome-msg').textContent =
            'Votre interface de caisse est prête. Bonne journée de vente !';
    }

    let seconds = 3;
    document.getElementById('progress').style.width = '100%';
    const redirectMessage = document.getElementById('redirect-msg');
    const interval = setInterval(() => {
        seconds--;
        redirectMessage.textContent = `Redirection dans ${seconds} seconde${seconds > 1 ? 's' : ''}…`;
        if (seconds <= 0) {
            clearInterval(interval);
            window.location.href = destination;
        }
    }, 1000);

    document.getElementById('btn-now').addEventListener('click', () => {
        clearInterval(interval);
        window.location.href = destination;
    });
}

initializeWelcome().catch(showProfileError);
