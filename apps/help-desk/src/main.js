/**
 * Boot: theme, the help center (public, no sign-in), or the agent workspace
 * (sign in, choose or create a help desk, then the shell).
 */
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import { initTheme } from './ui/theme.js';
import { installShortcuts } from './ui/shortcuts.js';
import { go } from './ui/router.js';
import { toast, toastError } from './ui/toast.js';
import { h } from './ui/dom.js';
import { app } from './app.js';
import { sdk, currentUser } from './client/sdk.js';
import { LOCAL } from './client/api.js';
import { createDeskScreen, errorScreen, loadingScreen } from './views/start.js';
import { mountShell } from './views/shell.js';

const root = document.getElementById('app');
let unmountShell = null;

initTheme();
installShortcuts();

function waitForSdk(limit = 15000) {
  if (sdk()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let waited = 0;
    const t = setInterval(() => {
      waited += 50;
      if (sdk()) {
        clearInterval(t);
        resolve();
      } else if (waited > limit) {
        clearInterval(t);
        reject(new Error('Wandesk could not be loaded. Check your connection and reload.'));
      }
    }, 50);
  });
}

/** First visit only: a calm note that this is an early release. */
function alphaNotice() {
  const KEY = 'help-desk:alpha-notice';
  try {
    if (localStorage.getItem(KEY)) return;
  } catch {
    return;
  }
  toast(
    h('span', 'Help Desk is in early alpha. Features may change and data could be lost, so please do not rely on it for real customer support yet.'),
    {
      title: 'Early preview',
      kind: 'info',
      persistent: true,
      onClose: () => {
        try {
          localStorage.setItem(KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
      },
    },
  );
}

async function start() {
  loadingScreen(root, 'Starting');
  try {
    await waitForSdk();
  } catch (e) {
    errorScreen(root, { title: 'Could not start', message: e.message });
    return;
  }
  await boot();
}

async function boot() {
  loadingScreen(root);
  try {
    app.user = await currentUser().catch(() => null) || { username: 'Wandesk' };
    await app.loadDoc();
  } catch (e) {
    errorScreen(root, { title: 'Could not load your account', message: e?.message || 'Try reloading the page.' });
    return;
  }
  exposeDesk();
  const desks = app.desks();
  const pick = (app.doc.last && app.doc.desks[app.doc.last]) || desks[0];
  if (!pick) {
    createFlow();
    return;
  }
  await enterDesk(pick.server, pick.desk);
}

async function enterDesk(server, desk) {
  if (unmountShell) {
    unmountShell();
    unmountShell = null;
  }
  loadingScreen(root);
  try {
    await app.openDesk(server, desk);
  } catch (e) {
    const others = app.desks().filter((d) => !(d.server === server && d.desk === desk));
    errorScreen(root, {
      title: e?.status === 403 ? 'You no longer have access' : 'Could not open the help desk',
      message: e?.message || 'Try again in a moment.',
      action: h('div.stack',
        h('button.btn.btn-primary.btn-block', { type: 'button', onclick: () => enterDesk(server, desk) }, 'Try again'),
        others.length ? h('button.btn.btn-block', { type: 'button', onclick: () => enterDesk(others[0].server, others[0].desk) }, `Open ${others[0].name || 'another help desk'}`) : null,
        h('button.btn.btn-ghost.btn-block', { type: 'button', onclick: createFlow }, 'Create a new help desk')),
    });
    return;
  }
  unmountShell = mountShell(root);
}

function exposeDesk() {
  window.wandesk?.app?.expose?.({
    app,
    overview: () => ({
      desk: app.replica?.meta?.name || '',
      me: app.me,
      tickets: app.replica ? [...app.replica.tickets.values()].slice(0, 60) : [],
      users: app.replica ? [...app.replica.users.values()].slice(0, 60) : [],
    }),
    listTickets: () => (app.replica ? [...app.replica.tickets.values()] : []),
    createTicket: async (body) => {
      const res = await app.api.post('/tickets', body);
      if (res?.ticket) app.replica?.upsert('t', res.ticket);
      return res;
    },
    updateTicket: (id, body) => app.updateTicket(id, body),
    replyTicket: (id, body) => app.ticketAction(id, 'reply', typeof body === 'string' ? { body } : body),
    ticketAction: (id, action, body) => app.ticketAction(id, action, body),
    createDesk: async ({ name, agentName } = {}) => {
      const desk = await app.createDesk({ name: name || 'Support', agentName: agentName || app.user?.username || 'Agent' });
      await enterDesk(LOCAL, desk);
      return { ok: true, desk };
    },
  });
}

function createFlow() {
  if (unmountShell) {
    unmountShell();
    unmountShell = null;
  }
  const hasDesks = app.desks().length > 0;
  // Cancel goes back to the desk this was started from.
  const from = app.ref;
  createDeskScreen(root, {
    user: app.user,
    onCancel: hasDesks ? () => { const d = app.doc.desks[from] || app.desks()[0]; enterDesk(d.server, d.desk); } : null,
    onCreate: async ({ name, agentName }) => {
      const desk = await app.createDesk({ name, agentName });
      history.replaceState(null, '', '#/home');
      await enterDesk(LOCAL, desk);
      toast('Your help desk is ready. Create a ticket.', { kind: 'success', title: name });
    },
  });
}

app.addEventListener('switch', (e) => {
  go('/home', { replace: true });
  enterDesk(e.detail.server, e.detail.desk);
});
app.addEventListener('create', createFlow);
app.addEventListener('removed', () => {
  toastError({ message: 'You no longer have access to this help desk.' });
  const others = app.desks().filter((d) => `${d.server}/${d.desk}` !== app.ref);
  if (others.length) enterDesk(others[0].server, others[0].desk);
  else createFlow();
});

start();
