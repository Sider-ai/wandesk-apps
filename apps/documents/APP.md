# Documents (`documents`)

Native rich-text Word processor supporting `.docx`, `.md`, and `.txt` with automatic cloud persistence, image embedding, and in-place hot reload. Control via `desktop_app_run(app_id="documents", code)`.

> **Important:** Document body text is rendered on Canvas and is NOT in `document.body.innerText`. Always use `app.getText()` (or `desktop_app_screenshot(app_id="documents")`) to verify rendered content.

## Exposed `app` API
- `app.overview()`: Returns view `kind`, open file `path`, `name`, `title`, and `dirty` state.
- `app.getText()`: Returns the full plain text currently rendered by the editor.
- `await app.writeMarkdown(markdown, path)`:
  - **Recommended one-shot way to create or replace a document (including `.docx` with images!)**.
  - Automatically embeds `![alt](/Pictures/...)` cloud images and `![alt](https://...)` URLs into real embedded document pictures.
  - When `path` ends with `.docx` (e.g. `"/Documents/report.docx"`), imports the Markdown + images into the rich editor and **immediately saves the `.docx` to cloud storage** (binding `app.overview().path` to `path`).
  - When `path` ends with `.md`, writes the `.md` file to cloud storage and hot-reloads the editor in place.
- `await app.saveAs(cloudPath, { overwrite = true }?)`:
  - Exports the currently open rich document as a real `.docx` and saves it directly to the specified cloud path (e.g. `"/Documents/report.docx"`), updating `app.overview().path`.
  - Returns `{ ok, path, name, size, images }`.
- `await app.insertImage(source, { widthPt?, heightPt?, widthCm?, alt? }?)`:
  - Inserts an image at the current caret position from a cloud path (`"/Pictures/photo.png"`), `https://` URL, or `data:image/...` URI.
  - Automatically preserves aspect ratio when only `widthPt` (or `widthCm`) is specified.
- `await app.readFile(path?)`: Read UTF-8 source of a text/Markdown file, returning `{ path, text }`.
- `await app.replaceInFile(replacements, path?)`: Perform exact text replacements on a `.md`/`.txt` file, save, and hot-reload in place.
  - `replacements`: `[{ find: "old", replace: "new", all?: true }]` (or a single object).
- `await app.openPath(path)` / `await app.reopen(path?)`: Open or hot-reload a cloud file in the current window.

## Recommended Workflows

### 1. Create a rich Word `.docx` (with headings, tables, and embedded images) in one call
```js
const md = `# 2026 Q3 Report

![Cover](/Pictures/cover.png)

## Summary
- Revenue grew **28%** YoY.
`;
const res = await app.writeMarkdown(md, '/Documents/Q3-Report.docx');
return res; // { ok: true, path: '/Documents/Q3-Report.docx', size: ..., images: 1 }
```

### 2. Insert an additional image and save
```js
await app.insertImage('/Pictures/chart.png', { widthPt: 400, alt: 'Sales Chart' });
return await app.saveAs('/Documents/Q3-Report.docx', { overwrite: true });
```

### 3. Targeted edits on an open `.md` document
```js
const res = await app.replaceInFile([
  { find: '$1.2M', replace: '$1.35M' },
]);
return { res, verified: app.getText().includes('$1.35M') };
```
