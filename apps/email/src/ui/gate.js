import { el, clear } from './dom.js';
import { icon } from './icons.js';
import { loadingPlaceholder } from './loading.js';

/** Full-screen states shown before the inbox: loading and errors. */

const screen = (root, ...children) => {
  // The inbox puts its unread count in the title; a screen without an inbox
  // behind it must not keep it.
  document.title = 'WanDesk Mail';
  clear(root).append(el('div.gate', {}, el('div.gate-inner', {}, ...children)));
};

export function renderLoading(root, label = 'Loading your inbox') {
  // Startup can advance from the SDK wait to an account check while the
  // placeholder is already visible. Keep it mounted so its reveal delay
  // does not restart and briefly blank the screen between those steps.
  const pending = root.querySelector('.loading-boot');
  if (pending) {
    pending.setAttribute('aria-label', label);
    const spoken = pending.querySelector('.sr-only');
    if (spoken) spoken.textContent = label;
    return;
  }
  screen(root,
    loadingPlaceholder('boot', label),
  );
}

export function renderError(root, message, onRetry) {
  screen(root,
    el('div.brand-mark.danger', { html: icon('alert', 30, 1.6) }),
    el('h1.gate-title', {}, 'Something went wrong'),
    // Said as well as shown: the loading status this replaces was the only
    // live region on the page, and the failure arrived in silence.
    el('p.gate-tagline', { role: 'alert' }, message),
    onRetry && el('button.btn.btn-primary', { type: 'button', onclick: onRetry }, 'Try again'),
  );
}
