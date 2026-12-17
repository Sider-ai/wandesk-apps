import { createCommandRegistry } from '../../../shared/command-registry.js';
import { TYPES, PRIMARY_TYPES, isReadOnly } from './data/fields.js';
import { VIEW_ORDER } from './data/views.js';
import { exportRows } from './ui/exporter.js';
import { toCSV } from './lib/csv.js';

function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function createCommands({ ui, store }) {
  const base = () => {
    check(ui.page?.base, 'Open a base first');
    return ui.page.base;
  };
  const schema = () =>
    base()
      .tableList()
      .map(t => ({ id: t.id, name: t.name, fields: t.fields, views: t.views }));
  const listBases = () => store.index?.bases || [];
  const openBase = async id => {
    const entry = store.entry(id);
    check(entry && !entry.trashedAt, 'Unknown or trashed base');
    await ui.navigate(id, { replace: true });
    check(base().id === id, 'Could not open base');
    return { id, tables: schema() };
  };
  const createBase = async opts => {
    const id = await store.createBase(opts);
    await openBase(id);
    return store.entry(id);
  };
  const overview = () => ({
    bases: listBases().length,
    baseId: ui.page?.base?.id ?? null,
    tableId: ui.page?.tableId ?? null,
    viewId: ui.page?.viewId ?? null,
  });
  const saveToCloud = async () => {
    await Promise.all([...store.sessions.values()].map(s => s.flush()));
    await store.saveIndex();
    return true;
  };
  const undo = () => ({ changed: !!base().undo() });
  const redo = () => ({ changed: !!base().redo() });
  const table = id => {
    const t = base().table(id);
    check(t, 'Unknown table');
    return t;
  };
  const validateCells = (t, cells) => {
    for (const key of Object.keys(cells))
      check(t.field(key) && !isReadOnly(t.field(key)), 'Unknown or read-only field ' + key);
  };
  const target = { baseId: 'string' };
  const field = { fieldId: 'string' };
  const view = { viewId: 'string' };
  const name = { name: 'string' };
  return {
    ui,
    store,
    listBases,
    openBase,
    createBase,
    overview,
    saveToCloud,
    undo,
    redo,
    get base() {
      return ui.page?.base ?? null;
    },
    ...createCommandRegistry(add => {
      const onTable = (id, summary, args, run) =>
        add(id, summary, { tableId: 'string', ...args }, args => run(table(args.tableId), args));
      add('project.overview', 'Inspect active base, table and view', {}, overview);
      add('project.save', 'Flush open bases and catalog', {}, async () => ({ saved: await saveToCloud() }));
      add('history.undo', 'Undo the latest base edit', {}, undo);
      add('history.redo', 'Redo the last undone edit', {}, redo);
      add('base.list', 'List bases including trash', {}, () => ({ bases: structuredClone(listBases()) }));
      add(
        'base.create',
        'Create and open a base',
        { name: 'string?', color: 'string?', icon: 'string?' },
        async ({ name, color, icon }) => {
          const entry = await createBase({ name, color, icon });
          return { baseId: entry.id, tables: structuredClone(schema()) };
        },
      );
      add('base.open', 'Open a base and inspect its schema', target, async ({ baseId }) => ({
        baseId,
        tables: structuredClone((await openBase(baseId)).tables),
      }));
      add('base.rename', 'Rename a base', { ...target, ...name }, async ({ baseId, name }) => {
        check(store.entry(baseId) && name?.trim(), 'Expected base and name');
        await store.updateBase(baseId, { name });
      });
      for (const action of ['trash', 'restore']) {
        add('base.' + action, action === 'trash' ? 'Move base to trash' : 'Restore a trashed base', target, ({ baseId }) => {
          check(store.entry(baseId), 'Unknown base');
          store[action + 'Base'](baseId);
          if (ui.page?.base?.id === baseId && action === 'trash') ui.navigate('', { replace: true });
        });
      }
      add('table.list', 'Read table, field and view schemas', {}, () => ({ tables: structuredClone(schema()) }));
      add('table.create', 'Add a table', { ...name, fields: 'optional field definitions[]' }, ({ name, fields }) => {
        if (fields?.length)
          check(PRIMARY_TYPES.has(fields[0].type) && fields.every(f => Object.hasOwn(TYPES, f.type)), 'Invalid fields');
        return { tableId: base().addTable(name, { fields }) };
      });
      onTable('table.rename', 'Rename a table', name, (t, { name }) => {
        check(name?.trim(), 'Name required');
        base().apply({ t: 'table.set', id: t.id, patch: { name } });
      });
      onTable('table.delete', 'Remove a table and incoming links', {}, t => {
        check(base().tables.size > 1, 'Keep one table');
        base().apply({ t: 'table.del', id: t.id });
      });
      onTable(
        'field.create',
        'Add a typed field',
        { ...name, type: Object.keys(TYPES).join('|'), options: 'object?' },
        (t, { name, type, options }) => {
          check(Object.hasOwn(TYPES, type), 'Invalid field type');
          if (type === 'link') table(options?.tableId);
          return { fieldId: base().addField(t.id, { name, type, options }) };
        },
      );
      onTable(
        'field.update',
        'Change field name, description or options',
        { ...field, patch: 'object' },
        (t, { fieldId, patch }) => {
          check(
            t.field(fieldId) && Object.keys(patch).every(k => ['name', 'description', 'options'].includes(k)),
            'Invalid field patch',
          );
          base().updateField(t.id, fieldId, patch);
        },
      );
      onTable('field.delete', 'Delete a non-primary field', field, (t, { fieldId }) => {
        check(t.field(fieldId) && fieldId !== t.primary.id, 'Unknown or primary field');
        base().deleteField(t.id, fieldId);
      });
      onTable('record.list', 'Read ordered records with raw cells in c', {}, t => ({
        records: structuredClone(t.ordered()),
      }));
      onTable('record.create', 'Insert rows keyed by field ID', { cellsList: 'object[]' }, (t, { cellsList }) => {
        check(Array.isArray(cellsList) && cellsList.length, 'Expected rows');
        cellsList.forEach(c => validateCells(t, c));
        return { ids: base().createRecords(t.id, cellsList) };
      });
      onTable(
        'record.setCell',
        'Edit a cell or clear with null',
        { recordId: 'string', ...field, value: 'cell value' },
        (t, { recordId, fieldId, value }) => {
          check(t.record(recordId) && value !== undefined, 'Expected record and value');
          validateCells(t, { [fieldId]: value });
          base().setCell(t.id, recordId, fieldId, value);
        },
      );
      onTable('record.delete', 'Delete records by ID', { ids: 'string[]' }, (t, { ids }) => {
        check(
          ids.every(id => t.record(id)),
          'Unknown record',
        );
        base().deleteRecords(t.id, ids);
      });
      onTable('view.create', 'Add a view', { type: VIEW_ORDER.join('|'), ...name }, (t, { type = 'grid', name = type }) => {
        check(VIEW_ORDER.includes(type), 'Unknown view type');
        return { viewId: base().addView(t.id, type, name) };
      });
      onTable('view.open', 'Display a view', view, (t, { viewId }) => {
        check(t.view(viewId), 'Unknown view');
        ui.page.go(t.id, viewId);
      });
      onTable('view.update', 'Patch existing view settings', { ...view, patch: 'object' }, (t, { viewId, patch }) => {
        const v = t.view(viewId);
        check(v && Object.keys(patch).every(k => Object.hasOwn(v, k) && !['id', 'type'].includes(k)), 'Invalid view patch');
        base().updateView(t.id, viewId, patch);
      });
      onTable('view.delete', 'Remove a view', view, (t, { viewId }) => {
        check(t.view(viewId) && t.views.length > 1, 'Unknown or last view');
        base().apply({ t: 'view.del', table: t.id, id: viewId });
      });
      onTable('export.csv', 'Export a whole table or filtered view as CSV text', { viewId: 'string?' }, (t, { viewId }) => {
        check(viewId === undefined || t.view(viewId), 'Unknown view');
        return { csv: toCSV(exportRows(base(), t, t.view(viewId))) };
      });
    }),
  };
}
