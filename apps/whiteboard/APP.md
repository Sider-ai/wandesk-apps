# Whiteboard (`whiteboard`)

Create flowcharts and collaborative boards. Read canvas objects with get_board and use screenshots to check layout and overlaps.

Use `app` directly in asynchronous `app_run` code.

## Common operations

- `await app.tool("list_boards")` lists boards and currentId.
- `await app.tool("open_board", {id})` opens the specified board.
- `await app.tool("get_board")` returns a summary of objects on the current board; see `app.current.items` for full properties.
- `await app.tool("create_board", {title,items})` creates and opens a board.
- `await app.tool("add_items", {items})` appends objects, creating a board if none is open.
- `await app.saveToCloud(title)` can rename the board and attempt to sync it; check cloudSynced.

## Example

```js
const items = [
  {type:"rect",x:80,y:80,w:160,h:80,text:"Submit"},
  {type:"arrow",x:240,y:120,w:100,h:0,endCap:"arrow"},
  {type:"diamond",x:340,y:60,w:180,h:120,text:"Approved?"}
];
return await app.tool("create_board",{title:"Approval workflow",items});
```

## Guides

- [Boards and objects](help/elements.md) (`elements`) Create, append, update, and delete objects; check IDs and the actual number written.
- [Layout and connectors](help/layout-connectors.md) (`layout-connectors`) Place nodes using canvas coordinates and calculate horizontal, vertical, and reverse arrows.
- [Sync and export](help/export.md) (`export`) Confirm cloud sync status and export images, PDFs, and editable files by board, selection, or frame.
