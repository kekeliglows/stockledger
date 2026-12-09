(function () {
    const key = 'stockledger:privacy-preferences:v1';
    const hasPreference = (() => {
        try {
            const preference = localStorage.getItem(key);
            return preference === 'accepted'
                || preference === 'refused'
                || preference === 'necessary-only';
        } catch (error) {
            console.error('Impossible de lire la préférence de confidentialité.', error);
            return false;
        }
    })();

    const panel = document.createElement('section');
    panel.className = 'privacy-consent';
    panel.id = 'privacy-consent-panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-labelledby', 'privacy-consent-title');
    panel.hidden = hasPreference;
    panel.innerHTML = `
        <div class="privacy-consent-copy">
            <h2 id="privacy-consent-title">Votre choix pour les cookies</h2>
            <p>Vous pouvez accepter ou refuser les cookies facultatifs. Les stockages nécessaires à la connexion et aux ventes hors ligne restent actifs dans tous les cas. Aucun outil d’analyse ou de publicité n’est actuellement activé.
                <a href="${new URL('policy.html', document.currentScript.src).href}">Confidentialité</a> ·
                <a href="${new URL('cookies.html', document.currentScript.src).href}">Cookies et stockage</a>.
            </p>
        </div>
        <div class="privacy-consent-actions">
            <button type="button" class="privacy-consent-refuse">Refuser</button>
            <button type="button" class="privacy-consent-accept">Accepter</button>
        </div>
        <p class="privacy-consent-error" role="status" aria-live="polite" hidden></p>
    `;

    document.body.append(panel);

    const errorMessage = panel.querySelector('.privacy-consent-error');
    const openButton = document.querySelector('[data-open-privacy-preferences]');

    if (openButton) {
        openButton.addEventListener('click', () => {
            panel.hidden = false;
            errorMessage.hidden = true;
            panel.querySelector('.privacy-consent-refuse').focus();
        });
    }

    function savePreference(preference) {
        try {
            localStorage.setItem(key, preference);
            panel.hidden = true;
            if (openButton) openButton.focus();
        } catch (error) {
            console.error('Impossible d’enregistrer la préférence de confidentialité.', error);
            errorMessage.textContent = 'Votre choix n’a pas pu être mémorisé. Le panneau restera affiché.';
            errorMessage.hidden = false;
        }
    }

    panel.querySelector('.privacy-consent-refuse')
        .addEventListener('click', () => savePreference('refused'));
    panel.querySelector('.privacy-consent-accept')
        .addEventListener('click', () => savePreference('accepted'));
})();
