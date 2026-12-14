import { h, clear, uid } from '../ui/dom.js';
import { REPO_URL } from './shell.js';

function frame(root, ...content) {
  clear(root);
  const card = h('div.start-card', h('img.start-logo', { src: './icon-192.png', alt: '', width: 48, height: 48 }), ...content);
  root.append(
    h('main.start', { id: 'main' },
      card,
      h('p.start-foot',
        'Free and open source. ',
        h('a', { href: REPO_URL, target: '_blank', rel: 'noopener' }, 'Source code'),
        ' · Powered by ',
        h('a', { href: 'https://next.wandesk.ai', target: '_blank', rel: 'noopener' }, 'Wandesk'))),
  );
  return card;
}

export function createDeskScreen(root, { user, onCreate, onCancel = null }) {
  const nameId = uid('desk-name');
  const agentId = uid('agent-name');
  const err = h('p.field-error', { role: 'alert' });
  const name = h(`input#${nameId}.input`, { required: true, maxlength: 80, placeholder: 'Acme Support', autocomplete: 'organization' });
  const agent = h(`input#${agentId}.input`, { required: true, maxlength: 80, value: user?.username || '', autocomplete: 'name' });
  const submit = h('button.btn.btn-primary.btn-lg.btn-block', { type: 'submit' }, 'Create help desk');
  const form = h('form.stack', {
    onsubmit: async (e) => {
      e.preventDefault();
      if (!name.value.trim()) {
        err.textContent = 'Give your help desk a name';
        name.setAttribute('aria-invalid', 'true');
        name.focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = 'Creating';
      try {
        await onCreate({ name: name.value.trim(), agentName: agent.value.trim() || user?.username || 'Owner' });
      } catch (e2) {
        err.textContent = e2?.message || 'Could not create the help desk';
        submit.disabled = false;
        submit.textContent = 'Create help desk';
      }
    },
  },
  h('div.field', h('label.field-label', { for: nameId }, 'Help desk name'), name, h('p.field-hint', 'Usually your company or team name.')),
  h('div.field', h('label.field-label', { for: agentId }, 'Your name'), agent),
  err,
  submit,
  onCancel ? h('button.btn.btn-ghost.btn-block', { type: 'button', onclick: onCancel }, 'Cancel') : null);
  frame(root,
    h('h1', 'Create your help desk'),
    form);
  name.focus();
}

export function errorScreen(root, { title, message, action = null }) {
  frame(root, h('h1', title), h('p.start-lead', message), action);
}

export function loadingScreen(root, text = 'Loading your help desk') {
  clear(root);
  root.append(h('div.boot', { role: 'status' }, h('img', { src: './icon-192.png', alt: '', width: 48, height: 48 }), h('p', text)));
}
