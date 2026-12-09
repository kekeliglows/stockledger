import { supabase } from './supabase-client.js';

const errorElement = document.getElementById('error-msg');
const successElement = document.getElementById('success-msg');
const registerForm = document.getElementById('register-form');
const loginForm = document.getElementById('login-form');
const googleButton = document.getElementById('google-btn');

function showError(message) {
    if (!errorElement) return;
    errorElement.textContent = message;
    errorElement.classList.remove('hidden');
}

function hideError() {
    if (errorElement) errorElement.classList.add('hidden');
}

function showSuccess(message) {
    if (!successElement) return;
    successElement.textContent = message;
    successElement.classList.remove('hidden');
}

function hideSuccess() {
    if (successElement) successElement.classList.add('hidden');
}

function getErrorMessage(error, action) {
    console.error(`Erreur Supabase (${action}).`, error);

    if (error?.code === 'invalid_credentials' || error?.message?.includes('Invalid login credentials')) {
        return 'Adresse e-mail ou mot de passe incorrect.';
    }
    if (error?.code === 'user_already_exists' || error?.message?.includes('already registered')) {
        return 'Cette adresse e-mail possède déjà un compte. Connectez-vous ou utilisez la récupération de mot de passe.';
    }
    if (error?.message?.includes('Email not confirmed')) {
        return 'Confirmez votre adresse e-mail depuis le message reçu avant de vous connecter.';
    }
    if (error?.message?.includes('provider is not enabled')) {
        return 'La connexion Google doit d’abord être activée dans les paramètres Auth de Supabase.';
    }
    return 'Impossible de terminer cette opération pour le moment. Vérifiez votre connexion puis réessayez.';
}

function redirectToWelcome() {
    window.location.replace(new URL('./welcome.html', window.location.href).toString());
}

function setFormBusy(form, busy) {
    const submitButton = form?.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = busy;
    if (googleButton) googleButton.disabled = busy;
}

supabase.auth.getSession()
    .then(({ data, error }) => {
        if (error) throw error;
        if (data.session) redirectToWelcome();
    })
    .catch((error) => showError(getErrorMessage(error, 'lecture de session')));

if (registerForm) {
    registerForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        hideError();
        hideSuccess();

        const password = document.getElementById('password').value;
        const confirmation = document.getElementById('confirm-password').value;
        if (password !== confirmation) {
            showError('Les mots de passe ne correspondent pas.');
            return;
        }
        if (password.length < 6) {
            showError('Le mot de passe doit contenir au moins 6 caractères.');
            return;
        }

        const email = document.getElementById('email').value.trim();
        const fullName = email.split('@')[0];
        setFormBusy(registerForm, true);

        try {
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: fullName },
                    emailRedirectTo: new URL('./welcome.html', window.location.href).toString(),
                },
            });
            if (error) throw error;

            if (data.session) {
                redirectToWelcome();
                return;
            }

            showSuccess('Compte créé. Vérifiez votre boîte e-mail pour confirmer votre adresse avant de vous connecter.');
            registerForm.reset();
        } catch (error) {
            showError(getErrorMessage(error, 'inscription'));
        } finally {
            setFormBusy(registerForm, false);
        }
    });
}

if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        hideError();

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        setFormBusy(loginForm, true);

        try {
            const { data, error } = await supabase.auth.signInWithPassword({ email, password });
            if (error) throw error;
            if (!data.session) {
                throw new Error('Supabase n’a pas ouvert de session.');
            }
            redirectToWelcome();
        } catch (error) {
            showError(getErrorMessage(error, 'connexion'));
        } finally {
            setFormBusy(loginForm, false);
        }
    });
}

if (googleButton) {
    googleButton.addEventListener('click', async () => {
        hideError();
        const termsCheckbox = document.getElementById('policy');
        if (termsCheckbox && !termsCheckbox.checked) {
            showError('Veuillez accepter les Conditions d’utilisation avant de créer votre compte.');
            termsCheckbox.focus();
            return;
        }

        googleButton.disabled = true;
        try {
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                    redirectTo: new URL('./welcome.html', window.location.href).toString(),
                },
            });
            if (error) throw error;
        } catch (error) {
            googleButton.disabled = false;
            showError(getErrorMessage(error, 'connexion Google'));
        }
    });
}
