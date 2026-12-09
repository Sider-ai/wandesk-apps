/**
 * Entry point: apply the theme, connect to Wandesk (sign-in state, profile
 * picture, launch items), build the app and register feature modules.
 */
import './styles/index.css';
import { Prefs } from './prefs.js';
import { App } from './app.js';
import { applyTheme } from './theme.js';
import { installFeatures } from './features.js';
import { svgToDocument, svgToNodes } from './features/io/svg-import.js';
import { editorSVG } from './features/io/svg-export.js';

const prefs = new Prefs();
applyTheme(prefs.get('theme'));

function waitForPuter(timeout = 5000) {
  return new Promise((resolve) => {
    if (typeof window.wandesk !== 'undefined') return resolve(window.wandesk);
    const t0 = performance.now();
    const tick = () => {
      if (typeof window.wandesk !== 'undefined') resolve(window.wandesk);
      else if (performance.now() - t0 > timeout) resolve(null);
      else setTimeout(tick, 50);
    };
    tick();
  });
}

async function profile(puter) {
  try {
    const user = await puter.auth.getUser();
    let picture = null;
    try {
      picture = await puter.auth.getProfilePicture();
    } catch {
      picture = null;
    }
    return { user, picture };
  } catch {
    return { user: null, picture: null };
  }
}

async function boot() {
  const root = document.getElementById('app');
  const puter = await waitForPuter();
  const env = puter?.env || 'web';
  // In a browser tab the Wandesk desktop opened, the session is handed over a moment after load:
  // wait for it (briefly), so the app starts signed in and the file it was opened with can be read.
  if (typeof puter?.openerLaunch_?.then === 'function') {
    await Promise.race([Promise.resolve(puter.openerLaunch_).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }
  let user = null;
  let picture = null;
  if (puter && (env === 'app' || puter.auth.isSignedIn())) ({ user, picture } = await profile(puter));

  const app = new App(root, {
    prefs,
    env,
    user,
    picture,
    onSignIn: puter
      ? async () => {
          try {
            await puter.auth.signIn();
            const p = await profile(puter);
            app.setUser(p.user, p.picture);
          } catch {
            app.notify('Sign in was cancelled.');
          }
        }
      : null,
    onSignOut:
      puter && env !== 'app'
        ? async () => {
            await puter.auth.signOut();
            app.setUser(null, null);
          }
        : null,
    // puter.js's <puter-user-menu> signed in or out by itself (ui/user-menu.js).
    onSessionChange: puter
      ? async () => {
          const p = puter.auth.isSignedIn() ? await profile(puter) : { user: null, picture: null };
          app.setUser(p.user, p.picture);
        }
      : null,
  });
  app.puter = puter;
  installFeatures(app);
  app.start();
  window.addEventListener('themechange', () => {
    for (const v of app.views.values()) v.refreshColors();
    app.rulers?.refresh();
  });
  app.emit('ready');
  if (!app.editors.length && app.prefs.get('showStartScreen') !== false) app.showHome();
  if (import.meta.env.DEV) window.vs = app;

  window.wandesk?.app?.expose?.({
    app,
    overview() {
      const ed = app.editor;
      const ab = ed?.doc?.artboards?.[0];
      return {
        openDocuments: app.editors.map((e) => ({
          name: e.doc?.name || 'Untitled',
          width: e.doc?.artboards?.[0]?.width || 0,
          height: e.doc?.artboards?.[0]?.height || 0,
          layers: e.doc?.layers?.length || 0,
        })),
        active: ed
          ? {
              name: ed.doc?.name || 'Untitled',
              width: ab?.width || 0,
              height: ab?.height || 0,
              layers: ed.doc?.layers?.length || 0,
            }
          : null,
      };
    },
    newDocument(opts = {}) {
      const ed = app.newDocument(opts);
      const ab = ed?.doc?.artboards?.[0];
      return { ok: true, name: ed?.doc?.name, width: ab?.width || 0, height: ab?.height || 0 };
    },
    importSvg(svgText, { name = 'Untitled' } = {}) {
      if (typeof svgText !== 'string' || !svgText.trim()) throw new Error('svgText is required');
      const doc = svgToDocument(svgText, { name });
      const ed = app.addDocument(doc);
      const view = app.views.get(ed);
      view?.fitArtboard?.();
      view?.invalidate?.();
      const ab = ed?.doc?.artboards?.[0];
      return { ok: true, name: ed?.doc?.name, width: ab?.width || 0, height: ab?.height || 0, layers: ed?.doc?.layers?.length || 0 };
    },
    addSvgNodes(svgText) {
      if (!app.editor) throw new Error('No active document');
      const nodes = svgToNodes(svgText);
      const doc = app.editor.doc;
      const layer = doc.activeLayer || doc.layers?.[0];
      if (!layer) throw new Error('No active layer');
      doc.transact('AI Add SVG', () => {
        for (const n of nodes) layer.children.push(n);
      });
      app.views.get(app.editor)?.invalidate?.();
      return { ok: true, added: nodes.length };
    },
    exportSvg(opts = {}) {
      if (!app.editor) throw new Error('No active document');
      return editorSVG(app.editor, opts);
    },
    async saveToCloud(path) {
      if (!app.editor) throw new Error('No active document');
      const svg = editorSVG(app.editor);
      const raw = typeof path === 'string' && path.trim() ? path.trim().replace(/^\/+/, '') : `VectorStudio/${(app.editor.doc?.name || 'design').replace(/\.svg$/i, '')}.svg`;
      const target = /\.svg$/i.test(raw) ? raw : `${raw}.svg`;
      const written = await window.wandesk.fs.write(target, new Blob([svg], { type: 'image/svg+xml' }), { overwrite: true, createMissingParents: true });
      return { ok: true, path: written?.path || target };
    },
  });
}

boot();
