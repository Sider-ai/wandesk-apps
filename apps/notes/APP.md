# Notes (`notes`)

Organize notebooks, groups, sections and pages. Edit rich text and ink, search across unlocked sections, and recover deleted notes.

Use `app` directly in asynchronous `app_run` code.

## Unified Command Registry (Discover Any Feature)

Notes exposes a 2-layer Command Registry (`group.action`) across `note`, `folder`, `search`, `view`, `editor`, and `trash`.

- `app.commands()` lists groups and command IDs.
- `app.commands(query)` returns parameter schemas for `"all"`, a group, comma-separated groups such as `"folder,note"`, or a keyword such as `"table"`.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Use `result.note.id` to target a page. Invalid requests throw errors.

**Rule** — Call `app.commands("<keyword>")` before reporting that a capability is unsupported.

Use `folder.list` to locate sections. Scope searches with `"all"`, `"notebook:<id>"`, `"section:<id>"` or `"page:<id>"`. Supplying `text`, `html` or `outlines` to `note.update` replaces the page's text blocks. Omit all three to keep them.

Editor commands act on the current page or selection. Some open interactive dialogs. Menu-only commands such as `editor.export` list options when called without arguments. Pass the chosen label as `option`.

## Fast-Lane L1 Shortcuts

- `app.listNotebooks()` and `app.createNotebook(name, opts?)` list and create notebooks.
- `app.createSection(notebookId, { name, color? })` creates a section.
- `app.createPage(sectionId, { title, outlines? })` creates a page.
- `await app.openPage(pageId)` opens a page. `app.store` and `app.ui` expose the store and controller.

## Example (Write, Open and Find a Page)

```js
const { notebook } = await app.exec("folder.create_notebook", { name: "Work" });
const { section } = await app.exec("folder.create_section", {
  notebookId: notebook.id, name: "Meetings"
});
const { note } = await app.exec("note.create", {
  sectionId: section.id, title: "Weekly sync", text: "Review the release checklist."
});
await app.exec("note.open", { id: note.id });
await app.exec("note.flush");
return await app.exec("search.find", { scope: "section:" + section.id, query: "release" });
```

## Deep-Dive Topics (`app_help("notes", topic)`)

- [Database](help/database.md) (`database`) Read before using `db_sql` with `database="notes"`. Check relationships and revisions before writing. No open window is required.
