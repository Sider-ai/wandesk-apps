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

const root = document.getElementById('app');

initTheme();
boot();

// Offline app shell (production builds only; dev reloads must stay fresh).
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

function loading(label = 'Loading') {
  mount(root, h('div.boot', { role: 'status', 'aria-label': label }, h('img', { src: './icons/icon.svg', alt: '' }), h('span.boot-bar')));
}

async function boot() {
  loading();
  app.env = platform.wandeskEnv();
  if (new URLSearchParams(location.search).has('demo')) {
    await startDemo();
    return;
  }
  let user = await platform.getUser().catch(() => null);
  user ??= { username: 'Wandesk' };
  app.user = user;
  app.avatarUrl = platform.cachedProfilePicture(user.username);

  // Which firm: the person's own, or one they joined as a member.
  const kv = globalThis.wandesk.kv;
  let ws = { current: 'own', own: {}, joined: [] };
  try {
    ws = await team.loadWorkspaces(kv);
  } catch (err) {
    console.warn('[legal] could not read workspaces', err);
    // Unknown, not empty: saving this list would drop the person's firms.
    ws.unverified = true;
  }
  const join = location.hash.startsWith('#/join') ? team.parseJoin(Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''))) : null;
  if (join && ws.unverified) {
    history.replaceState(null, '', location.pathname + location.search + '#/');
    setTimeout(() => toast('The invitation could not be opened because WanDesk did not answer. Open the link again in a moment.', { type: 'error', duration: 8000 }), 600);
  } else if (join) ws = await acceptInvite(kv, ws, join);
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
      clients: (store.state?.clients || []).slice(0, 50),
      matters: (store.state?.matters || []).slice(0, 50),
      tasks: (store.state?.tasks || []).slice(0, 50),
      timeEntries: (store.state?.timeEntries || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
  if (user.uuid) platform.fetchProfilePicture(user.username).then((url) => {
    if (url && url !== app.avatarUrl) {
      app.avatarUrl = url;
      shell?.updateAccount();
    }
  });
  // Pick up changes from other devices and colleagues when returning to the tab.
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && store.sync());
  window.addEventListener('online', () => store.sync());
  setInterval(() => document.visibilityState === 'visible' && store.sync(), app.team ? 45000 : 120000);
  if (app.team?.role === 'owner') team.updateWorkerIfNeeded(ws.own);
  else if (joined)
    team.refreshJoined(kv, ws, workerUrl).then((next) => {
      const entry = next?.joined.find((j) => j.url === workerUrl);
      if (!entry || app.team?.url !== workerUrl) return;
      app.workspaces = next;
      app.team = { ...app.team, role: entry.role, business: entry.business };
    });
  // Every refused request reports the removal; act on it once at a time.
  let leaving = false;
  window.addEventListener('legal:removed', () => {
    if (leaving || !app.team || app.team.role === 'owner') return;
    leaving = true;
    toast('You no longer have access to this firm. Switching back to your own.', { type: 'error', duration: 8000 });
    setTimeout(
      () =>
        team.leaveWorkspace(app.team.url, { removed: true }).catch((err) => {
          console.warn('[legal] could not leave the firm', err);
          // The next refused request tries again.
          leaving = false;
          toast('Could not switch back to your own firm. Check your connection; it will be tried again.', { type: 'error', duration: 8000 });
        }),
      2500,
    );
  });
  if (!app.team || app.team.role === 'owner') import('./views/onboarding.js').then((m) => m.maybeOnboard());
}

/** Join a firm from an invitation link, then continue booting into it. */
async function acceptInvite(kv, ws, { url, token }) {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  if (ws.own?.url === url) return { ...ws, current: 'own' };
  // Joining sends your WanDesk session to that firm's server, so ask first.
  // A firm already on the list is joined again without asking: the person
  // may have been removed and invited back since they last opened it.
  if (!ws.joined.some((j) => j.url === url)) {
    const host = new URL(url).hostname;
    const ok = await confirmDialog({
      title: 'Join a firm?',
      message: `You opened an invitation to a firm whose server is ${host}. While you work in that firm, its server acts with your WanDesk sign-in, so its owner could reach what this app keeps in your Wandesk account, including your own firm. What you add there is stored in their account. Only accept invitations from people you trust.`,
      confirmLabel: 'Join firm',
    });
    if (!ok) return ws;
  }
  try {
    const res = await team.call(url, 'join', { token });
    const entry = { url, business: res.business || 'Shared firm', role: res.role };
    const next = { ...ws, joined: [...ws.joined.filter((j) => j.url !== url), entry], current: url };
    await team.saveWorkspaces(kv, next);
    setTimeout(() => toast(res.already ? `You are already a member of ${entry.business}.` : `Welcome to ${entry.business}. You joined as ${res.role === 'admin' ? 'an admin' : 'a member'}.`), 600);
    return next;
  } catch (err) {
    // Already on the list (an old link opened again, or no connection): just open that firm.
    if (ws.joined.some((j) => j.url === url)) return { ...ws, current: url };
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
  setMoneyDefaults({ currency: store.state.settings.currency });
  startApp();
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      clients: (store.state?.clients || []).slice(0, 50),
      matters: (store.state?.matters || []).slice(0, 50),
      tasks: (store.state?.tasks || []).slice(0, 50),
      timeEntries: (store.state?.timeEntries || []).slice(0, 50),
    }),
    getState: () => store.state,
  });
}

let shell = null;
function startApp() {
  if (import.meta.env.DEV) globalThis.__legal = app; // debugging and browser tests
  shell = buildShell();
  mount(root, shell.root);
  startViews(shell.main);
}
