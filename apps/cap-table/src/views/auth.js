import { el } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import landingHTML from './landing.html?raw';

export const LOGO_HTML = `<img src="./icon-192.png" width="72" height="72" alt="" />`;

/** Public introduction, also enhanced while the SDK resolves the session. */
export function authView({ onSignedIn, signal }) {
  const view = document.getElementById('landing-top') || el('div.landing', { id: 'landing-top', html: landingHTML });
  view.dataset.ready = 'true';
  for (const slot of view.querySelectorAll('[data-icon]')) {
    slot.innerHTML = icon(slot.dataset.icon, 20, 1.7);
  }
  const buttons = [...view.querySelectorAll('[data-sign-in]')];
  buttons.forEach((button) => { button.disabled = false; });
  const status = view.querySelector('[role="status"]');
  let pending = false;

  view.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-sign-in]');
    if (!button || pending) return;
    if (!globalThis.wandesk?.auth?.signIn) {
      status.textContent = 'Couldn’t connect to Wandesk. Check your connection, then reload this page to sign in.';
      status.focus();
      return;
    }
    pending = true;
    buttons.forEach((cta) => { cta.disabled = true; });
    status.textContent = 'Finish signing in in the WanDesk window…';
    try {
      await wandesk.auth.signIn();
      await onSignedIn();
    } catch {
      status.textContent = 'Sign-in wasn’t completed. Please try again and allow the WanDesk sign-in window if prompted.';
      status.focus();
    } finally {
      pending = false;
      buttons.forEach((cta) => { cta.disabled = false; });
    }
  }, signal ? { signal } : undefined);
  return view;
}
