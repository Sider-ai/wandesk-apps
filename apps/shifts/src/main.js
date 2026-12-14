import './styles/main.css';
import { el, mount } from './lib/dom.js';
import { icon } from './lib/icons.js';
import { createOfflineBackend, createWandeskBackend } from './core/backend.js';
import { offline, isNetworkError } from './core/offline.js';
import { createStore } from './core/store.js';
import {
  createWandeskSnapshotFS,
  createSnapshotStore,
  watchForDailySnapshot,
} from './core/snapshots.js';
import { startApp } from './ui/app.js';
import { shouldOnboard, openOnboarding } from './ui/onboarding.js';
import { toast } from './ui/toast.js';

async function openWorkspace() {
  // Show the splash only when loading is actually slow; rendering it
  // unconditionally makes fast loads flash it for a frame or two.
  const splashTimer = setTimeout(() => splashScreen('Loading your schedule…'), 250);
  const backend = createOfflineBackend(createWandeskBackend(), offline, isNetworkError);
  // Restore points live as files in the user's own storage, and are
  // skipped rather than queued while offline (see core/snapshots.js).
  const snapshots = createSnapshotStore(createWandeskSnapshotFS(), {
    online: () => navigator.onLine,
  });
  const store = createStore(backend, {
    beforeReplace: (reason, state) => snapshots.save(state, reason),
  });
  let user = null;
  try {
    // Identity first: the offline mirror is namespaced per user, so a
    // stale cache from another account must be cleared before any load
    // populates it. A failed profile fetch falls back to the cached
    // identity (offline) and is otherwise non-fatal.
    user = await Promise.resolve().then(() => wandesk.auth.getUser()).catch(() => null);
    if (user?.uuid) {
      if (!offline.matches(user)) offline.clearAll();
      offline.setUser(user);
    } else if (offline.hasCache()) {
      user = offline.user;
    }
    await store.init();
  } finally {
    clearTimeout(splashTimer);
  }
  watchForDailySnapshot(store, snapshots, { online: () => navigator.onLine });
  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      employees: (store.employees || []).slice(0, 60),
      shifts: (store.shifts || []).slice(0, 100),
      settings: store.settings || {},
    }),
    listEmployees: () => store.employees || [],
    addEmployee: (data) => store.addEmployee(data),
    updateEmployee: (id, patch) => store.updateEmployee(id, patch),
    deleteEmployee: (id) => store.deleteEmployee(id),
    listShifts: () => store.shifts || [],
    addShift: (data) => store.addShift?.(data),
    updateShift: (id, patch) => store.updateShift?.(id, patch),
    deleteShift: (id) => store.deleteShift?.(id),
  });
  startApp({
    store,
    snapshots,
    user,
  });
  // First run on an empty dataset: guided start (or sample data).
  if (shouldOnboard(store)) openOnboarding(store);
  setupOfflineIndicators(backend);
}

/** Offline banner plus sync of queued writes when connectivity returns. */
function setupOfflineIndicators(backend) {
  let banner = null;
  const updateBanner = () => {
    if (!navigator.onLine && !banner) {
      banner = el(
        'div',
        { class: 'offline-banner' },
        icon('wifi-off', 14),
        'Offline. Changes save here and sync when you’re back.'
      );
      document.body.append(banner);
    } else if (navigator.onLine && banner) {
      banner.remove();
      banner = null;
    }
    // Toasts share the banner's bottom-center slot; the class lifts them
    // clear of it (see .offline-banner in styles/main.css).
    document.body.classList.toggle('is-offline', banner !== null);
  };

  let syncing = false;
  const syncPending = async () => {
    if (syncing || !navigator.onLine || backend.pendingWrites() === 0) return;
    syncing = true;
    try {
      const flushed = await backend.flushPending();
      if (flushed > 0) toast(`Back online. ${flushed} change${flushed === 1 ? '' : 's'} synced.`);
    } catch (err) {
      console.error(err); // still offline or a real error: the queue is kept
    } finally {
      syncing = false;
    }
  };

  window.addEventListener('online', () => {
    updateBanner();
    syncPending();
  });
  window.addEventListener('offline', updateBanner);
  updateBanner();
  syncPending();
}

/** Resolves once document.body exists, regardless of load-event timing. */
function domReady() {
  if (document.body) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      observer.disconnect();
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (document.body) done();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', done, { once: true });
    if (document.body) done();
  });
}

function splashScreen(message) {
  mount(
    document.body,
    el(
      'div',
      { class: 'auth-screen' },
      el(
        'div',
        { class: 'auth-card' },
        el('img', { class: 'auth-logo', src: './icons/icon-192.png', width: 76, height: 76, alt: 'Shifts logo' }),
        el('h1', {}, 'Shifts'),
        el('p', { class: 'tagline' }, message)
      )
    )
  );
}

/**
 * Dev-only preview harness (stripped from production builds): boots against
 * an in-memory store so screens can be exercised without a Wandesk account.
 * `?dev-preview` starts empty (onboarding), `?dev-preview=sample` seeds data.
 */
async function devPreview(mode) {
  const [{ createMemoryBackend }, { buildSeedData }] = await Promise.all([
    import('./core/backend.js'),
    import('./core/seed.js'),
  ]);
  const store = createStore(createMemoryBackend());
  await store.init();
  if (mode === 'sample') await store.loadSampleData(buildSeedData());
  startApp({ store, user: { username: 'dev' } });
  if (shouldOnboard(store)) openOnboarding(store);
}

async function boot() {
  await domReady();
  if (import.meta.env.DEV) {
    const params = new URLSearchParams(location.search);
    if (params.has('dev-preview')) {
      await devPreview(params.get('dev-preview'));
      return;
    }
  }
  const wandeskAvailable = typeof globalThis.wandesk !== 'undefined';

  // The SDK couldn't load but this device holds a signed-in user's local
  // mirror: boot from it (reads from cache, writes queue) and pick up the
  // real SDK with a reload once the network returns.
  if (!wandeskAvailable && offline.hasCache() && !navigator.onLine) {
    offline.installStub();
    window.addEventListener('online', () => location.reload(), { once: true });
    await openWorkspace();
    return;
  }

  await openWorkspace();
}

function showFatalError(err) {
  console.error(err);
  mount(
    document.body,
    el(
      'div',
      { class: 'auth-screen' },
      el(
        'div',
        { class: 'card auth-card' },
        el('h1', {}, 'Something went wrong'),
        el('p', { class: 'tagline' }, err?.message ?? 'Unknown error'),
        el('button', { class: 'btn btn-primary', onClick: () => location.reload() }, 'Reload')
      )
    )
  );
}

/* PWA service worker, skipped on local dev hosts where a registered
   worker would serve stale caches over the dev server. */
const isDevHost =
  ['localhost', '127.0.0.1', '::1', '[::1]'].includes(location.hostname) ||
  location.hostname.endsWith('.localhost');
if ('serviceWorker' in navigator && !isDevHost) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

boot().catch(showFatalError);
