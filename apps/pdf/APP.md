# PDF Editor (`pdf`)

Open PDFs from cloud drive to organize pages, annotate, and fill out forms. Page content is displayed by the rendering layer; use screenshots to check the layout.

Use `app` directly in asynchronous `app_run` code.

## Common operations

- `await app.openPath(path)` opens a file by its absolute cloud-drive path and returns ok, path, and name.
- `app.editor` is the current editor object, or null when no file is open.
- `await app.editor.ready` waits for loading and initial view processing to finish.
- `app.editor.name` reads the filename; `app.editor.dirty` indicates whether changes remain pending.
- `await app.editor.save()` waits for saving to finish; then check dirty again.

Use the editor interface for page operations, annotations, forms, and downloads. The current public object has no general-purpose tool dispatch method.

## Example

```js
if (app.editor?.dirty) throw Error("Please resolve changes to the current file first");
const opened = await app.openPath("/Documents/Report.pdf");
const e = app.editor;
if (!e) throw Error("No PDF is open");
await e.ready;
return {path:opened.path,name:e.name,dirty:e.dirty};
```

## Guides

- [Opening and organizing pages](help/pages.md) (`pages`) Open a cloud-drive PDF, check editor status, and rotate, duplicate, and extract pages in the page grid.
- [Text markup and annotations](help/annotations.md) (`annotations`) Highlight, underline, strike through, or add notes; save and exchange annotations.
- [Forms, saving, and export](help/forms-export.md) (`forms-export`) Distinguish filling, design, flattening, and image export; wait for drafts and saves to finish.
