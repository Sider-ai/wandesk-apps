import { createCommandRegistry } from '../../../shared/command-registry.js';
import { todayISO } from './lib/time.js';

function date(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value) throw new Error('Expected YYYY-MM-DD');
  return value;
}

function fields(input, schema) {
  const patch = {};
  for (const key of Object.keys(schema)) {
    const value = input[key];
    if (value === undefined) continue;
    if (key === 'rate' && value === null) { patch.rate = null; continue; }
    if (typeof value !== schema[key].split('?')[0]) throw new Error('Invalid ' + key);
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) throw new Error('Invalid ' + key);
    patch[key] = typeof value === 'string' ? value.trim() : value;
  }
  if (patch.name === '') throw new Error('Name required');
  if ('currency' in patch && !/^[A-Z]{3}$/.test(patch.currency)) throw new Error('Expected currency code');
  if ('seconds' in patch && (!Number.isSafeInteger(patch.seconds) || !patch.seconds)) throw new Error('Expected positive whole seconds');
  return patch;
}

export function timeCommands(store) {
  const timer = () => ({ timer: store.timer, seconds: store.elapsedSeconds() });
  const overview = () => ({
    clients: store.clients.length, projects: store.projects.length, ...timer(),
    pending: store.pendingWrites(), currency: store.settings.currency,
  });
  const saveToCloud = async () => {
    const flushed = await store.flushPending();
    return { flushed, pending: store.pendingWrites() };
  };
  function active(kind, id) {
    const item = store[kind](id);
    if (!item || item.archived) throw new Error('Expected active ' + kind);
    return item;
  }
  function range({ from = todayISO(), to = from }) {
    if (date(from) > date(to)) throw new Error('Reversed date range');
    return store.entriesBetween(from, to);
  }
  async function lookup({ id, date: day }) {
    const entry = (await range({ from: date(day) })).find(e => e.id === id);
    if (!entry) throw new Error('Entry not found');
    return entry;
  }
  const work = { projectId: 'string?', task: 'string?', notes: 'string?', billable: 'boolean?' };
  const duration = { ...work, seconds: 'number?', rate: 'number?' };
  function workFields(args, schema, creating = false) {
    const patch = fields(args, schema);
    if (creating || 'projectId' in patch) {
      const project = active('project', patch.projectId);
      if (creating) patch.billable ??= project.billable;
    }
    return patch;
  }
  const dates = { from: 'YYYY-MM-DD?', to: 'YYYY-MM-DD?' };
  const key = { id: 'string', date: 'YYYY-MM-DD' };
  return {
    store, overview, saveToCloud,
    get projects() { return store.projects || []; },
    get clients() { return store.clients || []; },
    get entries() { return store.entries || []; },
    ...createCommandRegistry(add => {
      add('tracking.overview', 'Inspect counts, currency and timer', {}, overview);
      add('tracking.save', 'Retry pending cloud writes', {}, saveToCloud);
      for (const kind of ['client', 'project']) {
        const suffix = kind === 'client' ? 'Client' : 'Project';
        const schema = { name: 'string?', rate: 'number?', ...(kind === 'client'
          ? { currency: 'string?' } : { clientId: 'string?', billable: 'boolean?' }) };
        add(kind + '.list', 'List active and archived ' + kind + 's', {}, () => ({ [kind + 's']: store[kind + 's'] }));
        add(kind + '.add', 'Create a ' + kind, { ...schema, name: 'string', ...(kind === 'project' && { clientId: 'string' }) }, async args => {
          const values = fields(args, schema);
          if (!values.name) throw new Error('Name required');
          if (kind === 'project') active('client', values.clientId);
          return { [kind]: await store['add' + suffix](values) };
        });
        add(kind + '.update', 'Edit a ' + kind, { id: 'string', ...schema }, async args => {
          active(kind, args.id);
          const patch = fields(args, schema);
          if ('clientId' in patch) active('client', patch.clientId);
          await store['update' + suffix](args.id, patch);
          return { [kind]: store[kind](args.id) };
        });
        add(kind + '.archive', 'Archive or restore a ' + kind, { id: 'string', archived: 'boolean?' }, async ({ id, archived = true }) => {
          if (!store[kind](id) || typeof archived !== 'boolean') throw new Error('Invalid archive request');
          await store['archive' + suffix](id, archived);
          return { [kind]: store[kind](id) };
        });
      }
      add('entry.list', 'List entries in an inclusive date range', dates, async args => ({ entries: await range(args) }));
      add('entry.add', 'Log a duration', { ...duration, projectId: 'string', seconds: 'number', date: 'YYYY-MM-DD?' }, async args => {
        const values = workFields(args, duration, true);
        if (!values.seconds) throw new Error('Duration required');
        return { entry: await store.addEntry({ ...values, date: date(args.date ?? todayISO()) }) };
      });
      add('entry.update', 'Edit or move an entry using its original date', { ...key, ...duration, newDate: 'YYYY-MM-DD?' }, async args => {
        const entry = await lookup(args);
        const patch = workFields(args, duration);
        if (patch.seconds) Object.assign(patch, store.durationPatch(entry, patch.seconds));
        if (args.newDate !== undefined) patch.date = date(args.newDate);
        return { entry: await store.updateEntry(entry.id, entry.date, patch) };
      });
      add('entry.delete', 'Delete an unlocked entry', key, async args => {
        const entry = await lookup(args);
        return { entry: await store.deleteEntry(entry.id, entry.date) };
      });
      add('timer.status', 'Read elapsed seconds', {}, timer);
      add('timer.start', 'Start timing a project', { ...work, projectId: 'string' }, async args => {
        if (store.timer) throw new Error('Timer already running');
        await store.startTimer(workFields(args, work, true));
        return timer();
      });
      add('timer.update', 'Retag the running timer', work, async args => {
        if (!store.timer) throw new Error('No running timer');
        return { timer: await store.retagTimer(workFields(args, work)) };
      });
      add('timer.stop', 'Stop and record elapsed time', {}, async () => {
        if (!store.timer) throw new Error('No running timer');
        return { entry: await store.stopTimer() };
      });
      add('timer.discard', 'Cancel without recording time', {}, async () => {
        await store.discardTimer();
        return timer();
      });
      add('report.summary', 'Summarize time and charges by currency', dates, async args => {
        const entries = await range(args);
        const { seconds, billableSeconds } = store.totals(entries);
        return { seconds, billableSeconds, amounts: store.amountsByCurrency(entries) };
      });
      add('view.show', 'Navigate to a workspace', { view: 'timer|timesheet|reports|projects|settings' }, ({ view }) => {
        if (!['timer', 'timesheet', 'reports', 'projects', 'settings'].includes(view)) throw new Error('Invalid view');
        location.hash = view === 'timer' ? '#/' : '#/' + view;
        return { view };
      });
    }),
  };
}
