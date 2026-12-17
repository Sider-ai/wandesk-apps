# PDF Editor (`pdf`)

Open cloud PDFs, navigate and rotate pages, add notes, and fill forms. Use `app_screenshot` to verify rendered pages.

Use `app` directly in asynchronous `app_run` code.

## Unified Command Registry (Discover Any Feature)

PDF Editor exposes a 2-layer Command Registry (`group.action`) across six groups — `file`, `edit`, `page`, `view`, `annotate`, and `form`.

- `app.commands()` lists groups and command IDs.
- `app.commands(query)` returns parameter schemas for a group, several groups (`"page,view"`), a keyword (`"note"`), or `"all"`.
- `await app.exec(id, args)` runs a command. Page numbers start at 1. Zoom accepts factors from 0.25 to 4, `"fit"` for width, or `"page"` for the entire page.

**Rule** — Search `app.commands("<keyword>")` before claiming a feature is unsupported.

## Fast-Lane L1 Shortcuts

- `app.overview()` returns open status, path, name, page, pageCount, zoom, dirty, canUndo, and canRedo.
- `await app.openPath(path)` opens an absolute cloud path. `app.editor` is the live editor or null. Wait for `app.editor.ready` before inspecting a newly opened file.
- `await app.undo(steps?)` and `await app.redo(steps?)` use the editor's history.
- `await app.exec("form.list")` lists fields for `form.fill`. The PDF's permissions govern edits.
- `await app.editor.save()` waits for saving. Check `app.editor.dirty` afterward.

## Example (Open, Annotate & Save)

```js
if (app.overview().dirty) throw Error("Resolve pending changes first.");
await app.exec("file.open", { path: "/Documents/Report.pdf" });
await app.exec("page.goto", { page: 1 });
await app.exec("view.zoom", { zoom: "page" });
await app.exec("annotate.note", { x: 72, y: 144, text: "Verify this figure." });
return await app.exec("file.save");
```

## Deep-Dive Topics (`app_help("pdf", topic)`)

- [Opening and organizing pages](help/pages.md) (`pages`) Open a cloud-drive PDF, check editor status, and rotate, duplicate, and extract pages in the page grid.
- [Text markup and annotations](help/annotations.md) (`annotations`) Highlight, underline, strike through, or add notes; save and exchange annotations.
- [Forms, saving, and export](help/forms-export.md) (`forms-export`) Distinguish filling, design, flattening, and image export; wait for drafts and saves to finish.
