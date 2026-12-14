import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import './styles/print.css';

import { h, mount } from './ui/dom.js';
import { initTheme } from './ui/theme.js';
import { toast } from './ui/toast.js';
import { confirmDialog } from './ui/dialog.js';
import { app, reloadApp } from './app.js';
import { createStore } from './core/store.js';
import { createMemoryBackend, createWandeskBackend } from './core/backend.js';
import { bucketOf } from './core/schema.js';
import { createIdbCache } from './core/cache.js';
import { setMoneyDefaults } from './core/money.js';
import { today } from './core/dates.js';
import * as platform from './platform.js';
import * as team from './team.js';
import { buildShell } from './ui/shell.js';
import { startViews } from './ui/viewhost.js';
import { showAlphaNotice } from './ui/alpha.js';

const root = document.getElementById('app');

initTheme();
boot();

// Offline app shell (production builds only; dev reloads must stay fresh).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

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

  // Which fleet: the person's own, or one they joined as a team member.
  const kv = globalThis.wandesk.kv;
  let ws;
  try {
    ws = await team.loadWorkspaces(kv);
  } catch (err) {
    // Guessing "your own fleet" here could open the wrong one.
    console.error('[fleet] could not read workspaces', err);
    showError('We could not load your fleets from Wandesk. Check your connection and try again.');
    return;
  }
  const join = location.hash.startsWith('#/join') ? team.parseJoin(Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''))) : null;
  if (join) ws = await acceptInvite(kv, ws, join);
  else if (location.hash.startsWith('#/join')) history.replaceState(null, '', location.pathname + location.search + '#/');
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
  // Pick up changes from other devices and teammates when coming back to the tab.
  // In their own storage, an owner may have turned on team access from
  // another device meanwhile: check along with every sync.
  const sync = () => {
    store.sync();
    if (!app.team) {
      team.checkTeamTurnedOn(kv, store).then((on) => {
        if (!on) return;
        toast('Team access was turned on from another device. Switching over...', { type: 'info' });
        setTimeout(reloadApp, 1500);
      });
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') return sync();
    // A phone may freeze or discard a hidden page before the cache timer
    // runs: keep unsent changes on the device now, and try to send them.
    store.persistCache();
    if (store.pendingCount() && store.state.online) store.flush();
  });
  window.addEventListener('online', sync);
  setInterval(() => document.visibilityState === 'visible' && sync(), app.team ? 45000 : 120000);
  if (app.team?.role === 'owner') team.updateWorkerIfNeeded(ws.own);
  // Roles change (the owner makes someone an admin): pick up the current
  // one, and start again so every screen shows what the new role allows.
  if (joined) team.refreshMembership(kv, workerUrl).then((changed) => changed && reloadApp());
  let removed = false;
  window.addEventListener('fleet:removed', () => {
    // Every refused request reports it; say so and switch back only once.
    if (!app.team || app.team.role === 'owner' || removed) return;
    removed = true;
    toast('You no longer have access to this fleet. Switching back to your own.', { type: 'error', duration: 8000 });
    setTimeout(() => team.leaveWorkspace(app.team.url), 2500);
  });
  if (!app.team || app.team.role === 'owner') import('./views/onboarding.js').then((m) => m.maybeOnboard());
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

/** Join a fleet from an invitation link, then continue booting into it. */
async function acceptInvite(kv, ws, { url, token }) {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  if (ws.own?.url === url) return { ...ws, current: 'own' };
  if (ws.joined.some((j) => j.url === url)) {
    // Already in the list: use the link anyway (no need to ask again). A
    // current member just gets their role back; someone removed since is
    // let back in by this new link instead of being bounced out.
    try {
      const res = await team.call(url, 'join', { token });
      const next = { ...ws, joined: ws.joined.map((j) => (j.url === url ? { ...j, role: res.role || j.role, business: res.business || j.business } : j)), current: url };
      await team.saveWorkspaces(kv, next);
      return next;
    } catch {
      return { ...ws, current: url };
    }
  }
  // Joining sends your WanDesk session to that fleet's server, so ask first.
  const host = new URL(url).hostname;
  const ok = await confirmDialog({
    title: 'Join a fleet?',
    message: `You opened an invitation to a fleet whose team server is ${host}. Joining lets its owner see your WanDesk username, and what you add there is stored in their account. Only accept invitations from people you know.`,
    confirmLabel: 'Join fleet',
  });
  if (!ok) return ws;
  try {
    const res = await team.call(url, 'join', { token });
    const entry = { url, business: res.business || 'Shared fleet', role: res.role };
    const joined = [...ws.joined.filter((j) => j.url !== url), entry];
    const next = { ...ws, joined, current: url };
    await team.saveWorkspaces(kv, next);
    const as = res.role === 'admin' ? 'an admin' : res.role === 'driver' ? 'a driver' : 'a member';
    setTimeout(() => toast(res.already ? `You are already a member of ${entry.business}.` : `Welcome to ${entry.business}. You joined as ${as}.`), 600);
    return next;
  } catch (err) {
    setTimeout(() => toast(err.message || 'This invitation could not be used.', { type: 'error' }), 600);
    return ws;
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
