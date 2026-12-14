# Fleet (`fleet`)

Read `help/database.md` with `app_help(app_id="fleet", topic="database")` before using `db_sql` with `database="fleet"`. Check relationships and revision fields before writing. No open window is required.


Vehicle fleet tracker for vehicles, drivers, maintenance logs, and fuel records. Control via `desktop_app_run(app_id="fleet", code)`.

## Exposed `app` API
- `app.overview()`: Vehicles, drivers, maintenance, and fuel logs.
- `app.getState()` / `app.store`: Full state and store instance.
