# Records (`records`)

Manage bases, typed fields, rows and views. Run JavaScript with `app_run(app_id="records", code)`.

Before using `db_sql` with `database="records"`, read [the database guide](help/database.md) and check relationships and revisions.

## Unified Command Registry

**L1 shortcuts** — `app.overview()`, `app.listBases()`, `await app.createBase(options)`, `await app.openBase(id)`, `await app.saveToCloud()`, `app.undo()` and `app.redo()`. Access `app.store`, `app.ui` and the live `app.base` directly. Use `app.base.tableList()` for ordered tables. `app.base.tables` is a Map.

**L2 discovery and execution**
- `app.commands()` returns `{ total, groups: { group: [ids] } }`.
- Pass a group, comma-separated groups such as `'table,record'`, `'all'` or `'*'` for `{ commands: [{ id, group, summary, args }] }`.
- A keyword matches IDs, groups, summaries and argument names, ignoring case.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.

## Constants & Direct-Build Reference (Zero-Probe)

- `base.create` opens the new base and returns `baseId` and `tables`. Defaults are `Untitled base`, color `blue` and icon `table`.
- `Table 1` starts with `Name` (text), `Notes` (longText), `Status` (singleSelect with Todo, In progress and Done) and `Grid view`.
- Field types include `text`, `number`, `currency`, `percent`, `checkbox`, `date`, `singleSelect` and `multipleSelect`. Select fields use `options.choices` entries with `id`, `name` and `color`. Store choice IDs, using an array for multiple selections.
- View types are `grid` (default), `calendar`, `gallery`, `kanban`, `timeline`, `list` and `form`. `export.csv` returns CSV text for a table or a specified `viewId`.
- Use the returned schema to key each row by field ID. `record.create` returns `ids`. Pass one as `recordId` to `record.setCell`.

```js
const { tables: [t] } = await app.exec('base.create', { name: 'Pipeline' });
const { fieldId } = await app.exec('field.create', { tableId: t.id, name: 'Amount', type: 'number' });
await app.exec('record.create', { tableId: t.id, cellsList: [{ [t.fields[0].id]: 'Acme', [fieldId]: 1200 }] });
return await app.exec('project.save');
```
