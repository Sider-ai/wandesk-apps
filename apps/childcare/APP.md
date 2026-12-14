# Childcare (`childcare`)

Read `help/database.md` with `app_help(app_id="childcare", topic="database")` before using `db_sql` with `database="childcare"`. Check relationships and revision fields before writing. No open window is required.


Childcare center manager for student records, rooms, staff, and daily attendance. Control via `desktop_app_run(app_id="childcare", code)`.

## Exposed `app` API
- `app.overview()`: Children, rooms, staff, and attendance logs.
- `app.getState()` / `app.store`: Full state and store instance.
