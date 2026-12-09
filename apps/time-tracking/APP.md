# Time Tracking (`time-tracking`)

Project time logger, live timer, and billable hours summary. Control via `desktop_app_run(app_id="time-tracking", code)`.

## Exposed `app` API
- `app.store`: Underlying `Store` instance (clients, projects, time entries, timers, summaries).
- `app.projects` / `app.entries` / `app.clients`: Current projects, time entries, and clients.
