# Childcare (`childcare`)

Childcare center manager for student records, rooms, staff, and daily attendance. Control via `desktop_app_run(app_id="childcare", code)`.

## Exposed `app` API
- `app.overview()`: Children, rooms, staff, and attendance logs.
- `app.getState()` / `app.store`: Full state and store instance.
