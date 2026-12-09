# Field Service (`field-service`)

Field service dispatch manager for customers, work orders (`jobs`), technicians, and completion records. Control via `desktop_app_run(app_id="field-service", code)`.

## Exposed `app` API
- `app.overview()`: Settings, customers, jobs, and technicians.
- `app.getState()` / `app.store`: Full state and store instance.
