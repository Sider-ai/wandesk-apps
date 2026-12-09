# Fleet (`fleet`)

Vehicle fleet tracker for vehicles, drivers, maintenance logs, and fuel records. Control via `desktop_app_run(app_id="fleet", code)`.

## Exposed `app` API
- `app.overview()`: Vehicles, drivers, maintenance, and fuel logs.
- `app.getState()` / `app.store`: Full state and store instance.
