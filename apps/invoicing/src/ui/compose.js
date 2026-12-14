import { el } from './dom.js';
import { icon } from './icons.js';
import { toast } from './toast.js';
import { openModal } from './modal.js';
import { field, copyText, refocus } from './bits.js';
import { store } from '../lib/store.js';
import { docPayLink } from '../lib/paylink.js';
import { buildMessage, mailtoUrl, looksLikeEmail } from '../lib/message.js';

export async function openCompose(doc, {
  templateKey = null,
  title = null,
  intro = null,
  extra = {},
  onSend = null,
} = {}) {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const live = store.doc(doc.id) || doc;
  const client = store.client(live.clientId);
  const payLink = docPayLink(store.settings, live);
  const message = buildMessage(live, client, store.settings, { payLink, templateKey, extra });

  const to = el('input.input', {
    type: 'email', value: client?.email || '',
    autocomplete: 'email', placeholder: 'client@example.com',
  });
  const subject = el('input.input', { value: message.subject });
  const body = el('textarea.textarea.compose-body', { rows: 10, value: message.body });

  const saveToClient = el('button.btn.btn-ghost', {
    type: 'button',
    hidden: !client || !!client.email,
    onclick: async () => {
      const value = to.value.trim();
      if (!looksLikeEmail(value)) {
        toast('That does not look like an email address', { icon: 'alert' });
        return;
      }
      saveToClient.disabled = true;
      try {
        await store.updateClient(client.id, { email: value });
        saveToClient.hidden = true;
        toast(`Saved to ${client.company || client.name}`, { icon: 'check' });
        // Disabling the button shed focus, and hiding it left nothing to give
        // focus back to — on <body>, outside a dialog whose page is inert, so
        // there was no way back in but the mouse. Land on the address it just
        // saved, which is what the button was standing beside.
        refocus(to);
      } catch (err) {
        console.error(err);
        toast('Could not save. Check your connection', { icon: 'wifiOff' });
        saveToClient.disabled = false;
        refocus(saveToClient);
      }
    },
  }, 'Save to client');
  const mailBtn = el('a.btn.btn-primary', {
    href: mailtoUrl({ to: to.value, subject: message.subject, body: message.body }),
    target: '_blank', rel: 'noopener',
    html: icon('mail', 15, 1.6),
    onclick: async (e) => {
      if (!to.value.trim()) {
        e.preventDefault();
        toast('Add an email address, or copy the message instead', { icon: 'alert' });
        to.focus();
        return;
      }
      modal.close();
      await onSend?.('mail');
    },
  }, ' Open email app');

  // Keep the link in step with edits, so what the mail client receives is
  // what is on screen.
  const syncHref = () => {
    mailBtn.href = mailtoUrl({ to: to.value, subject: subject.value, body: body.value });
  };
  for (const input of [to, subject, body]) input.addEventListener('input', syncHref);
  const copyBtn = el('button.btn', {
    type: 'button',
    html: icon('copy', 15, 1.6),
    onclick: async () => {
      if (await copyText(body.value, 'Message copied')) {
        modal.close();
        await onSend?.('copy');
      }
    },
  }, ' Copy message');

  const modal = openModal({
    title: title || `Email ${live.number}`,
    opener,
    content: el('div', {},
      intro && el('p.compose-intro', {}, intro),
      field('To', el('div.compose-row', {}, to, saveToClient)),
      field('Subject', subject),
      field('Message', body),
      el('div.side-actions.compose-actions', {}, copyBtn, mailBtn)),
  });
  if (!to.value.trim()) to.focus();
  return modal;
}
