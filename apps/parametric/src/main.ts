import { recent } from './platform/files';
import './styles/app.css';
import { App } from './app/app';
import { makeHooks, registerCommands } from './app/actions';
import { installAssembly } from './app/assembly';
import { installCam } from './app/cam';
import { installFea } from './app/fea';
import { FileOps } from './app/fileops';
import { StartScreen, bindAccountMenu, refreshAccount } from './app/start';
import { TaskPane, recentItems } from './app/taskpane';
import { appHost } from './app/wandesk-actions';
import { normalizeSettings } from './app/settings';
import { KV_SETTINGS_KEY, kvGet, kvSet, loadWandesk, wandesk, setWindowTitle } from './platform/sdk';
import { applyTheme } from './platform/theme';
import { storeLocally } from './platform/files';
import { installLongPressContextMenu } from './ui/longpress';
import { toast } from './ui/overlay';

const SETTINGS_KEY = 'parametric:settings';

function localSettings(): unknown {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    return {};
  }
}

async function boot() {
  applyTheme();
  const root = document.getElementById('app')!;
  const app = new App();
  const files = new FileOps(app);
  app.renamePart = (name) => files.rename(name);
  registerCommands(app, files);
  const hooks = makeHooks(app);
  installAssembly(app, files, hooks);
  installCam(app, hooks);
  installFea(app, hooks);
  let start: StartScreen | null = null;
  hooks.recent = () => recentItems(app, files);
  hooks.gettingStarted = () => app.openTaskPane('help');
  hooks.afterLoad = () => start?.hide();
  hooks.saveSettings = (s) => {
    storeLocally(SETTINGS_KEY, JSON.stringify(s));
    // One small KV entry for all settings, written only on change.
    void kvSet(KV_SETTINGS_KEY, s);
  };
  try {
    app.mount(root, hooks);
  } catch (e) {
    console.error(e);
    root.removeAttribute('aria-busy');
    return;
  }
  installLongPressContextMenu();
  app.applySettings(localSettings());
  // Preferences changed in another tab: apply them, so a change made here
  // does not write this tab's older copy over them.
  window.addEventListener('storage', (e) => {
    if (e.key !== SETTINGS_KEY) return;
    const next = normalizeSettings(localSettings(), app.settings);
    const patch = Object.fromEntries(Object.entries(next).filter(([k, v]) => app.settings[k as keyof typeof next] !== v));
    if (Object.keys(patch).length) app.changeSettings(patch);
  });
  app.loadRemoteSettings = () => app.loadSettings(() => kvGet<unknown>(KV_SETTINGS_KEY));
  // Development builds expose the app for debugging and browser tests.
  if (import.meta.env.DEV) (window as unknown as { __parametric: App }).__parametric = app;
  new TaskPane(app, files);
  start = new StartScreen(app, files);
  bindAccountMenu(app);
  root.removeAttribute('aria-busy');
  app.newDocument('Part1');
  const startupDocument = app.documentSignal;

  await loadWandesk();
  appHost(app, files);
    await recent.load();
  setWindowTitle(document.title);
  void refreshAccount(app);
  void app.loadRemoteSettings();
  files.handleLaunchItems();
  files.handleWindowClose();
  const launched = !!wandesk()?.ui?.wasLaunchedWithItems?.();
  const restored = launched || startupDocument.aborted ? false : await files.checkRecovery();
  if (!restored && !launched && !startupDocument.aborted && !app.store.dirty && !app.panel?.edited) start.show();
}

window.addEventListener('unhandledrejection', (e) => {
  const msg = (e.reason as Error)?.message ?? String(e.reason ?? '');
  if (/ResizeObserver|AbortError/.test(msg)) return;
  console.error(e.reason);
});

boot().catch((e) => {
  console.error(e);
  toast({ kind: 'error', title: 'Parametric could not start', message: (e as Error).message, timeout: 0 });
});
