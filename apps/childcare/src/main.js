import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import './styles/chart.css';
import './styles/print.css';

import { h, mount } from './ui/dom.js';
import { initTheme } from './ui/theme.js';
import { app, restoreKioskLock } from './app.js';
import { createStore } from './core/store.js';
import { createMemoryBackend, createWandeskBackend } from './core/backend.js';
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
  const q = new URLSearchParams(location.search);
  if (q.has('demo')) {
    await startDemo(q.get('demo') === 'family' ? 'family' : 'director');
    return;
  }
  let user = await platform.getUser().catch(() => null);
  if (user?.uuid) platform.rememberUser(user);
  else if (!navigator.onLine) user = await platform.lastUser();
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
  // A tablet left in kiosk mode opens as the kiosk, whatever the address.
  if (restoreKioskLock()) history.replaceState(null, '', `${location.pathname}${location.search}#/kiosk`);
  startApp();
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      children: (store.state?.children || []).slice(0, 50),
      rooms: (store.state?.rooms || []).slice(0, 30),
      staff: (store.state?.staff || []).slice(0, 30),
      attendance: (store.state?.attendance || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
  if (user.uuid) platform.fetchProfilePicture(user.username).then((url) => {
    if (url && url !== app.avatarUrl) {
      app.avatarUrl = url;
      shell?.updateAccount();
    }
  });
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    store.sync();
  });
  window.addEventListener('online', () => store.sync());
  // Hiding the page may be the last chance before the browser freezes or
  // closes it: send unsaved changes and keep them in the offline cache now.
  const hidden = () => {
    store.persist();
    if (store.pendingCount()) store.flush();
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && hidden());
  window.addEventListener('pagehide', hidden);
  setInterval(() => document.visibilityState === 'visible' && store.sync(), 120000);
  if (!app.kioskLock) import('./views/onboarding.js').then((m) => m.maybeOnboard());
}

async function startDemo(as = 'director') {
  app.demo = true;
  app.demoRole = as;
  const [{ buildSampleData }, files] = await Promise.all([import('./core/sample.js'), import('./files.js')]);
  const sample = buildSampleData(today());
  for (const f of sample.files) files.putDemoFile(f.path, new Blob([f.svg], { type: 'image/svg+xml' }));
  if (as === 'family') app.me = { guardianId: sample.demoFamily.guardianId, staffId: null, studentIds: sample.demoFamily.studentIds };
  else app.me = { guardianId: null, staffId: 'staff-1', studentIds: null };
  const store = createStore({ backend: createMemoryBackend({ settings: sample.settings, collections: sample.collections }) });
  app.store = store;
  await store.init();
  startApp();
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      children: (store.state?.children || []).slice(0, 50),
      rooms: (store.state?.rooms || []).slice(0, 30),
      staff: (store.state?.staff || []).slice(0, 30),
      attendance: (store.state?.attendance || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
}

let shell = null;
function startApp() {
  if (import.meta.env.DEV) globalThis.__childcare = app; // debugging and browser tests
  shell = buildShell();
  mount(root, shell.root);
  startViews(shell.main);
}
