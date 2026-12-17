# Property Management (`property-management`)

Use `app_run(app_id="property-management", code)` in the open app. Manage properties, units, tenants and maintenance orders. Inspect occupancy and lease status.

## Unified Command Registry

**L1 shortcuts.** `app.overview()` previews settings and records. `app.getState()` returns live store state.
`app.store` exposes the original store. `await app.saveToCloud()` flushes pending writes to the active backend.

**L2 discovery and execution.** `app.commands()` returns the count and IDs by group.
Use `app.commands("properties")` for schemas, comma-separated groups for several, a keyword for search, or `"*"` for all.
`await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.
Use `project.overview`, `project.state`, and `project.save` for the shortcut operations.
Use `view.current` to read the route or `view.open` with `{ path: "/properties" }` to navigate.
Pass fields directly to `.create`. For `.update`, pass the record ID as `id` alongside changed fields.
Read `record.id` from a write result. The top-level `id` identifies the command. Lists return `records`.

## Constants & Direct-Build Reference (Zero-Probe)

- A property requires a name and defaults to active, `multi-family`, with zero reserve. Other types are `single-family`, `condo`, `townhome`, `office`, `retail`, `industrial`, `mixed-use`, `storage`, and `parking`.
- Create units explicitly with a property ID and unique name. Market rent defaults to zero cents. Beds, baths and square footage start as null.
- Work orders require a title and property ID. They start as `new`, with `normal` priority and a due date seven days ahead. Priorities are `low`, `normal`, `high`, and `urgent`.
- `properties.occupancy` and `leases.status` accept an optional YYYY-MM-DD date, defaulting to today. Lease statuses are `draft`, `future`, `active`, and `past`.
- In one run, add a property, unit and linked repair order.

```js
const { record: site } = await app.exec('properties.create', { name: 'Maple Court' });
const { record: unit } = await app.exec('units.create', { propertyId: site.id, name: '101', marketRent: 125000 });
await app.exec('maintenance.create', { propertyId: site.id, unitId: unit.id, title: 'Fix tap' });
await app.exec('project.save');
```

## Database

Before using `db_sql` with `database="property-management"`, read `help/database.md` via
`app_help(app_id="property-management", topic="database")`. Check relationships and revisions before writing.
Database access works without an open window.
