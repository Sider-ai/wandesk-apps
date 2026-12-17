import { createCommands } from './commands.js';
import './styles/index.css';
import { Store } from './lib/store.js';
import { getDraft, draftKey, setDraft } from './lib/drafts.js';
import { loadEmoji } from './lib/emoji.js';
import { formatMessage, formatBytes } from './lib/format.js';
import { el, composing, enterSends } from './ui/dom.js';
import { toast } from './ui/toast.js';
import { applyTheme, currentTheme } from './ui/theme.js';

const root = document.getElementById('app');
const store = new Store();
let parent = null;
let pinned = false;
let active;
let busy = false;

async function run(action) {
  if (busy) return;
  busy = true;
  root.inert = true;
  try { await action(); }
  catch (error) { toast(error.message || String(error)); }
  finally { busy = false; root.inert = false; }
}

function button(label, action, cls = '') {
  return el('button' + cls, { type: 'button', onclick: () => run(action) }, label);
}

function dialog(title, submit, value = '') {
  const input = value !== null && el('textarea', { required: true, value, 'aria-label': title, rows: 2 });
  const panel = el('dialog', {}, el('form', {
    onsubmit(event) {
      event.preventDefault();
      if (input && !input.value.trim()) return;
      panel.close();
      run(() => submit(input && input.value.trim()));
    },
  }, el('h3', {}, title), input, el('footer', {},
    button('Cancel', () => panel.close(), '.btn'),
    el('button.btn.btn-primary', { type: 'submit' }, input ? 'Save' : 'Delete'))));
  panel.onclose = () => panel.remove();
  document.body.append(panel);
  panel.showModal();
  input?.focus?.();
}

function fileControl(label, props) {
  const picker = el('input', { type: 'file', hidden: true, ...props });
  return el('span', {}, button(label, () => picker.click()), picker);
}

async function download(file) {
  const url = URL.createObjectURL(await wandesk.fs.read(file.path));
  el('a', { download: file.name, href: url }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function sidebar() {
  const workspaces = el('select', { 'aria-label': 'Workspace',
    onchange: e => run(() => store.openWorkspace(e.target.value)) },
    store.workspaces.map(w => el('option', { value: w.id, selected: w === store.workspace }, w.name)));
  return el('aside', {},
    el('h2', {}, 'Teamchat'), workspaces,
    button('+ New workspace', () => dialog('New workspace', name => store.createWorkspace(name))),
    el('h3', {}, 'Channels'),
    el('nav', {}, store.channels.map(c => button('# ' + c.name,
      () => store.openChannel(c.id), c === store.channel ? '.active' : ''))),
    button('+ New channel', () => dialog('New channel', name => store.createChannel(name))),
    el('div.spacer'),
    button('Archive workspace', async () => { await store.archive(); toast('Saved in teamchat/archives'); }),
    button('Theme · ' + currentTheme(), () => {
      applyTheme({ system: 'light', light: 'dark', dark: 'system' }[currentTheme()]);
      render();
    }),
    fileControl('Change photo', { accept: 'image/*', onchange: e => run(() => store.updateAvatar(e.target.files[0])) }),
    button(store.profile.name, () => dialog('Display name', name => store.updateProfile({ name }), store.profile.name), '.active'));
}

function message(m) {
  const replies = store.thread(m.id).length;
  return el('article', {},
    el('header', {}, store.avatar && el('img', { src: store.avatar, alt: '' }),
      el('strong', {}, store.profile.name), el('time', {}, new Date(m.time).toLocaleString())),
    el('div.body', { html: formatMessage(m.text) }),
    m.attachments.map(f => button(f.name + ' · ' + formatBytes(f.size), () => download(f))),
    el('footer', {},
      button(m.pinned ? 'Unpin' : 'Pin', () => store.togglePin(m.id)),
      !parent && button(m.parent ? 'View thread' : replies ? 'Replies · ' + replies : 'Reply',
        () => { parent = m.parent || m.id; pinned = false; render(); }),
      button('Edit', () => dialog('Edit message', text => store.editMessage(m.id, text), m.text)),
      button('Delete', () => dialog(replies ? 'Delete message and replies?' : 'Delete message?', async () => {
        if (parent === m.id) parent = null;
        await store.deleteMessage(m.id);
      }, null))));
}

function composer() {
  const key = draftKey(store.workspace.id, parent || store.channel.id);
  const input = el('textarea', {
    rows: 2, placeholder: parent ? 'Reply' : 'Message #' + store.channel.name, value: getDraft(key)?.text || '',
    oninput: () => setDraft(key, { text: input.value }),
    onkeydown(e) {
      if (!composing(e) && e.key === 'Enter' && !e.shiftKey && (e.metaKey || e.ctrlKey || enterSends(store.prefs))) {
        e.preventDefault();
        form.requestSubmit();
      }
    },
  });
  const files = el('input', { type: 'file', multiple: true, 'aria-label': 'Attachments' });
  const form = el('form.composer', { onsubmit(e) {
    e.preventDefault();
    run(async () => {
      await store.send(store.channel.id, { text: input.value, files: files.files, parent });
      requestAnimationFrame(() => root.querySelector('.composer textarea')?.focus());
    });
  } }, input, el('footer', {}, files, el('button.btn.btn-primary', { type: 'submit' }, 'Send')));
  return form;
}

function render() {
  if (active !== store.channel || (parent && !store.messages.some(m => m.id === parent))) {
    active = store.channel;
    parent = null;
    pinned = false;
  }
  const list = el('section', { 'aria-label': 'Messages' });
  const search = el('input', { type: 'search', placeholder: 'Search messages', oninput: draw });
  function draw() {
    const messages = parent ? store.messages.filter(m => m.id === parent || m.parent === parent)
      : pinned ? store.pins : store.messages.filter(m => !m.parent || search.value);
    const rows = messages.filter(m => m.text.toLowerCase().includes(search.value.toLowerCase()));
    list.replaceChildren(...rows.map(message));
    if (!rows.length) list.append(el('p', {}, search.value ? 'No results' : pinned ? 'No pinned messages' : 'No messages yet'));
  }
  root.replaceChildren(sidebar(), el('main', {},
    el('header', {}, el('h3', {}, '# ' + active.name), search,
      button(parent ? 'Close thread' : pinned ? 'All messages' : 'Pinned', () => {
        pinned = !parent && !pinned;
        parent = null;
        render();
      }, '.btn')), list, !pinned && composer()));
  draw();
  list.scrollTop = list.scrollHeight;
}

async function start() {
  await store.loadMe();
  if (store.prefs.theme) applyTheme(store.prefs.theme);
  store.addEventListener('change', render);
  render();
  const shortcuts = {
    store,
    get profile() { return store.profile; },
    get workspaces() { return store.workspaces; },
    get channels() { return store.channels; },
  };
  window.wandesk.app.expose(Object.assign(shortcuts, createCommands(shortcuts, (thread, pins) => {
    parent = thread;
    pinned = pins;
    render();
  })));
  loadEmoji().then(render).catch(() => {});
}

start().catch(error => root.replaceChildren(el('p', { role: 'alert' }, error.message), button('Retry', () => location.reload())));
