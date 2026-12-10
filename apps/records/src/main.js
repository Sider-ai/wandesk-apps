import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import { h } from './lib/dom.js';
import { icon } from './lib/icons.js';
import { applyTheme } from './ui/prefs.js';
import { Store } from './data/store.js';
import { wandeskBackend, wandeskKv, indexedDbBackend, localKv } from './data/backend.js';
import { indexedDbJournal, journalName } from './data/journal.js';
import { App } from './ui/app.js';

const root = document.getElementById('app');
applyTheme();

const logo = () => h('img.splash-logo', { src: './icon-192.png', alt: '', width: 56, height: 56 });

function screen(...children) {
  root.removeAttribute('aria-busy');
  root.replaceChildren(h('main.splash', { id: 'main' }, ...children));
}

function loading(text = 'Opening Records...') {
  root.setAttribute('aria-busy', 'true');
  root.replaceChildren(h('div.splash', { role: 'status' }, logo(), h('div.spinner', { 'aria-hidden': 'true' }), h('p.splash-sub', text)));
}

function errorScreen(title, message, retry) {
  screen(h('div.splash-icon', icon('cloudOff', 28)), h('h1.splash-title', title), h('p.splash-sub', message), retry ? h('button.btn.primary.splash-cta', { type: 'button', onclick: retry }, 'Try again') : null);
}

function signInScreen(onSignedIn) {
  const btn = h('button.btn.primary.splash-cta', { type: 'button' }, 'Sign in');
  const error = h('p.field-error', { role: 'alert' });
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Waiting for Wandesk...';
    error.textContent = '';
    try {
      await wandesk.auth.signIn();
      onSignedIn();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Sign in';
      if (err?.error === 'popup_blocked') error.textContent = 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.';
      else if (err?.error !== 'auth_window_closed') error.textContent = 'Could not sign in. Try again.';
    }
  });
  const feature = (ic, text) => h('li', icon(ic, 18), h('span', text));
  screen(
    logo(),
    h('h1.splash-title', 'Records'),
    h('p.splash-sub', 'Organize anything in connected tables, then see it as a grid, board, calendar, gallery or form.'),
    h(
      'ul.splash-features',
      feature('vGrid', 'A fast spreadsheet-style grid with rich field types'),
      feature('fLink', 'Link records across tables, with lookups and rollups'),
      feature('fFormula', 'Formulas, filters, sorts, groups and summaries'),
      feature('cloud', 'Stored as files in your own Wandesk cloud'),
    ),
    btn,
    error,
  );
  btn.focus();
}

async function profilePicture() {
  try {
    return (await wandesk.auth.getProfilePicture?.()) || null;
  } catch {
    return null;
  }
}

async function start({ backend, kv, journal, user, env, onSignOut, picture }) {
  loading();
  const store = new Store({ backend, kv, journal, user: user?.username || '' });
  try {
    await store.init();
  } catch (err) {
    console.error(err);
    errorScreen('Could not open Records', 'Check your connection and try again.', () => location.reload());
    return;
  }
  const app = new App(root, { store, user, env, onSignOut });
  window.recordsApp = app;
  app.start();
  window.wandesk?.app?.expose?.({
    store,
    ui: app,
    listBases: () => store.index?.bases || [],
    createBase: async (opts) => {
      const entry = await store.createBase(opts);
      await app.openBase(entry.id);
      return entry;
    },
    openBase: async (id) => {
      await app.openBase(id);
      return { id, tables: app.base?.tables?.map((t) => ({ id: t.id, name: t.name, fields: t.fields })) || [] };
    },
    get base() {
      return app.base || null;
    },
  });
  Promise.resolve(picture).then((p) => p && app.setPicture(p));
  // Opened from the Wandesk desktop with CSV files ("Open with Records").
  if (env === 'app' && typeof wandesk !== 'undefined' && wandesk.ui?.onLaunchedWithItems) {
    wandesk.ui.onLaunchedWithItems(async (items) => {
      for (const item of items || []) {
        if (!/\.(csv|tsv|txt)$/i.test(item.name || '')) continue;
        try {
          const blob = await (item.read ? item.read() : wandesk.fs.read(item.path));
          app.importFile(new File([blob], item.name, { type: blob.type || 'text/csv' }));
        } catch (err) {
          console.error(err);
        }
      }
    });
  }
}

async function boot() {
  const params = new URLSearchParams(location.search);
  if (import.meta.env.DEV && params.has('local')) {
    // Development sandbox: everything stays in this browser, no Wandesk account.
    const backend = await indexedDbBackend('records-local');
    start({ backend, kv: localKv('records-local:'), journal: await indexedDbJournal('records-local-journal'), user: { username: 'you' }, env: 'web', onSignOut: null, picture: null });
    return;
  }
  if (typeof wandesk === 'undefined') {
    errorScreen('Could not reach Wandesk', 'Records keeps your bases in your Wandesk cloud. Check your connection and try again.', () => location.reload());
    return;
  }
  const env = wandesk.env;
  const begin = async () => {
    loading();
    let user = null;
    try {
      user = await wandesk.auth.getUser();
    } catch {
      /* the avatar falls back to initials */
    }
    start({
      backend: wandeskBackend(wandesk),
      kv: wandeskKv(wandesk),
      journal: await indexedDbJournal(journalName(user)),
      user,
      env,
      // Inside the Wandesk desktop the session belongs to Wandesk, so there is no sign-out.
      onSignOut: env === 'app' ? null : async () => {
        await wandesk.auth.signOut();
        location.hash = '';
        location.reload();
      },
      picture: profilePicture(),
    });
  };
  if (env === 'app' || wandesk.auth.isSignedIn()) begin();
  else signInScreen(begin);
}

boot();
