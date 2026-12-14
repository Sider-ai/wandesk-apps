import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import './styles/chart.css';
import './styles/print.css';

import { h, mount } from './ui/dom.js';
import { initTheme } from './ui/theme.js';
import { toast } from './ui/toast.js';
import { confirmDialog } from './ui/dialog.js';
import { app, restoreKioskLock } from './app.js';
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

  // Which school: the person's own, or one they joined as staff or family.
  const kv = globalThis.wandesk.kv;
  let ws = { current: 'own', own: {}, joined: [] };
  try {
    ws = await team.loadWorkspaces(kv);
    platform.rememberWorkspaces(user.uuid, ws);
  } catch (err) {
    console.warn('[childcare] could not read workspaces', err);
    // Not the person's own empty school: the list they had last time.
    const last = platform.cachedWorkspaces(user.uuid);
    if (last) {
      const trusted = (o) => o && team.isTrustedWorkerUrl(o.url);
      ws = { current: typeof last.current === 'string' ? last.current : 'own', own: trusted(last.own) ? last.own : {}, joined: Array.isArray(last.joined) ? last.joined.filter(trusted) : [] };
    }
  }
  const join = location.hash.startsWith('#/join') ? team.parseJoin(Object.fromEntries(new URLSearchParams(location.hash.split('?')[1] || ''))) : null;
  if (join) ws = await acceptInvite(kv, ws, join);
  app.workspaces = ws;

  const workerUrl = team.activeWorker(ws);
  const joined = ws.joined.find((j) => j.url === workerUrl);
  app.team = workerUrl ? { url: workerUrl, role: joined ? joined.role : 'owner', school: joined?.school || '' } : null;
  let accessChanged = false;
  if (joined) {
    // Who am I at this school: which family or staff profile.
    try {
      accessChanged = await refreshMe(kv, workerUrl);
    } catch (err) {
      if (err.code === 'not_a_member') {
        toast('You no longer have access to that school. Switching back to your own.', { type: 'error', duration: 8000 });
        await team.leaveWorkspace(workerUrl);
        return;
      }
      // Offline: carry on with what the cache knows.
      app.me = joined.me || app.me;
    }
  }
  const store = createStore({
    backend: workerUrl ? team.createWorkerBackend(workerUrl) : createWandeskBackend(globalThis.wandesk),
    cache: user.uuid && createIdbCache(`user:${user.uuid}${workerUrl ? `:team:${workerUrl}` : ''}`),
  });
  app.store = store;
  await store.init();
  // What this person may see changed (a child linked or unlinked, a new
  // role): versions alone would not reveal it, so read everything again.
  if (accessChanged) store.sync({ force: true });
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
  // Pick up changes from other devices, staff, and families when coming back to the tab.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    if (joined && (await refreshMe(kv, workerUrl).catch(() => false))) store.sync({ force: true });
    else store.sync();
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
  setInterval(() => document.visibilityState === 'visible' && store.sync(), app.team ? 30000 : 120000);
  if (app.team?.role === 'owner') team.updateWorkerIfNeeded(ws.own);
  window.addEventListener('childcare:removed', () => {
    if (!app.team || app.team.role === 'owner') return;
    toast('You no longer have access to this school. Switching back to your own.', { type: 'error', duration: 8000 });
    setTimeout(() => team.leaveWorkspace(app.team.url), 2500);
  });
  if (!app.kioskLock && (!app.team || app.team.role === 'owner')) import('./views/onboarding.js').then((m) => m.maybeOnboard());
}

/**
 * Ask the school server who this person is there (role, family or staff
 * profile, children) and remember it for offline starts. Resolves true when
 * it differs from what was known before.
 */
async function refreshMe(kv, url) {
  const me = await team.call(url, 'whoami');
  const ws = app.workspaces || (await team.loadWorkspaces(kv));
  const entry = ws.joined.find((j) => j.url === url) || {};
  const next = { guardianId: me.guardianId || null, staffId: me.staffId || null, studentIds: me.studentIds || null };
  const before = JSON.stringify({ role: entry.role, me: entry.me || null });
  const after = JSON.stringify({ role: me.role, me: next });
  app.team.role = me.role || app.team.role;
  app.me = next;
  if (before !== after || me.school !== entry.school) {
    const updated = { ...ws, joined: ws.joined.map((j) => (j.url === url ? { ...j, role: me.role, school: me.school || j.school, me: next } : j)) };
    app.workspaces = updated;
    team.saveWorkspaces(kv, updated).catch(() => {});
  }
  return Boolean(entry.me) && before !== after;
}

/** Join a school from an invitation link, then continue booting into it. */
async function acceptInvite(kv, ws, { url, token }) {
  history.replaceState(null, '', location.pathname + location.search + '#/');
  if (ws.own?.url === url) return { ...ws, current: 'own' };
  // A school already in the list still gets the new token: it is how a
  // member who was removed comes back.
  const listed = ws.joined.some((j) => j.url === url);
  if (!listed) {
    // Joining sends your WanDesk session to that school's server, so ask first.
    const host = new URL(url).hostname;
    const ok = await confirmDialog({
      title: 'Join a school?',
      message: `You opened an invitation from a school whose server is ${host}. Joining lets the school see your WanDesk username, and what you add there is stored in the school's account. Only accept invitations you were expecting.`,
      confirmLabel: 'Join school',
    });
    if (!ok) return ws;
  }
  try {
    const res = await team.call(url, 'join', { token });
    const entry = { url, school: res.school || 'School', role: res.role };
    const joined = [...ws.joined.filter((j) => j.url !== url), entry];
    const next = { ...ws, joined, current: url };
    await team.saveWorkspaces(kv, next);
    const as = res.role === 'parent' ? 'a family member' : res.role === 'admin' ? 'an admin' : 'staff';
    setTimeout(() => toast(res.already ? `You are already a member of ${entry.school}.` : `Welcome to ${entry.school}. You joined as ${as}.`), 600);
    return next;
  } catch (err) {
    if (listed) return { ...ws, current: url }; // still a member: just open it
    setTimeout(() => toast(err.message || 'This invitation could not be used.', { type: 'error' }), 600);
    return ws;
  }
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
