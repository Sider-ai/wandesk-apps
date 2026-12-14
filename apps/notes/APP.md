# Notes (`notes`)

Read `help/database.md` with `app_help(app_id="notes", topic="database")` before using `db_sql` with `database="notes"`. Check relationships and revision fields before writing. No open window is required.


Multi-notebook, multi-section rich-text cloud notes app. Control via `desktop_app_run(app_id="notes", code)`.

## Exposed `app` API
- `app.listNotebooks()`: List all notebooks.
- `app.createNotebook(name, opts?)`: Create a notebook.
- `app.createSection(notebookId, { name, color? })`: Create a section inside a notebook.
- `app.createPage(sectionId, { title, outlines? })`: Create a page inside a section.
- `app.openPage(pageId)`: Open and focus a page.
- `app.store` / `app.ui`: Underlying store and UI instances.

## Golden Pattern
```js
const nb = app.createNotebook('Work Notes');
const sec = app.createSection(nb.id, { name: '2026 Q4' });
const page = app.createPage(sec.id, { title: 'Weekly Sync Minutes' });
app.openPage(page.id);
return { notebookId: nb.id, sectionId: sec.id, pageId: page.id };
```
