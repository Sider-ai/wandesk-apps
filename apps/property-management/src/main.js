import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import './styles/rentals.css';
import './styles/leases.css';
import './styles/leasing.css';
import './styles/accounting.css';
import './styles/maintenance.css';
import './styles/workspace.css';
import './styles/reports.css';
import './styles/print.css';

import { h, mount } from './ui/dom.js';
import { initTheme } from './ui/theme.js';
import { toast } from './ui/toast.js';
import { app } from './app.js';
import { createStore } from './core/store.js';
import { createMemoryBackend, createWandeskBackend } from './core/backend.js';
import { createIdbCache } from './core/cache.js';
import { setMoneyDefaults } from './core/money.js';
import { today } from './core/dates.js';
import * as platform from './platform.js';
import { buildShell } from './ui/shell.js';
import { startViews } from './ui/viewhost.js';
import { maybeOnboard } from './views/onboarding.js';
import { startBookkeeping as startPosting } from './bookkeeping.js';

const root = document.getElementById('app');

initTheme();
boot();

async function boot() {
  mount(root, h('div.boot', { role: 'status', 'aria-label': 'Loading' }, h('img', { src: './icons/icon-192.png', alt: '' })));
  app.env = platform.wandeskEnv();
  if (new URLSearchParams(location.search).has('demo')) {
    await startDemo();
    return;
  }
  let user = await platform.getUser().catch(() => null);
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
      properties: (store.state?.properties || []).slice(0, 50),
      tenants: (store.state?.tenants || []).slice(0, 50),
      leases: (store.state?.leases || []).slice(0, 50),
      maintenance: (store.state?.maintenance || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
  if (user.uuid) platform.fetchProfilePicture(user.username).then((url) => {
    if (url && url !== app.avatarUrl) {
      app.avatarUrl = url;
      shell?.updateAccount();
    }
  });
  // Pick up changes from other devices and teammates when coming back to the tab.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && store.sync());
  window.addEventListener('online', () => store.sync());
  setInterval(() => document.visibilityState === 'visible' && store.sync(), 120000);
  maybeOnboard();
}

async function startDemo() {
  app.demo = true;
  const { buildSampleData } = await import('./core/sample.js');
  const store = createStore({ backend: createMemoryBackend(buildSampleData(today())) });
  app.store = store;
  await store.init();
  startApp();
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      properties: (store.state?.properties || []).slice(0, 50),
      tenants: (store.state?.tenants || []).slice(0, 50),
      leases: (store.state?.leases || []).slice(0, 50),
      maintenance: (store.state?.maintenance || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
}

let shell = null;
function startApp() {
  if (import.meta.env.DEV) globalThis.__propertyMgmt = app; // debugging and browser tests
  shell = buildShell();
  mount(root, shell.root);
  startViews(shell.main);
  startBookkeeping();
}

function startBookkeeping() {
  startPosting(app.store, {
    today: () => app.today(),
    onPosted: (n) => app.demo || toast(`Posted ${n} recurring ${n === 1 ? 'charge' : 'charges'} that came due.`),
  });
}

function showError(message) {
  mount(root, h('div.boot', h('p', { role: 'alert' }, message),
    h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Try again')));
}
