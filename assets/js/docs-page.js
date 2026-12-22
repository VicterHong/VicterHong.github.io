import { initCookieConsent } from './cookies.js';

// footer.js replaces the placeholder. Attach the preferences control only
// after the final footer exists so it cannot float over a line of text.
window.addEventListener('DOMContentLoaded', () => initCookieConsent(), { once: true });
