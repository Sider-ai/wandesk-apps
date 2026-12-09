# Survey (`survey`)

Online form and survey builder with live preview and response analytics. Control via `desktop_app_run(app_id="survey", code)`.

## Exposed `app` API
- `app.ui`: Main app controller (same as `window.__surveys`, supporting survey creation, question editing, and preview).
- `app.backend`: Underlying storage and auth backend.
