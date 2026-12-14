# Records (`records`)

Read `help/database.md` with `app_help(app_id="records", topic="database")` before using `db_sql` with `database="records"`. Check relationships and revision fields before writing. No open window is required.


Cloud multi-view relational database (Airtable-style) supporting bases, tables, typed fields (text, number, select, multiselect, date, checkbox, currency, percent, email, url), and batch record writes. Control via `desktop_app_run(app_id="records", code)`.

## Exposed `app` API
- `app.listBases()`: List existing bases.
- `await app.createBase({ name, color?, icon? })`: Create and open a new base.
- `await app.openBase(id)`: Open a base and return its table/field schema.
- `app.base`: Active `Base` instance:
  - `app.base.tables`: Array of tables (`id`, `name`, `fields`, `ordered()`).
  - `app.base.addTable(name, { fields })`
  - `app.base.addField(tableId, { name, type, options? })` (`type`: `'text' | 'number' | 'select' | 'multiselect' | 'date' | 'checkbox' | 'currency' | 'percent' | 'email' | 'url'`; select/multiselect accept `options: { choices: [{ id, name, color }] }`)
  - `app.base.createRecords(tableId, cellsList)` (`[{ [fieldId]: value }, ...]`)
  - `app.base.setCell(tableId, recId, fieldId, value)` / `app.base.deleteRecords(tableId, ids)`

## Golden Pattern
```js
const entry = await app.createBase({ name: 'Q1 Enterprise Pipeline', color: 'blue' });
const base = app.base;
const table = base.tables[0];
const fRegion = base.addField(table.id, { name: 'Region', type: 'select' });
const fAmount = base.addField(table.id, { name: 'Amount', type: 'number' });
const nameFieldId = table.fields[0].id;
const ids = base.createRecords(table.id, [
  { [nameFieldId]: 'Acme Corp', [fRegion.id]: 'East', [fAmount.id]: 120000 },
]);
return { baseId: entry.id, tableId: table.id, created: ids.length };
```
