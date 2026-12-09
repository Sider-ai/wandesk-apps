# Whiteboard (`whiteboard`)

Native infinite-canvas whiteboard for architecture diagrams, flowcharts, mindmaps, kanban boards, and brainstorming. Supports `Ctrl+Z` undo and automatic cloud sync. Control via `desktop_app_run(app_id="whiteboard", code)`.

> **Important:** Canvas content is NOT in `document.body.innerText`. Use `app.tool('get_board')` to inspect items.

## Exposed `app` API
- `app.current`: Active board object (`id`, `title`, `items`).
- `app.boards`: Array of all boards.
- `app.mutate(() => { ... })`: Zero-argument callback that mutates `app.current.items`, records undo, redraws, and saves (**takes NO parameter** — do not write `mutate(b => ...)`).
- `app.draw()`, `app.fit()`, `app.save()`: Redraw, fit viewport, local save.
- `app.saveToCloud(title?)`: Optionally rename and sync the current board to cloud storage (`create_board`, `add_items`, `update_items`, `delete_items` also auto-sync when signed in).
- `app.tool(name, args)`: Invoke all 8 built-in whiteboard tools.

## Golden Pattern
```js
return await app.tool('create_board', {
  title: 'Approval Flowchart',
  items: [
    { type: 'text', x: 80, y: 40, w: 500, h: 48, fontSize: 28, text: 'Approval Flowchart' },
    { type: 'rect', x: 80, y: 140, w: 180, h: 80, color: '#dbeafe', text: 'Submit Request' },
    { type: 'arrow', x: 260, y: 180, w: 90, h: 0 },
    { type: 'rect', shape: 'diamond', x: 350, y: 120, w: 180, h: 120, color: '#fef08a', text: 'Amount Check' },
    { type: 'arrow', x: 530, y: 180, w: 120, h: 0, text: '> $50k' },
    { type: 'rect', x: 650, y: 140, w: 180, h: 80, color: '#ede9fe', text: 'VP Approval' },
    { type: 'arrow', x: 440, y: 240, w: 0, h: 100, text: '<= $50k' },
    { type: 'rect', x: 350, y: 340, w: 180, h: 80, color: '#dcfce7', text: 'Finance Payout' },
    { type: 'arrow', x: 740, y: 220, w: -210, h: 160, lineType: 'elbow', text: 'Approved' },
  ],
});
```

## Item Schema (`items` array)
- **Base `type`**: `"text"` | `"rect"` | `"ellipse"` | `"note"` | `"arrow"`.
- **Native flowchart / architecture `shape`** (with `type: "rect"`, or shorthand `type: "diamond"`):
  - Flowchart: `"diamond"`, `"terminator"`, `"parallelogram"`, `"cylinder"`, `"hexagon"`, `"triangle"`, `"document"`.
  - Architecture: `"cloud"`, `"server"`, `"queue"`, `"api"`, `"container"`, `"browser"`, `"actor"`.
- **Arrows (`type: "arrow"`)**:
  - Start `(x, y)`, end `(x + w, y + h)`; `w` and `h` **support `0` and negative values** (e.g. right `{ w: 100, h: 0 }`, down `{ w: 0, h: 90 }`, left `{ w: -160, h: 0 }`).
  - `lineType`: `"straight"` (default) | `"elbow"` | `"curved"`.
  - `startCap` / `endCap`: `"none"` | `"arrow"`.
  - `text`: Optional inline label rendered directly on the connector.
- **Layout & Colors**: Keep `x: 80..1400`, `y: 60..900`, horizontal gap `>= 80px`, vertical gap `>= 70px`, `fontSize: 10..72`.

## Tool Reference (`await app.tool(name, args)`)
- `list_boards`: `{}` — List all boards and `currentId`.
- `get_board`: `{}` — Read all items of the active board.
- `create_board`: `{ title: "Architecture", items: [...] }` — Create, open, fit, and cloud-sync a board.
- `open_board`: `{ id: "<board-id>" }` — Switch to an existing board.
- `add_items`: `{ items: [...] }` — Append items to the active board.
- `update_items`: `{ updates: [{ id, text?, color?, x?, y?, w?, h?, fontSize? }] }`
- `delete_items`: `{ ids: ["ai_xxx"] }`
- `save_cloud`: `{ title?: "Board Title" }` — Rename (optional) and sync to cloud storage.
