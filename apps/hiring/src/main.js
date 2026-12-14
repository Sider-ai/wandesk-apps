import './styles/main.css';
import { el, mount } from './lib/dom.js';
import { brandMark } from './ui/components.js';
import { createWandeskBackend } from './core/backend.js';
import { createStore } from './core/store.js';
import { startApp } from './ui/app.js';
import { shouldOnboard, openOnboarding } from './ui/onboarding.js';
import { primeToastRegion, toast } from './ui/toast.js';

async function openWorkspace() {
  // Show the splash only when loading is actually slow; rendering it
  // unconditionally makes fast loads flash it for a frame or two.
  const splashTimer = setTimeout(() => splashScreen('Loading your pipeline…'), 250);
  const backend = createWandeskBackend();
  // Snapshots on: the app keeps its own copies of the whole dataset in the
  // user's drive, so a wipe, a mistaken restore, or a purge has something
  // behind it. Tests build stores without them.
  const store = createStore(backend, { snapshots: true });
  let user = null;
  try {
    [user] = await Promise.all([
      // A failed profile fetch is non-fatal: the sidebar shows a generic account.
      Promise.resolve().then(() => wandesk.auth.getUser()).catch(() => null),
      store.init(),
    ]);
  } finally {
    clearTimeout(splashTimer);
  }
  const ctx = startApp({
    store,
    user,
  });
  // First run on an empty dataset: guided start (or sample data).
  if (shouldOnboard(store)) openOnboarding(store, ctx);

  window.wandesk?.app?.expose?.({
    store,
    overview: () => ({
      companyName: store.settings?.companyName || '',
      jobCount: store.jobs.length,
      candidateCount: store.candidates.length,
      interviewCount: store.interviews.length,
      jobs: store.jobs.slice(0, 40),
      candidates: store.candidates.slice(0, 60),
    }),
    listJobs: () => store.jobs,
    addJob: (data) => store.addJob(data),
    updateJob: (id, patch) => store.updateJob(id, patch),
    deleteJob: (id) => store.deleteJob(id),
    listCandidates: () => store.candidates,
    addCandidate: (data) => store.addCandidate(data),
    updateCandidate: (id, patch) => store.updateCandidate(id, patch),
    moveStage: (id, stage) => store.moveStage(id, stage),
    advanceStage: (id) => store.advanceStage(id),
    rejectCandidate: (id, opts) => store.rejectCandidate(id, opts),
    addCandidateNote: (id, text) => store.addCandidateNote(id, text),
    scheduleInterview: (data) => store.scheduleInterview(data),
    addScorecard: (data) => store.addScorecard(data),
  });
  // Yesterday's copy, taken now that the app is up. Deliberately not
  // awaited and deliberately quiet: a snapshot is insurance, and nothing
  // about it should delay or interrupt the work on screen.
  store.snapshotIfStale().catch((err) => console.error('Snapshot failed', err));
}

/** Resolves once document.body exists, regardless of load-event timing. */
function domReady() {
  if (document.body) return Promise.resolve();
  return new Promise((resolve) => {
    document.addEventListener('DOMContentLoaded', () => resolve(), { once: true });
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
        el('div', { class: 'auth-mark' }, brandMark(76)),
        el('h1', {}, 'Hiring'),
        el('p', { class: 'tagline' }, message)
      )
    )
  );
  primeToastRegion();
}

// Safety net: an action whose persistence fails outside a try/catch (a
// dropped connection mid-save, for example) must never fail silently.
window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
  if (!document.body) return;
  event.preventDefault();
  toast(event.reason?.message ?? 'Something went wrong. Check your connection.', 'error');
});

async function boot() {
  await domReady();
  // Local development without a WanDesk session: `npm run dev` then open
  // http://localhost:5173/?mock — data persists in localStorage.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('mock')) {
    await import('../dev/wandesk-mock.js');
  }
  await openWorkspace();
}

boot().catch((err) => {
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
        el('p', { class: 'tagline' }, err.message ?? 'Unknown error'),
        el('button', { class: 'btn btn-primary', onClick: () => location.reload() }, 'Reload')
      )
    )
  );
});
