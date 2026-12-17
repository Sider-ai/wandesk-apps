import { createCommandRegistry } from '../../../shared/command-registry.js';
import { currentRoute, navigate, parse } from './ui/router.js';
import { today, parseISODate } from './core/dates.js';
import { blankItem, buildVisits, clientRecords, closeJob, createJob, jobToInvoice, removeDoc, reopenJob, setVisitComplete } from './core/workflow.js';

function checkDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || today(parseISODate(day)) !== day) throw new Error('Expected YYYY-MM-DD');
}

export function createCommands(store) {
  const overview = () => ({
    settings: store.state.settings,
    customers: store.all('clients').slice(0, 50),
    jobs: store.all('jobs').slice(0, 50),
    technicians: store.all('team').slice(0, 30),
  });
  const getState = () => store.state;
  async function saveToCloud() {
    await store.flush();
    if (store.pendingCount() || store.state.error) throw new Error(store.state.error || 'Changes still pending');
    return true;
  }

  function get(collection, id) {
    const record = store.get(collection, id);
    if (!record) throw new Error('Unknown ' + collection + ' ID: ' + id);
    return record;
  }

  const registry = createCommandRegistry((add) => {
    add('project.overview', 'Preview current records and settings', {}, overview);
    add('project.state', 'Read store state and sync status', {}, () => ({ state: getState() }));
    add('project.save', 'Flush pending changes', {}, async () => ({ saved: await saveToCloud() }));
    add('view.current', 'Read the current route', {}, () => ({ route: currentRoute() }));
    add('view.open', 'Navigate to an application route', { path: 'string, e.g. /jobs' }, ({ path }) => {
      if (typeof path !== 'string' || !path.startsWith('/') || parse(path).name === 'not-found') throw new Error('Unknown route');
      navigate(path);
      return { path };
    });

    function records(group, collection, fields, { defaults, validate, save, remove } = {}) {
      add(group + '.list', 'List ' + collection, {}, () => ({ records: store.all(collection) }));
      add(group + '.get', 'Look up one record in ' + collection, { id: 'string' }, ({ id }) => ({ record: get(collection, id) }));
      if (!fields) return;

      async function write(data, previous) {
        for (const key of Object.keys(data)) {
          if (!Object.hasOwn(fields, key)) throw new Error('Unsupported field: ' + key);
        }
        const row = { ...(previous || defaults?.()), ...structuredClone(data) };
        validate(row);
        const record = save ? await save(row, previous, data) : store.put(collection, row);
        return { record };
      }
      add(group + '.create', 'Create a record in ' + collection, fields, (data) => write(data));
      add(group + '.update', 'Patch supplied fields in ' + collection, { id: 'string', ...fields }, ({ id, ...data }) => write(data, get(collection, id)));
      add(group + '.delete', 'Delete one record from ' + collection, { id: 'string' }, ({ id }) => {
        const row = get(collection, id);
        if (remove) remove(row);
        else store.remove(collection, id);
        return { deletedId: id };
      });
    }

    records('team', 'team');
    records('invoices', 'invoices');
    records('clients', 'clients', { firstName: 'string?', lastName: 'string?', company: 'string?', notes: 'string?' }, {
      defaults: () => ({ phones: [], emails: [], properties: [], billingSame: true, tags: [] }),
      validate(row) {
        if (![row.firstName, row.lastName, row.company].some((s) => s?.trim())) throw new Error('Client name required');
        if (row.useCompanyName == null) row.useCompanyName = !!row.company;
      },
      remove({ id }) {
        if (Object.values(clientRecords(store, id)).some((rows) => rows.length)) throw new Error('Client has linked records');
        store.remove('clients', id);
      },
    });
    records('jobs', 'jobs', {
      clientId: 'client ID', title: 'string', instructions: 'string?', notes: 'string?',
      schedule: '{start: YYYY-MM-DD, repeat?, startTime?, endTime?}', assignees: 'team ID[]?',
      billing: 'on_completion | per_visit', items: '{name, qty, unitPrice}[]?',
    }, {
      validate(row) {
        get('clients', row.clientId);
        if (!row.title?.trim()) throw new Error('Job title required');
        if (row.billing && !['on_completion', 'per_visit'].includes(row.billing)) throw new Error('Invalid billing');
        if (row.schedule?.start) checkDate(row.schedule.start);
        if (row.schedule?.repeat && !['none', 'daily', 'weekly', 'monthly', 'yearly'].includes(row.schedule.repeat)) throw new Error('Invalid repeat interval');
        if (row.items && !Array.isArray(row.items)) throw new Error('Expected an array of items');
        for (const id of row.assignees || []) get('team', id);
      },
      save(row, previous, changes) {
        if (changes.items) row.items = changes.items.map((item) => ({ ...blankItem(), ...item }));
        if (!previous) return createJob(store, row);
        if (changes.schedule || changes.assignees) row.visits = buildVisits(row.schedule, row.assignees, previous.visits);
        return store.put('jobs', row);
      },
      remove: ({ id }) => removeDoc(store, 'jobs', id),
    });
    add('jobs.visit', 'Mark a visit complete or pending', { id: 'job ID', visitId: 'string', done: 'boolean, default true' }, ({ id, visitId, done = true }) => {
      if (!get('jobs', id).visits.some((v) => v.id === visitId) || typeof done !== 'boolean') throw new Error('Invalid visit or completion flag');
      return { record: setVisitComplete(store, id, visitId, done) };
    });
    for (const [action, run] of [['close', closeJob], ['reopen', reopenJob]]) {
      add('jobs.' + action, action + ' a job', { id: 'job ID' }, ({ id }) => ({ record: run(store, get('jobs', id).id) }));
    }
    add('jobs.invoice', 'Create an invoice for a job', { id: 'job ID' }, async ({ id }) => ({
      record: await jobToInvoice(store, get('jobs', id).id, { today: today() }),
    }));
  });
  return { store, overview, getState, saveToCloud, ...registry };
}
