# Documents (`documents`)

Native rich-text Word processor supporting `.docx`, `.md`, and `.txt` with automatic cloud persistence and in-place hot reload (no need to close/reopen the window). Control via `desktop_app_run(app_id="documents", code)`.

> **Important:** Document body text is rendered on Canvas and is NOT in `document.body.innerText`. Always use `app.getText()` to verify rendered content.

## Exposed `app` API
- `app.overview()`: Returns view `kind`, open file `path`, `name`, title, and dirty state.
- `app.getText()`: Returns the full plain text currently rendered by the editor.
- `await app.readFile(path?)`: Read UTF-8 source of the open file (or specified path), returning `{ path, text }`.
- `await app.writeMarkdown(markdown, path?)`: Write complete Markdown to the current file (or path) and hot-reload the editor in place.
- `await app.replaceInFile(replacements, path?)`: Perform one or more exact replacements, save, and hot-reload in place.
  - `replacements`: `[{ find: "old", replace: "new", all?: true }]` (or a single object); returns `{ ok, path, changed, stats, length }`.
- `await app.reopen(path?)`: Hot-reload the current editor after underlying cloud file updates.
- `await app.openPath(path)`: Open a specific cloud file in the current window.

## Recommended Workflows
- **Create a new document**: Write full Markdown via `desktop_write_file("/Documents/<name>.md", content)`, then open via `desktop_action(action="open", app_id="documents", path="/Documents/<name>.md")`.
- **Targeted edits on an open document**:
```js
const res = await app.replaceInFile([
  { find: '$1.2M', replace: '$1.35M' },
  { find: '| South | 30 | 25.00% |', replace: '| South | 45 | 33.33% |' },
]);
const live = app.getText();
return { res, verified: live.includes('$1.35M') };
```
