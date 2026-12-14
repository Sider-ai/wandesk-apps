# Legal (`legal`)

Read `help/database.md` with `app_help(app_id="legal", topic="database")` before using `db_sql` with `database="legal"`. Check relationships and revision fields before writing. No open window is required.


Law practice and corporate legal matter manager for clients, matters, tasks, and billable time. Control via `desktop_app_run(app_id="legal", code)`.

## Exposed `app` API
- `app.overview()`: Settings, clients, matters, tasks, and time entries.
- `app.getState()`: Full legal state snapshot.
- `app.store`: Full Legal store instance.
