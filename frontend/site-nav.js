document.querySelectorAll('[data-mobile-menu-toggle]').forEach((button) => {
    const header = button.closest('.site-nav, .policy-header, .sidebar, .auth-public-menu');
    const menu = document.getElementById(button.getAttribute('aria-controls'));
    const icon = button.querySelector('i');
    if (!header || !menu || !icon) return;

    function setMenuOpen(isOpen) {
        header.classList.toggle('is-open', isOpen);
        button.setAttribute('aria-expanded', String(isOpen));
        button.setAttribute('aria-label', isOpen ? 'Fermer le menu' : 'Ouvrir le menu');
        icon.classList.toggle('fa-bars', !isOpen);
        icon.classList.toggle('fa-xmark', isOpen);
    }

    button.addEventListener('click', () => {
        setMenuOpen(button.getAttribute('aria-expanded') !== 'true');
    });

    menu.addEventListener('click', (event) => {
        if (event.target instanceof Element && event.target.closest('a')) setMenuOpen(false);
    });

    document.addEventListener('click', (event) => {
        if (event.target instanceof Node && !header.contains(event.target)) setMenuOpen(false);
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
            setMenuOpen(false);
            button.focus();
        }
    });
});
