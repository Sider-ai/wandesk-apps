import { cadCommands } from './commands.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/chrome.css';
import './styles/panels.css';
import './styles/dialogs.css';
import { App } from './app.js';

const root = document.getElementById('app');
const app = new App(root);
if (import.meta.env.DEV) window.cad = app;
app
  .start()
  .then(() => {
    window.wandesk?.app?.expose?.({
      app,
      ...cadCommands(app),
    });
  })
  .catch((err) => {
    console.error(err);
    if (app.shell) app.fatal('Something went wrong while starting. Reload the page to try again.', err);
  });
