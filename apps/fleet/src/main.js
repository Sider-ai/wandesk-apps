import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import './styles/print.css';

import { h, mount } from './ui/dom.js';
import { initTheme } from './ui/theme.js';
import { app } from './app.js';
import { createStore } from './core/store.js';
import { createMemoryBackend, createWandeskBackend } from './core/backend.js';
import { bucketOf } from './core/schema.js';
import { createIdbCache } from './core/cache.js';
import { setMoneyDefaults } from './core/money.js';
import { today } from './core/dates.js';
import * as platform from './platform.js';
import { buildShell } from './ui/shell.js';
import { startViews } from './ui/viewhost.js';

const root = document.getElementById('app');

initTheme();
boot();

function loading(label = 'Loading') {
  mount(root, h('div.boot', { role: 'status', 'aria-label': label }, h('img', { src: './icons/icon-192.png', alt: '' })));
}

async function boot() {
  loading();
  app.env = platform.wandeskEnv();
  if (new URLSearchParams(location.search).has('demo')) {
    await startDemo();
    return;
  }
  let user = await platform.getUser().catch(() => null);
  if (user?.uuid) keepUser(user);
  else if (!navigator.onLine) user = localUser();
  user ??= { username: 'Wandesk' };
  app.user = user;
  app.avatarUrl = platform.cachedProfilePicture(user.username);

  const store = createStore({
    backend: createWandeskBackend(globalThis.wandesk),
    cache: user.uuid && createIdbCache(`user:${user.uuid}`),
  });
  app.store = store;
  await store.init();
  setMoneyDefaults({ currency: store.state.settings.currency });
  store.subscribe((c) => c.has('settings') && setMoneyDefaults({ currency: store.state.settings.currency }));
  startApp();
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      vehicles: (store.state?.vehicles || []).slice(0, 50),
      drivers: (store.state?.drivers || []).slice(0, 50),
      maintenance: (store.state?.maintenance || []).slice(0, 50),
      fuel: (store.state?.fuel || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
  if (user.uuid) platform.fetchProfilePicture(user.username).then((url) => {
    if (url && url !== app.avatarUrl) {
      app.avatarUrl = url;
      shell?.updateAccount();
    }
  });
  const sync = () => {
    store.sync();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') return sync();
    // A phone may freeze or discard a hidden page before the cache timer
    // runs: keep unsent changes on the device now, and try to send them.
    store.persistCache();
    if (store.pendingCount() && store.state.online) store.flush();
  });
  window.addEventListener('online', sync);
  setInterval(() => document.visibilityState === 'visible' && sync(), 120000);
  import('./views/onboarding.js').then((m) => m.maybeOnboard());
}

// Who signed in last on this device, for opening offline.
const USER_KEY = 'fleet.user';
function keepUser(user) {
  try {
    if (user?.uuid) localStorage.setItem(USER_KEY, JSON.stringify({ username: user.username, uuid: user.uuid }));
  } catch {}
}
function localUser() {
  try {
    const u = JSON.parse(localStorage.getItem(USER_KEY) || 'null');
    return u?.uuid ? u : null;
  } catch {
    return null;
  }
}

async function startDemo() {
  app.demo = true;
  const { buildSampleData } = await import('./core/sample.js');
  const store = createStore({ backend: createMemoryBackend(buildSampleData(today()), { bucketOf }) });
  app.store = store;
  await store.init();
  startApp();
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      vehicles: (store.state?.vehicles || []).slice(0, 50),
      drivers: (store.state?.drivers || []).slice(0, 50),
      maintenance: (store.state?.maintenance || []).slice(0, 50),
      fuel: (store.state?.fuel || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
}

let shell = null;
function startApp() {
  if (import.meta.env.DEV) globalThis.__fleet = app; // debugging and browser tests
  shell = buildShell();
  mount(root, shell.root);
  startViews(shell.main);
}

function showError(message) {
  mount(root, h('div.boot', h('p', { role: 'alert' }, message),
    h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Try again')));
}
