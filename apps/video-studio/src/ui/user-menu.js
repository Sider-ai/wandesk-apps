import { h } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { menuButton } from './menu.js';

export const USER_MENU_TAG = 'wandesk-user-menu';

/** Whether <wandesk-user-menu> stands in for the account button. */
export function hasUserMenu() {
  return globalThis.wandesk?.env === 'web' && !!globalThis.customElements?.get(USER_MENU_TAG);
}

export function userMenu(account = {}) {
  if (!hasUserMenu()) return null;
  const menu = document.createElement(USER_MENU_TAG);
  syncTheme(menu);
  menu.addEventListener('signin', () => account.onSessionChange?.('signin'));
  menu.addEventListener('signout', () => account.onSessionChange?.('signout'));
  return menu;
}

/** Beside the element on the home screen: the account menu without the account. */
export function settingsButton(themeItems) {
  const btn = h('button.icon-btn.settings-btn', { type: 'button', 'aria-label': 'Settings', 'data-tip': 'Settings' }, icon('settings', 18));
  menuButton(btn, () => [{ heading: 'Theme' }, ...themeItems()], { align: 'end', label: 'Settings' });
  return btn;
}

// The element and the app browser in it follow an explicit Light or Dark
// choice; left alone they follow the OS, as the System theme does. applyTheme
// (prefs.js) does the same when the theme changes.
function syncTheme(menu) {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') menu.setAttribute('theme', theme);
  else menu.removeAttribute('theme');
}
