# Signatures (`signatures`)

Electronic document signing and template manager. Control via `desktop_app_run(app_id="signatures", code)`.

## Exposed `app` API
- `app.overview()`: Document count, template count, pending/signed documents, and templates.
- `app.listDocuments()` / `app.listTemplates()`
- `app.store`: Full Signatures store instance.
