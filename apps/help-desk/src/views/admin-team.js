import { avatar, emptyState } from '../ui/components.js';
import { openMenu, openPicker } from '../ui/popover.js';
import { confirmDialog, promptDialog } from '../ui/dialog.js';
import { toast, toastError } from '../ui/toast.js';
import { plural } from '../ui/format.js';
import { go } from '../ui/router.js';
import { randomId } from '../shared/ids.js';
import { app } from '../app.js';
import { h, clear, icon, sectionHead } from './admin-common.js';

async function updateMember(uuid, body) {
  const res = await app.api.post(`/members/${uuid}`, body);
  app.replica.setMembers({ ...app.replica.members, [uuid]: res.member });
  return res.member;
}

export function renderGroups(container) {
  const listEl = h('div');
  const addBtn = h('button.btn.btn-primary', { type: 'button', onclick: () => addGroup() }, icon('plus', { size: 15 }), 'Add group');
  container.append(sectionHead('Groups', 'Groups route tickets to the right people, like Billing or Technical support. Tickets can be assigned to a group, and agents see their groups’ work on Home.', addBtn), listEl);

  const groups = () => app.replica.cfg.groups || [];
  const membersOf = (gid) => app.replica.agents({ includeInactive: true }).filter((m) => (m.groups || []).includes(gid));

  function paint() {
    clear(listEl);
    if (!groups().length) {
      listEl.append(emptyState({ glyph: 'users-round', title: 'No groups yet', text: 'Add a group to organize agents and route tickets.', action: h('button.btn', { type: 'button', onclick: () => addGroup() }, 'Add group') }));
      return;
    }
    const open = (gid) => app.replica.ticketsFor((t) => t.group === gid && ['new', 'open', 'pending', 'hold'].includes(t.status)).length;
    listEl.append(h('ul.group-list', groups().map((g) => {
      const members = membersOf(g.id);
      const more = h('button.icon-btn', {
        type: 'button', 'aria-label': `More actions for ${g.name}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false',
        onclick: () => openMenu(more, [
          { label: 'Rename', icon: 'pencil', run: () => rename(g) },
          { label: 'Edit description', icon: 'file-text', run: () => describe(g) },
          { separator: true },
          { label: 'Delete group', icon: 'trash', danger: true, run: () => remove(g) },
        ], { align: 'end', label: `Actions for ${g.name}` }),
      }, icon('ellipsis', { size: 18 }));
      const editMembers = h('button.btn.btn-sm', {
        type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false',
        onclick: () => openPicker(editMembers, {
          options: app.replica.agents().map((a) => ({ value: a.uuid, label: a.name, keywords: a.username, icon: avatar(a.name, { size: 'sm', agent: true }) })),
          value: members.map((m) => m.uuid), multi: true, label: `Agents in ${g.name}`, placeholder: 'Search agents',
          onPick: (v, opt) => toggleMember(g, opt.value, v.includes(opt.value)),
        }),
      }, icon('user-plus', { size: 13 }), 'Agents');
      return h('li.group-card',
        h('div.group-main',
          h('div.group-title', h('h2', g.name), h('span.muted', `${plural(members.length, 'agent')} · ${plural(open(g.id), 'open ticket')}`)),
          g.desc ? h('p.muted.group-desc', g.desc) : null,
          h('div.group-avatars', members.length ? members.slice(0, 8).map((m) => avatar(m.name, { size: 'sm', agent: true, title: m.name })) : h('span.subtle', 'No agents yet'), members.length > 8 ? h('span.muted', `+${members.length - 8}`) : null)),
        h('div.group-actions', editMembers, more));
    })));
  }

  async function toggleMember(g, uuid, on) {
    const m = app.replica.members[uuid];
    if (!m) return;
    const next = on ? [...new Set([...(m.groups || []), g.id])] : (m.groups || []).filter((x) => x !== g.id);
    try {
      await updateMember(uuid, { groups: next });
    } catch (e) {
      toastError(e);
    }
  }

  async function addGroup() {
    const name = await promptDialog({ title: 'Add group', label: 'Group name', placeholder: 'Billing', confirmLabel: 'Add', validate: (v) => (!v ? 'Give the group a name' : groups().some((g) => g.name.toLowerCase() === v.toLowerCase()) ? 'A group with that name already exists' : null) });
    if (!name) return;
    try {
      await app.saveConfig('groups', [...groups(), { id: randomId(8), name, desc: '' }]);
      toast(`Group "${name}" added.`, { kind: 'success' });
    } catch (e) {
      toastError(e);
    }
  }

  async function rename(g) {
    const name = await promptDialog({ title: 'Rename group', label: 'Group name', value: g.name, validate: (v) => (!v ? 'Give the group a name' : groups().some((x) => x.id !== g.id && x.name.toLowerCase() === v.toLowerCase()) ? 'A group with that name already exists' : null) });
    if (!name || name === g.name) return;
    try {
      await app.saveConfig('groups', groups().map((x) => (x.id === g.id ? { ...x, name } : x)));
    } catch (e) {
      toastError(e);
    }
  }

  async function describe(g) {
    const desc = await promptDialog({ title: `Describe ${g.name}`, label: 'Description', value: g.desc || '', validate: () => null });
    if (desc === null) return;
    try {
      await app.saveConfig('groups', groups().map((x) => (x.id === g.id ? { ...x, desc } : x)));
    } catch (e) {
      toastError(e);
    }
  }

  async function remove(g) {
    const tickets = app.replica.ticketsFor((t) => t.group === g.id).length;
    const ok = await confirmDialog({
      title: `Delete ${g.name}?`,
      message: `${tickets ? `${plural(tickets, 'ticket')} in this group will keep it until they are reassigned. ` : ''}Agents are not removed from the help desk.`,
      confirmLabel: 'Delete group',
      danger: true,
    });
    if (!ok) return;
    try {
      await app.saveConfig('groups', groups().filter((x) => x.id !== g.id));
      for (const m of membersOf(g.id)) await updateMember(m.uuid, { groups: (m.groups || []).filter((x) => x !== g.id) }).catch(() => {});
      toast(`Group "${g.name}" deleted.`);
    } catch (e) {
      toastError(e);
    }
  }

  const onChange = (e) => {
    const k = e.detail?.kinds;
    if (!k || k.has('m') || k.has('c')) paint();
  };
  app.replica.addEventListener('change', onChange);
  paint();
  return () => app.replica.removeEventListener('change', onChange);
}

export { go };
