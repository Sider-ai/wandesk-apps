# API Client (`api-client`)

HTTP/REST API client (Postman / Bruno style) with request collections, environments, headers/body editor, and history. Control via `desktop_app_run(app_id="api-client", code)`.

## Exposed `app` API
- `app.overview()`: Collections, environments, active environment ID, and history count.
- `app.listCollections()` / `app.listEnvironments()` / `app.listHistory()`
- `app.ws` / `app.app`: Workspace model and main app controller.
