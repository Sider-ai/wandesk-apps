# Shifts (`shifts`)

Team shift scheduling, conflict checks, and labor cost planner. Control via `desktop_app_run(app_id="shifts", code)`.

## Exposed `app` API
- `app.overview()`: Employees, shifts, and scheduling settings.
- `app.listEmployees()` / `await app.addEmployee({ name, role?, email?, phone?, hourlyRate?, color? })` / `await app.updateEmployee(id, patch)` / `await app.deleteEmployee(id)`
- `app.listShifts()` / `await app.addShift(data)` / `await app.updateShift(id, patch)` / `await app.deleteShift(id)`
- `app.store`: Full Shifts store instance.
