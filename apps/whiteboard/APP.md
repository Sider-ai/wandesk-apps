# Whiteboard (`whiteboard`)

Use `await app.exec(id, args)` inside asynchronous `app_run` code. Commands throw on failure. Board commands return the command ID in `id` and the board identifier in `boardId`.

## Constants & Direct-Build Reference (Zero-Probe)

- Use unscaled canvas pixels relative to board origin (0, 0). Positive x goes right and positive y goes down. A node starts at its top-left corner. Pan and zoom affect only the view.
- Node types are `note` (fallback), `rect`, `ellipse`, and `text`. Custom types such as `diamond` become shaped rectangles. Default width and height are 220 by 140 px, or 320 by 48 for text. Minimum size is 40 by 24.
- Join two items by ID: `{type:"arrow", startId, endId, lineType:"elbow", text:"yes"}`. Ends land on the item borders and follow when an item moves. Give nodes an `id` first. Prefer this to coordinates in every diagram. Set `color`, `lineWidth` (1 to 12, default 2.5) and `lineStyle` (`solid`, `dashed`, `dotted`) to make a path stand out.
- An `elbow` turns halfway between the two ends. Lines do not route around other items: place the nodes in columns by order, 120 px or more apart, so that no node lies between two joined ones, and give long links a free lane above or below.
- A free `arrow` runs from (x, y) to (x + w, y + h). Supply all four numbers. Signed offsets allow reverse arrows. Use `lineType` of `straight` (default), `elbow`, or `curved`. Each cap accepts `none` or `arrow`. Defaults are `startCap: "none"` and `endCap: "arrow"`.
- Use `color` in `#RRGGBB`. Default fills are note `#fef08a`, rect `#dbeafe`, and ellipse `#dcfce7`. Default text and arrow color fields are `#0f172a` and `#475569`.
- Light and dark canvas backgrounds are `#f3f4f6` and `#19212d`. Template fills include `#f6e7a4`, `#d9e9d2`, `#dce5f7`, `#eadcf0`, `#f3d6c8`, and `#ffffff`. Template stroke colors include `#a2aaa0` and `#337ab7`.
- Set `fontSize` in whole pixels from 10 to 72. Defaults are 28 for text, 16 for arrow labels, and 19 for notes and shapes.

Leave at least 100 px between joined nodes, 120 where the arrow has a label. In one `app_run`, create all final nodes and connectors, fit the view, then call `saveToCloud` and check `cloudSynced`. Skip test shapes. For larger boards, append batches of up to 200 items with `insert.items` before fitting.

## Review workflow in a new board

```js
await app.exec("file.create", { title: "Document review", items: [
  { id: "draft", type: "rect", x: 80, y: 80, w: 180, h: 80, text: "Draft", color: "#dce5f7" },
  { id: "ok", type: "diamond", x: 380, y: 60, w: 180, h: 120, text: "Approved?", color: "#f6e7a4" },
  { id: "publish", type: "ellipse", x: 680, y: 80, w: 180, h: 80, text: "Publish", color: "#d9e9d2" },
  { type: "arrow", startId: "draft", endId: "ok" },
  { type: "arrow", startId: "ok", endId: "publish", text: "Yes" },
  { type: "arrow", startId: "ok", endId: "draft", lineType: "curved", text: "No" }
] });
await app.exec("view.fit");
const saved = await app.saveToCloud();
if (!saved.cloudSynced) throw Error("Cloud sync unconfirmed for " + saved.id);
return saved;
```

## Editing an existing board

- `await app.exec("file.list_boards")` lists boards. Open one with `await app.exec("file.open", {id})`. Use `await app.exec("file.overview")` for item IDs and geometry.
- `await app.exec("insert.items", {items})` appends to the open board. `await app.saveToCloud(title)` also renames it.
- `app.commands("insert,arrange")` lists schemas for those groups. Use `app.commands("all")` for the full registry. History shortcuts are `await app.undo()` and `await app.redo()`.

## Deep-Dive Topics (`app_help("whiteboard", topic)`)

- [Boards and objects](help/elements.md) (`elements`) Create, append, update, and delete objects; check IDs and the actual number written.
- [Layout and connectors](help/layout-connectors.md) (`layout-connectors`) Place nodes using canvas coordinates and calculate horizontal, vertical, and reverse arrows.
- [Sync and export](help/export.md) (`export`) Confirm cloud sync status and export images, PDFs, and editable files by board, selection, or frame.
