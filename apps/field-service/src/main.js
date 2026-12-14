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
    // Guessing "your own business" here could open the wrong one.
    console.error('[field-service] could not read workspaces', err);
    showError('We could not load your businesses from Wandesk. Check your connection and try again.');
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
      customers: (store.state?.customers || []).slice(0, 50),
      jobs: (store.state?.jobs || []).slice(0, 50),
      technicians: (store.state?.technicians || []).slice(0, 30),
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
  // In their own storage, an owner may have turned on team sign-in from
  // another device meanwhile: check along with every sync.
  const sync = () => (store.sync(), app.team || checkTeamTurnedOn(kv, store));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && sync());
  window.addEventListener('online', sync);
  setInterval(() => document.visibilityState === 'visible' && sync(), app.team ? 45000 : 120000);
  if (app.team?.role === 'owner') team.updateWorkerIfNeeded(ws.own);
  // Roles change (the owner makes someone an admin): pick up the current one.
  if (joined) refreshMembership(kv, workerUrl);
  let removed = false;
  window.addEventListener('fieldservice:removed', () => {
    // Every request refused from here on reports it again; act once.
    if (!app.team || app.team.role === 'owner' || removed) return;
    removed = true;
    toast('You no longer have access to this business. Switching back to your own.', { type: 'error', duration: 8000 });
    setTimeout(() => team.leaveWorkspace(app.team.url), 2500);
  });
  if (!app.team || app.team.role === 'owner') maybeOnboard();
}

let switchingToTeam = false;
async function checkTeamTurnedOn(kv, store) {
  if (switchingToTeam) return;
  let ws;
  try {
    ws = await team.loadWorkspaces(kv);
  } catch {
    return;
  }
  if (!ws.own?.url || app.workspaces.own?.url) return;
  switchingToTeam = true;
  // Changes made here since then went to storage the team no longer reads.
  try {
    await team.carryOverToTeam(store, team.createWorkerBackend(ws.own.url), ws.own.enabledAt);
  } catch (err) {
    // Switching now would strand them in storage nobody reads; keep
    // working here and try again with the next sync.
    console.warn('[field-service] could not bring changes over to the team server', err);
    switchingToTeam = false;
    return;
  }
  toast('Team sign-in was turned on from another device. Switching over...', { type: 'info' });
  setTimeout(() => location.reload(), 1500);
}

async function refreshMembership(kv, url) {
  try {
    const me = await team.call(url, 'whoami');
    const cur = app.workspaces.joined.find((j) => j.url === url);
    if (!cur || !me?.role || (me.role === cur.role && (!me.business || me.business === cur.business))) return;
    const entry = { ...cur, role: me.role, business: me.business || cur.business };
    app.workspaces = { ...app.workspaces, joined: app.workspaces.joined.map((j) => (j.url === url ? entry : j)) };
    app.team = { ...app.team, role: entry.role, business: entry.business };
    await team.saveWorkspaces(kv, app.workspaces);
  } catch {
    // Offline, or removed (handled by the fieldservice:removed event).
  }
}

/** Join a business from an invitation link, then continue booting into it. */
async function acceptInvite(kv, ws, { url, token }) {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  if (ws.own?.url === url) return { ...ws, current: 'own' };
  const known = ws.joined.find((j) => j.url === url);
  if (known) {
    // Already in the list: join anyway (no need to ask again). A current
    // member just gets their role back; someone removed since is let back
    // in by this new link instead of being bounced out.
    try {
      const res = await team.call(url, 'join', { token });
      const next = { ...ws, joined: ws.joined.map((j) => (j.url === url ? { ...j, role: res.role || j.role, business: res.business || j.business } : j)), current: url };
      await team.saveWorkspaces(kv, next);
      return next;
    } catch {
      return { ...ws, current: url };
    }
  }
  // Joining sends your WanDesk session to that business's server, so ask first.
  const host = new URL(url).hostname;
  const ok = await confirmDialog({
    title: 'Join a business?',
    message: `You opened an invitation to a business whose team server is ${host}. While you work in it, that server receives your WanDesk sign-in with every request, and what you add there is stored in its owner's account. Only accept invitations from people you know and trust.`,
    confirmLabel: 'Join business',
  });
  if (!ok) return ws;
  try {
    const res = await team.call(url, 'join', { token });
    const entry = { url, business: res.business || 'Team business', role: res.role };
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
      customers: (store.state?.customers || []).slice(0, 50),
      jobs: (store.state?.jobs || []).slice(0, 50),
      technicians: (store.state?.technicians || []).slice(0, 30),
    }),
    getState: () => store.state,
  });
}

let shell = null;
function startApp() {
  if (import.meta.env.DEV) globalThis.__fieldService = app; // debugging and browser tests
  shell = buildShell();
  mount(root, shell.root);
  startViews(shell.main);
}

function showError(message) {
  mount(root, h('div.boot', h('p', { role: 'alert' }, message),
    h('button.btn.primary', { type: 'button', onClick: () => location.reload() }, 'Try again')));
}
