# Wiki (`wiki`)

Read `help/database.md` with `app_help(app_id="wiki", topic="database")` before using `db_sql` with `database="wiki"`. Check relationships and revision fields before writing. No open window is required.


Block-based knowledge base supporting spaces and nested page trees. Control via `desktop_app_run(app_id="wiki", code)`.

## Exposed `app` API
- `app.listSpaces()`: List personal and shared spaces.
- `await app.createPage(space, { parent?: parentPageId, title, kind?: 'page' })`: Create a root or nested child page (pass `null` for `space` to use the personal space).
- `app.openPage(space, pageId)`: Open a page in the editor.
- `app.ws` / `app.ui`: Underlying workspace and UI instances.

## Golden Pattern
```js
const root = await app.createPage(null, { title: 'Product Launch SOP' });
const child = await app.createPage(null, { parent: root.id, title: 'Pre-Launch Checklist' });
app.openPage(null, child.id);
return { rootId: root.id, childId: child.id };
```
