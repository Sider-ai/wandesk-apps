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
import { confirmDialog } from './ui/dialog.js';
import { app } from './app.js';
import { createStore } from './core/store.js';
import { createMemoryBackend, createWandeskBackend } from './core/backend.js';
import { createIdbCache } from './core/cache.js';
import { setMoneyDefaults } from './core/money.js';
import { today } from './core/dates.js';
import * as platform from './platform.js';
import * as team from './team.js';
import { buildShell } from './ui/shell.js';
import { startViews } from './ui/viewhost.js';
import { showAlphaNotice } from './ui/alpha.js';
import { maybeOnboard } from './views/onboarding.js';
import { startBookkeeping as startPosting } from './bookkeeping.js';

const root = document.getElementById('app');

initTheme();
boot();

// Offline app shell (production builds only; dev reloads must stay fresh).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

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

  // Which business: the person's own, or one they joined as a team member.
  const kv = globalThis.wandesk.kv;
  let ws;
  try {
    ws = await team.loadWorkspaces(kv);
  } catch (err) {
    console.error('[property-management] could not read workspaces', err);
    showError('We could not load your companies from your Wandesk account. Check your connection and try again.');
    return;
  }
  const join = location.hash.startsWith('#/join') ? team.parseJoin(Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''))) : null;
  if (join) ws = await acceptInvite(kv, ws, join);
  app.workspaces = ws;

  const workerUrl = team.activeWorker(ws);
  const joined = ws.joined.find((j) => j.url === workerUrl);
  app.team = workerUrl ? { url: workerUrl, role: joined ? joined.role : 'owner', business: joined?.business || '' } : null;
  const store = createStore({
    backend: workerUrl ? team.createWorkerBackend(workerUrl) : createWandeskBackend(globalThis.wandesk),
    cache: user.uuid && createIdbCache(`user:${user.uuid}${workerUrl ? `:team:${workerUrl}` : ''}`),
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
  setInterval(() => document.visibilityState === 'visible' && store.sync(), app.team ? 45000 : 120000);
  if (app.team?.role === 'owner') team.updateWorkerIfNeeded(ws.own);
  window.addEventListener('propertymgmt:removed', () => {
    if (!app.team || app.team.role === 'owner') return;
    toast('You no longer have access to this company. Switching back to your own.', { type: 'error', duration: 8000 });
    setTimeout(() => team.leaveWorkspace(app.team.url), 2500);
  });
  if (!app.team || app.team.role === 'owner') maybeOnboard();
  // A member's role and the company name are saved when they join; pick up
  // any change the owner made since.
  if (joined) {
    team.refreshMembership(kv, ws, workerUrl).then((entry) => {
      if (entry && app.team?.url === workerUrl) Object.assign(app.team, { role: entry.role, business: entry.business });
    });
  }
}

/** Join a business from an invitation link, then continue booting into it. */
async function acceptInvite(kv, ws, { url, token }) {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  if (ws.own?.url === url) return { ...ws, current: 'own' };
  // A company already joined still gets the invitation (a member who was
  // removed and invited back); joining again is harmless for a member.
  if (!ws.joined.some((j) => j.url === url)) {
    // Joining sends your WanDesk session to that business's server, so ask first.
    const host = new URL(url).hostname;
    const ok = await confirmDialog({
      title: 'Join a company?',
      message: `You opened an invitation to a company whose team server is ${host}. Its owner will see your WanDesk username, and what you add there is stored in their account. While you work in it, their server acts with your WanDesk session, so a dishonest owner could use it to read this app's data in your own account or use up your WanDesk allowance. Only accept invitations from people you trust.`,
      confirmLabel: 'Join company',
    });
    if (!ok) return ws;
  }
  try {
    const res = await team.call(url, 'join', { token });
    const entry = { url, business: res.business || 'Team company', role: res.role };
    const joined = [...ws.joined.filter((j) => j.url !== url), entry];
    const next = { ...ws, joined, current: url };
    await team.saveWorkspaces(kv, next);
    setTimeout(() => toast(res.already ? `You are already a member of ${entry.business}.` : `Welcome to ${entry.business}. You joined as ${res.role === 'admin' ? 'an admin' : 'a team member'}.`), 600);
    return next;
  } catch (err) {
    setTimeout(() => toast(err.message || 'This invitation could not be used.', { type: 'error' }), 600);
    return ws;
  }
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
