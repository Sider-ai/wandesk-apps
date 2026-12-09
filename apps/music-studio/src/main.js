import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/panels.css';
import { App } from './app.js';
import { FEATURES } from './features.js';
import { showAlphaNotice } from './ui/alpha.js';

const app = new App(document.getElementById('app'));
if (import.meta.env.DEV) window.ms = app;
try {
  app.start(FEATURES);
  app.emit('ready');
  window.wandesk?.app?.expose?.({
    app,
    overview: () => ({
      title: app.project?.name || 'Untitled',
      bpm: app.project?.bpm || app.transport?.bpm || 120,
      tracks: app.project?.tracks?.length || 0,
    }),
  });
} catch (err) {
  console.error(err);
  document.getElementById('app').textContent = 'Music Studio could not start. Reload the page to try again.';
}
