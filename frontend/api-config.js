const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const PRODUCTION_API_BASE = '/api';

export const API_BASE = isLocalDevelopment
    ? 'http://127.0.0.1:8000/api'
    : PRODUCTION_API_BASE;

export function escapeHTML(value) {
    const element = document.createElement('span');
    element.textContent = value == null ? '' : String(value);
    return element.innerHTML;
}
