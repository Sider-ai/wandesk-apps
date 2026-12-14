# Signatures (`signatures`)

Read `help/database.md` with `app_help(app_id="signatures", topic="database")` before using `db_sql` with `database="signatures"`. Check relationships and revision fields before writing. No open window is required.


Electronic document signing and template manager. Control via `desktop_app_run(app_id="signatures", code)`.

## Exposed `app` API
- `app.overview()`: Document count, template count, pending/signed documents, and templates.
- `app.listDocuments()` / `app.listTemplates()`
- `app.store`: Full Signatures store instance.
