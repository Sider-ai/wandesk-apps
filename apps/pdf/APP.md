# PDF Editor (`pdf`)

PDF reader, annotator, highlighter, signer, and page editor. Control via `desktop_app_run(app_id="pdf", code)`.

## Exposed `app` API
- `await app.openPath(path)`: Open a PDF directly from the user's Wandesk cloud storage (e.g. `'/Documents/report.pdf'`).
- `app.editor`: Live `Editor` instance of the currently open PDF (`null` when no file is open).
