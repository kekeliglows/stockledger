const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_BASE = isLocalDevelopment
    ? 'http://127.0.0.1:8000/api'
    : '/api';

export function escapeHTML(value) {
    const element = document.createElement('span');
    element.textContent = value == null ? '' : String(value);
    return element.innerHTML;
}
