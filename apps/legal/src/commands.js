import { createCommandRegistry } from '../../../shared/command-registry.js';
import { today } from './core/dates.js';
import { conflictSearch, displayNumber } from './core/matters.js';
import { rateFor } from './core/finance.js';
import { navigate } from './ui/router.js';

export function createCommands(store) {
  const shortcuts = {
    store,
    overview: () => ({
      settings: store.state?.settings || {},
      clients: store.all('contacts').slice(0, 50),
      matters: store.all('matters').slice(0, 50),
      tasks: store.all('tasks').slice(0, 50),
      timeEntries: store.all('activities').filter(a => a.kind === 'time').slice(0, 50),
    }),
    getState: () => store.state,
    saveToCloud: async () => {
      await store.flush();
      return store.pendingCount() === 0;
    },
  };
  const registry = createCommandRegistry(add => {
    add('project.overview', 'Inspect the current workspace', {}, shortcuts.overview);
    add('view.current', 'Read the current route', {}, () => ({ hash: location.hash || '#/' }));
    const views = 'home calendar tasks matters contacts activities billing accounts documents communications reports settings'.split(' ');
    add('view.open', 'Navigate to an app view', { view: views.join('|'), id: 'record ID for detail views?' }, ({ view, id }) => {
      if (!views.includes(view)) throw new Error('Unknown view');
      let path = view === 'home' ? '/' : '/' + view;
      if (id) {
        if (!['contacts', 'matters', 'accounts'].includes(view)) throw new Error('This view has no record detail');
        path += '/' + encodeURIComponent(id);
      }
      navigate(path);
      return { path };
    });

    add('project.state', 'Read settings and sync state', {}, () => ({ state: shortcuts.getState() }));
    add('project.save', 'Flush pending changes', {}, async () => {
      if (!await shortcuts.saveToCloud()) throw new Error(store.state.error || 'Changes still pending');
      return { saved: true };
    });
    add('contacts.conflicts', 'Search contact names, phones and related matters', { query: 'string' }, ({ query }) => ({
      matches: conflictSearch(query, { contacts: store.all('contacts'), matters: store.all('matters') }),
    }));

    function requireRecord(group, id) {
      const record = store.get(group, id);
      if (!record) throw new Error('Unknown record in ' + group);
      return record;
    }
    function checkDelete(group, id) {
      const linked = (collections, field) => collections.some(c => store.all(c).some(r => r[field] === id));
      if (group === 'matters' && linked(['activities', 'bills', 'payments', 'transactions', 'documents', 'tasks', 'notes', 'events', 'communications'], 'matterId')) {
        throw new Error('Matter still has linked records');
      }
      if (group === 'contacts' && (linked(['matters', 'bills'], 'clientId') || linked(['contacts'], 'companyId')
        || linked(['payments', 'transactions', 'communications'], 'contactId')
        || store.all('matters').some(m => m.related?.some(r => r.contactId === id)))) {
        throw new Error('Contact still has linked records');
      }
    }

    const schemas = {
      contacts: { type: 'person|company', firstName: 'string?', lastName: 'string?', companyName: 'string?', emails: '[{address}]?' },
      matters: { clientId: 'contact ID', description: 'string', status: 'open|pending|closed', openDate: 'YYYY-MM-DD?', responsibleId: 'user ID?' },
      tasks: { name: 'string', matterId: 'string?', dueDate: 'YYYY-MM-DD?', priority: 'normal|high|low', done: 'boolean?', assigneeId: 'user ID?' },
      notes: { matterId: 'string', subject: 'string', body: 'string?', date: 'YYYY-MM-DD?' },
      activities: { matterId: 'string', userId: 'string?', minutes: 'positive integer', rateCents: 'integer?', billable: 'boolean?', date: 'YYYY-MM-DD?', description: 'string?' },
    };
    async function write(group, input, existing) {
      const record = { ...existing, ...input };
      if (!existing) delete record.id;
      else record.id = existing.id;
      const settings = store.state.settings;
      const date = today();
      if (group === 'contacts') {
        record.type ??= 'person';
        if (!['person', 'company'].includes(record.type) || !(record.type === 'company' ? record.companyName : record.firstName || record.lastName)?.trim()) {
          throw new Error('A contact needs a valid type and name');
        }
      } else if (group === 'matters') {
        const client = requireRecord('contacts', record.clientId);
        record.status ??= 'open';
        if (!record.description?.trim() || !['open', 'pending', 'closed'].includes(record.status)) throw new Error('Invalid matter description or status');
        record.billing ??= { method: 'hourly', billable: true };
        record.openDate ||= date;
        record.closedDate = record.status === 'closed' ? record.closedDate || date : '';
        if (record.status === 'pending') record.pendingDate ||= date;
        record.number = existing?.number ?? await store.nextNumber('matters');
        record.displayNumber = displayNumber(record.number, { format: settings.numbering.format, client, openDate: record.openDate });
      } else {
        const matter = group === 'tasks' && !record.matterId ? null : requireRecord('matters', record.matterId);
        if (group === 'tasks') {
          record.priority ??= 'normal';
          if (!record.name?.trim() || !['high', 'normal', 'low'].includes(record.priority)) throw new Error('Invalid task name or priority');
          record.done ??= false;
          record.completedAt = record.done ? record.completedAt || new Date().toISOString() : null;
        } else if (group === 'notes') {
          record.date ||= date;
          if (!record.subject?.trim()) throw new Error('Note needs a subject');
        } else {
          if (record.billId || !Number.isInteger(record.minutes) || record.minutes <= 0) throw new Error('Expected positive minutes on unbilled time');
          record.kind = 'time';
          record.date ||= date;
          record.userId ||= matter.responsibleId || store.all('users').find(u => u.active !== false)?.id;
          record.billable ??= matter.billing?.billable !== false;
          record.rateCents ??= rateFor({ matter, user: store.get('users', record.userId), client: store.get('contacts', matter.clientId), settings });
          if (!Number.isSafeInteger(record.rateCents) || record.rateCents < 0) throw new Error('Invalid hourly rate');
        }
      }
      return { record: store.put(group, record) };
    }
    const idArg = { id: 'string' };
    for (const [group, fields] of Object.entries(schemas)) {
      const label = group === 'activities' ? 'time entries' : group;
      const matches = record => group !== 'activities' || record.kind === 'time';
      function get(id) {
        const record = requireRecord(group, id);
        if (!matches(record)) throw new Error('Expected a time entry');
        return record;
      }
      add(group + '.list', 'List ' + label, {}, () => ({ records: store.all(group).filter(matches) }));
      add(group + '.get', 'Find a record in ' + label, idArg, ({ id }) => ({ record: get(id) }));
      add(group + '.add', 'Create a record in ' + label, fields, input => write(group, input));
      add(group + '.update', 'Edit ' + label, { ...idArg, patch: fields }, ({ id, patch }) => {
        const record = get(id);
        if (record.billId) throw new Error('Billed time is locked');
        return write(group, patch, record);
      });
      add(group + '.delete', 'Remove an unlinked record from ' + label, idArg, ({ id }) => {
        if (get(id).billId) throw new Error('Billed time is locked');
        checkDelete(group, id);
        return { record: store.remove(group, id) };
      });
    }
  });
  return { ...shortcuts, ...registry };
}
