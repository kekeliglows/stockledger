import { supabase } from './supabase-client.js';

const errorElement = document.getElementById('error-msg');
const successElement = document.getElementById('success-msg');
const requestForm = document.getElementById('reset-request-form');
const newPasswordForm = document.getElementById('new-password-form');

function showMessage(element, message) {
    element.textContent = message;
    element.classList.remove('hidden');
}

function hideMessages() {
    errorElement.classList.add('hidden');
    successElement.classList.add('hidden');
}

function showError(error, action) {
    console.error(`Erreur Supabase (${action}).`, error);
    showMessage(errorElement, 'Impossible de terminer cette opération. Vérifiez le lien et votre connexion, puis réessayez.');
}

const updateMode = new URLSearchParams(window.location.search).get('mode') === 'update';
if (updateMode) {
    requestForm.classList.add('hidden');
    newPasswordForm.classList.remove('hidden');

    try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) {
            newPasswordForm.classList.add('hidden');
            showMessage(errorElement, 'Ce lien de récupération est expiré ou invalide. Demandez un nouveau lien.');
        }
    } catch (error) {
        newPasswordForm.classList.add('hidden');
        showError(error, 'validation du lien');
    }
}

requestForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessages();
    const button = requestForm.querySelector('button[type="submit"]');
    button.disabled = true;

    try {
        const email = document.getElementById('email').value.trim();
        const redirectTo = new URL('./reset-password.html?mode=update', window.location.href).toString();
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        requestForm.reset();
        showMessage(successElement, 'Si un compte correspond à cette adresse, un lien de réinitialisation vous sera envoyé.');
    } catch (error) {
        showError(error, 'demande de réinitialisation');
    } finally {
        button.disabled = false;
    }
});

newPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessages();

    const password = document.getElementById('password').value;
    const confirmation = document.getElementById('confirm-password').value;
    if (password.length < 6) {
        showMessage(errorElement, 'Le mot de passe doit contenir au moins 6 caractères.');
        return;
    }
    if (password !== confirmation) {
        showMessage(errorElement, 'Les mots de passe ne correspondent pas.');
        return;
    }

    const button = newPasswordForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
            console.error('Le mot de passe a été modifié, mais la session n’a pas pu être fermée.', signOutError);
        }
        newPasswordForm.classList.add('hidden');
        showMessage(successElement, signOutError
            ? 'Mot de passe modifié. Fermez votre session active avant de vous reconnecter.'
            : 'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.');
    } catch (error) {
        showError(error, 'mise à jour du mot de passe');
    } finally {
        button.disabled = false;
    }
});
