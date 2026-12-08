import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithRedirect,
    getRedirectResult,
    browserLocalPersistence,
    setPersistence
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { API_BASE } from './api-config.js';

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
const provider = new GoogleAuthProvider();
const googleBtn = document.getElementById('google-btn');

function initAuthPersistence() {
    return setPersistence(auth, browserLocalPersistence).catch((err) => {
        console.warn('Persistence Firebase indisponible :', err);
    });
}

const persistenceReady = initAuthPersistence();
if (googleBtn) {
    googleBtn.disabled = true;
    persistenceReady.then(() => { googleBtn.disabled = false; });
}

// ── UTILS ── (définis en premier, avant tout appel)

function showError(msg) {
    const el = document.getElementById('error-msg');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
}

function hideError() {
    const el = document.getElementById('error-msg');
    if (el) el.classList.add('hidden');
}

function setGoogleBtnLoading(loading) {
    const btn = document.getElementById('google-btn');
    if (!btn) return;
    btn.disabled = loading;
    btn.textContent = loading ? 'Connexion en cours…' : 'Continuer avec Google';
}

function showGoogleError(err) {
    if (err && err.code === 'auth/unauthorized-domain') {
        showError('Ce domaine n’est pas autorisé dans Firebase Authentication. Ajoutez-le aux domaines autorisés puis réessayez.');
    } else if (err && err.code === 'auth/operation-not-allowed') {
        showError('La connexion Google n’est pas activée dans Firebase Authentication.');
    } else if (err && err.code === 'auth/network-request-failed') {
        showError('Connexion impossible à Firebase. Vérifiez votre réseau puis réessayez.');
    } else {
        showError((err && err.message) || 'La connexion Google a échoué. Réessayez.');
    }
}

async function sendTokenToBackend(user) {
    const token = await user.getIdToken();
    const res = await fetch(`${API_BASE}/auth/firebase/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
    });
    if (!res.ok) throw new Error(`Le serveur StockLedger a répondu avec le statut ${res.status}.`);
    return res.json();
}

function rememberAuthRedirect() {
    sessionStorage.setItem('stockledger:auth-redirect', '1');
    localStorage.setItem('stockledger:auth-redirect', '1');
}

function redirectToWelcome() {
    rememberAuthRedirect();
    window.location.replace(new URL('./welcome.html', window.location.href).toString());
}

async function handlePostLogin(user) {
    await sendTokenToBackend(user);
    redirectToWelcome();
}

// ── RÉSULTAT REDIRECTION GOOGLE ──
// Appelé au chargement : si l'utilisateur revient après une redirection Google,
// on récupère son compte ici.
persistenceReady
    .then(() => getRedirectResult(auth))
    .then(async (result) => {
        if (!result) return; // pas de redirection en cours, rien à faire
        setGoogleBtnLoading(true);
        try {
            await handlePostLogin(result.user);
        } catch (err) {
            setGoogleBtnLoading(false);
            showError(`Connexion Google réussie, mais le serveur StockLedger n’a pas validé la session. ${err.message}`);
        }
    })
    .catch((err) => {
        setGoogleBtnLoading(false);
        if (err && err.code !== 'auth/no-current-user') showGoogleError(err);
    });

// ── REGISTER ──
const registerForm = document.getElementById('register-form');
if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideError();

        const password = document.getElementById('password').value;
        const confirm  = document.getElementById('confirm-password').value;

        if (password !== confirm) { showError('Les mots de passe ne correspondent pas.'); return; }
        if (password.length < 6)  { showError('Le mot de passe doit contenir au moins 6 caractères.'); return; }

        const email = document.getElementById('email').value;
        try {
            await persistenceReady;
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            await handlePostLogin(cred.user);
        } catch (err) {
            showError(err.code === 'auth/email-already-in-use'
                ? 'Cet email est déjà utilisé.'
                : err.message);
        }
    });
}

// ── LOGIN ──
const loginForm = document.getElementById('login-form');
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideError();

        const email    = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        try {
            await persistenceReady;
            const cred = await signInWithEmailAndPassword(auth, email, password);
            await handlePostLogin(cred.user);
        } catch (err) {
            if (err && err.code === 'auth/invalid-credential') {
                showError('Email ou mot de passe incorrect.');
            } else {
                showError(err.message || 'Impossible de se connecter pour le moment.');
            }
        }
    });
}

// ── GOOGLE ──
// signInWithRedirect() est appelé directement dans le clic (synchrone),
// donc jamais bloqué par le navigateur.
if (googleBtn) {
    googleBtn.addEventListener('click', async () => {
        hideError();
        const termsCheckbox = document.getElementById('policy');
        if (termsCheckbox && !termsCheckbox.checked) {
            showError('Veuillez accepter les Conditions d’utilisation avant de créer votre compte.');
            termsCheckbox.focus();
            return;
        }
        setGoogleBtnLoading(true);
        try {
            await signInWithRedirect(auth, provider);
        } catch (err) {
            setGoogleBtnLoading(false);
            showGoogleError(err);
        }
    });
}
