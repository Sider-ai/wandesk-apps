# Whiteboard (`whiteboard`)

Create diagrams and collaborative boards. Inspect canvas objects with `file.overview` and use `app_screenshot` to check spacing and overlaps.

Use `app` directly in asynchronous `app_run` code.

## Unified Command Registry (Discover Any Feature)

Whiteboard exposes a 2-layer Command Registry (`group.action`) across six groups — `file`, `edit`, `insert`, `format`, `arrange`, and `view`.

- `app.commands()` lists groups and command IDs.
- `app.commands(query)` returns parameter schemas for a group, several groups (`"insert,arrange"`), a keyword (`"connector"`), or `"all"`.
- `await app.exec(id, args)` runs a command. Use canvas coordinates and signed arrow offsets. The result identifies the command in `id` and the board in `boardId`.

**Rule** — Search `app.commands("<keyword>")` before claiming a feature is unsupported.

## Fast-Lane L1 Shortcuts

- `app.overview()` returns the board ID, title, item count, zoom, `canUndo`, and `canRedo`.
- `await app.undo(steps?)` and `await app.redo(steps?)` use the board's edit history.
- `await app.tool("list_boards")` and `await app.tool("open_board", { id })` list and open boards. All legacy tools remain available through `app.tools` and `app.tool`.
- `await app.tool("get_board")` summarizes items. Inspect `app.current.items` for full properties.
- `await app.saveToCloud(title?)` optionally renames the board and attempts to sync it. Check `cloudSynced` before reporting success.

## Example (Create, Connect & Save)

```js
await app.exec("file.create", { title: "Approval workflow", items: [
  { type: "rect", x: 80, y: 80, w: 160, h: 80, text: "Submit" },
  { type: "diamond", x: 340, y: 60, w: 180, h: 120, text: "Approved?" }
] });
await app.exec("insert.connector", { x: 240, y: 120, w: 100, h: 0 });
await app.exec("view.fit");
return await app.exec("file.save");
```

## Deep-Dive Topics (`app_help("whiteboard", topic)`)

- [Boards and objects](help/elements.md) (`elements`) Create, append, update, and delete objects; check IDs and the actual number written.
- [Layout and connectors](help/layout-connectors.md) (`layout-connectors`) Place nodes using canvas coordinates and calculate horizontal, vertical, and reverse arrows.
- [Sync and export](help/export.md) (`export`) Confirm cloud sync status and export images, PDFs, and editable files by board, selection, or frame.
