export const USER_MENU_TAG = 'wandesk-user-menu';

/** Whether <wandesk-user-menu> stands in for the app's own account button. */
export function hasUserMenu() {
  return globalThis.wandesk?.env === 'web' && Boolean(globalThis.customElements?.get(USER_MENU_TAG));
}

export function userMenu({ onSessionChanged } = {}) {
  if (!hasUserMenu()) return null;
  const menu = document.createElement(USER_MENU_TAG);
  syncTheme(menu);
  menu.addEventListener('signin', () => onSessionChanged?.());
  menu.addEventListener('signout', () => onSessionChanged?.());
  return menu;
}

// The element and the app browser in it follow an explicit Light or Dark
// choice; left alone they follow the OS, as the app's System theme does.
function syncTheme(menu) {
  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') menu.setAttribute('theme', theme);
  else menu.removeAttribute('theme');
}

/** After the theme changed (see applyTheme): the element on screen follows. */
export function syncUserMenuTheme() {
  document.querySelectorAll(USER_MENU_TAG).forEach(syncTheme);
}
