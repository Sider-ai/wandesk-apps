/**
 * Entry point: apply the theme, connect to Wandesk (sign-in state, profile
 * picture, launch items), build the app and register feature modules.
 */
import './styles/index.css';
import { createCommands } from './commands.js';
import { Prefs } from './prefs.js';
import { App } from './app.js';
import { applyTheme } from './theme.js';
import { installFeatures } from './features.js';
import { recent } from './features/files/recent.js';
import { assistantApi } from './assistant.js';

const prefs = new Prefs();
applyTheme(prefs.get('theme'));

function waitForWandesk(timeout = 5000) {
  return new Promise((resolve) => {
    if (typeof window.wandesk !== 'undefined') return resolve(window.wandesk);
    const t0 = performance.now();
    const tick = () => {
      if (typeof window.wandesk !== 'undefined') resolve(window.wandesk);
      else if (performance.now() - t0 > timeout) resolve(null);
      else setTimeout(tick, 50);
    };
    tick();
  });
}

async function profile(wandesk) {
  try {
    const user = await wandesk.auth.getUser();
    let picture = null;
    try {
      picture = await wandesk.auth.getProfilePicture();
    } catch {
      picture = null;
    }
    return { user, picture };
  } catch {
    return { user: null, picture: null };
  }
}

async function boot() {
  const root = document.getElementById('app');
  const wandesk = await waitForWandesk();
  await recent.load();
  const env = wandesk?.env || 'web';
  // In a browser tab the Wandesk desktop opened, the session is handed over a moment after load:
  // wait for it (briefly), so the app starts signed in and the file it was opened with can be read.
  if (typeof wandesk?.openerLaunch_?.then === 'function') {
    await Promise.race([Promise.resolve(wandesk.openerLaunch_).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }
  let user = null;
  let picture = null;
  if (wandesk) ({ user, picture } = await profile(wandesk));

  const app = new App(root, {
    prefs,
    env,
    user,
    picture,
    onSessionChange: wandesk
      ? async () => {
          const p = await profile(wandesk);
          app.setUser(p.user, p.picture);
        }
      : null,
  });
  app.wandesk = wandesk;
  installFeatures(app);
  app.start();
  window.addEventListener('themechange', () => {
    for (const v of app.views.values()) v.refreshColors();
    app.rulers?.refresh();
  });
  app.emit('ready');
  if (!app.editors.length && app.prefs.get('showStartScreen') !== false) app.showHome();
  if (import.meta.env.DEV) window.vs = app;

  const api = assistantApi(app);
  window.wandesk?.app?.expose?.({ ...api, ...createCommands(api) });
}

boot();
