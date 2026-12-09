import './styles/app.css';
import { App } from './app/app.js';

const app = new App(document.getElementById('app'));
app.init().catch((err) => {
  console.error(err);
  const el = document.getElementById('app');
  el.removeAttribute('aria-busy');
  el.textContent = `Circuits could not start: ${err.message}`;
});

// Exposed for debugging from the browser console.
window.circuits = app;
window.wandesk?.app?.expose?.({
  app,
  overview: () => ({
    title: app.project?.name || app.doc?.name || 'Circuit',
    components: app.schematic?.components?.length || app.doc?.components?.length || 0,
    wires: app.schematic?.wires?.length || app.doc?.wires?.length || 0,
  }),
});
