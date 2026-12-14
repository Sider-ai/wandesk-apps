# Childcare (`childcare`)

Read `help/database.md` with `app_help(app_id="childcare", topic="database")` for read-only Space queries before opening a window.


Childcare center manager for student records, rooms, staff, and daily attendance. Control via `desktop_app_run(app_id="childcare", code)`.

## Exposed `app` API
- `app.overview()`: Children, rooms, staff, and attendance logs.
- `app.getState()` / `app.store`: Full state and store instance.
