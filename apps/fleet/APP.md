# Fleet (`fleet`)

Use `app_run(app_id="fleet", code)` in the open app. Manage vehicles, driver contacts and fuel entries. Inspect assignments and service history.

## Unified Command Registry

**L1 shortcuts.** `app.overview()` previews settings and records. `app.getState()` returns live store state.
`app.store` exposes the original store. `await app.saveToCloud()` flushes pending writes to the active backend.

**L2 discovery and execution.** `app.commands()` returns the count and IDs by group.
Use `app.commands("vehicles")` for schemas, comma-separated groups for several, a keyword for search, or `"*"` for all.
`await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.
Use `project.overview`, `project.state`, and `project.save` for the shortcut operations.
Use `view.current` to read the route or `view.open` with `{ path: "/vehicles" }` to navigate.
Pass fields directly to `.create`. For `.update`, pass the record ID as `id` alongside changed fields.
Read `record.id` from a write result. The top-level `id` identifies the command. Lists return `records`.

## Constants & Direct-Build Reference (Zero-Probe)

- Vehicles require a name. Ownership starts as `owned`. The first configured status and type default to `active` and `Car` in a new fleet. Distance defaults to `mi` and can be configured as `km`.
- Built-in status IDs are `active`, `in_shop`, `out_of_service`, `inactive`, and `sold`. Use the fleet's configured IDs if customized.
- `vehicles.assign` takes a vehicle ID and contact ID. Its start date and the meter and fuel dates default to local today (YYYY-MM-DD).
- Fuel requires positive volume and a total in cents. Electric vehicles default to `charge`, others to `fuel`. A meter value also records a reading.
- In one run, register a vehicle and record its first fill.

```js
const { record: van } = await app.exec('vehicles.create', { name: 'Van 01', type: 'Van' });
await app.exec('fuel.create', { vehicleId: van.id, volume: 12, total: 4200, meter: 1500 });
await app.exec('project.save');
```

## Database

Before using `db_sql` with `database="fleet"`, read `help/database.md` via
`app_help(app_id="fleet", topic="database")`. Check relationships and revisions before writing.
Database access works without an open window.
