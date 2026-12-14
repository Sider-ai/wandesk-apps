import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/editor.css';
import './styles/response.css';
import './styles/sidebar.css';
import './styles/panels.css';
import './styles/runner.css';
import './styles/dialogs.css';
import './styles/websocket.css';
import { h } from './lib/dom.js';
import { applyTheme, watchSystemTheme, prefs } from './ui/prefs.js';
import { openDb } from './data/idb.js';
import { Workspace } from './data/workspace.js';
import { CloudSync } from './data/sync.js';
import { SharedCollections } from './data/shared.js';
import { App } from './ui/app.js';
import { loadEditor } from './ui/code-editor.js';

const GUEST_DB = 'api-client-guest';
const ALPHA_FLAG = 'api-client:alpha-notice';

const root = document.getElementById('app');
applyTheme();
watchSystemTheme();

function splash(text) {
  root.setAttribute('aria-busy', 'true');
  root.replaceChildren(
    h('div.splash', { role: 'status' }, h('img.splash-logo', { src: './icon-192.png', alt: '', width: 48, height: 48 }), h('div.spinner', { 'aria-hidden': 'true' }), h('p.splash-sub', text)),
  );
}

/** Waits briefly for the WanDesk script (loaded with defer); the app works without it. */
async function waitForWandesk(ms = 4000) {
  const start = Date.now();
  while (typeof window.wandesk === 'undefined' && Date.now() - start < ms) await new Promise((r) => setTimeout(r, 50));
  return typeof window.wandesk === 'undefined' ? null : window.wandesk;
}

async function session(wandesk) {
  let user = null;
  try { user = await wandesk?.auth?.getUser(); } catch {}
  return { wandesk, env: wandesk?.env || 'web', user };
}

async function boot() {
  splash('Opening API Client...');
  loadEditor().catch(() => {}); // warm the editor chunk while we load data
  const wandesk = await waitForWandesk();
  const s = await session(wandesk);
  const dbName = s.user?.uuid ? `api-client-u-${s.user.uuid}` : wandesk?.fs ? 'api-client-desktop' : GUEST_DB;
  let db;
  try {
    // Signed out here and signed in in another tab: reopen as that account, which now holds this work.
    db = await openDb(dbName, { onVersionChange: () => location.reload() });
  } catch (err) {
    console.error(err);
    root.replaceChildren(
      h('main.splash', h('h1', { style: { fontSize: '18px', margin: 0 } }, 'Storage is unavailable'), h('p.splash-sub', 'This browser blocked local storage (private mode can do this). Allow site data and reload.')),
    );
    return;
  }
  const ws = new Workspace(db);
  await ws.load();

  const sync = wandesk?.fs ? new CloudSync({ ws, db, fs: wandesk.fs }) : null;
  const shared = wandesk?.fs ? new SharedCollections({ ws, fs: wandesk.fs, sync, self: s.user?.username || '' }) : null;
  const app = new App(root, {
    ws,
    sync,
    shared,
    session: s,
  });
  window.apiClient = app;
  window.wandesk?.app?.expose?.({
    app,
    ws,
    overview: () => ({
      collections: (ws.collections || []).map((c) => ({ id: c.id, name: c.name, items: c.items?.length || 0 })),
      environments: (ws.environments || []).map((e) => ({ id: e.id, name: e.name })),
      activeEnvId: ws.activeEnvId || null,
      historyCount: ws.history?.length || 0,
    }),
    listCollections: () => ws.collections || [],
    listEnvironments: () => ws.environments || [],
    listHistory: () => (ws.history || []).slice(0, 50),
  });
  root.removeAttribute('aria-busy');
  await app.start();
  sync
    ?.start()
    .catch((err) => console.warn('Sync failed to start', err))
    .finally(() => shared?.refresh());

  prefs.set('lastOpened', Date.now());
}

boot();
