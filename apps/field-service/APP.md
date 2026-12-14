# Field Service (`field-service`)

Read `help/database.md` with `app_help(app_id="field-service", topic="database")` before using `db_sql` with `database="field-service"`. Check relationships and revision fields before writing. No open window is required.


Field service dispatch manager for customers, work orders (`jobs`), technicians, and completion records. Control via `desktop_app_run(app_id="field-service", code)`.

## Exposed `app` API
- `app.overview()`: Settings, customers, jobs, and technicians.
- `app.getState()` / `app.store`: Full state and store instance.
