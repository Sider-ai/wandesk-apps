# Presentation (`presentation`)

Native 16:9 slide deck editor with undo (`Ctrl+Z`) and cloud persistence. Control via `desktop_app_run(app_id="presentation", code)`.

## Exposed `app` API
- `app.pres`: Live presentation model. **Always use `app.slides` or `app.P.getSlides(app.pres)` — never access `app.pres.slides`.**
- `app.slides`: Array of all slides (equivalent to `app.P.getSlides(app.pres)`).
- `app.env`, `app.P`, `app.THEMES`: Runtime environment, model helpers, and theme definitions.
- `app.overview()`: Returns file name, cloud path, save status, slide count, current index, theme, and text outline snapshot.
- `app.saveToCloud(nameOrPath?)` (alias `app.save`): Silently name and save `.pptx` directly to the user's cloud storage (no dialog). **Always call after creating or editing a deck.**
- `app.tool(name, args)`: Invoke all 23 native slide tools (including `save_cloud`).

## Golden Pattern
```js
await app.tool('apply_theme', { theme: 'cobalt' });
await app.tool('add_slide', { layout: 'title', position: 1, kicker: 'WANDESK', title: 'Product Overview', body: 'Instant browser cloud desktop' });
await app.tool('add_slide', { layout: 'columns', position: 2, title: 'Core Capabilities', columns: [{ heading: 'Native Suite', body: 'Docs, Sheets, Slides, Whiteboard' }, { heading: 'AI Code Direct', body: 'Complete tasks in one script' }] });
await app.tool('add_slide', { layout: 'content', position: 3, title: 'Next Steps', body: 'Ship fast\nScale ecosystem' });
if (app.slides.length > 3) await app.tool('delete_slides', { slides: [4] });
await app.saveToCloud('Product Overview');
return app.overview();
```

## Tool Reference (`await app.tool(name, args)`)
### Read & Navigate
- `get_presentation`: `{}` — Slide count, theme, and per-slide outline.
- `read_slide`: `{ slide: 1 }` — Full object list (1-based) with `id`, bounds, text, and table data.
- `find_text`: `{ query: "keyword", match_case?: false }`
- `select`: `{ slide: 1, ids?: ["id1"] }`

### Slide Management
- `add_slide`: `{ layout: "title" | "content" | "columns" | "section" | "blank", position?, title?, body?, kicker?, columns?, footer?, notes? }`
- `duplicate_slide`: `{ slide: 1, position?: 2 }`
- `move_slide`: `{ slide: 2, to: 1 }`
- `delete_slides`: `{ slides: [1] }` (must keep at least 1 slide)
- `set_notes`: `{ slide: 1, notes: "Speaker notes..." }`
- `apply_theme`: `{ theme: "cobalt" | "slate" | "emerald" | "terracotta" | "midnight" | "plum" }`
- `save_cloud`: `{ name?: "Deck Title", path?: "Presentations/Deck.pptx" }`

### Object Editing
- `set_text`: `{ slide: 1, id: "obj_id", text: "New text" }`
- `add_table`: `{ slide: 2, rows: [["Metric", "Q1", "Q2"], ["Revenue", "$1.2M", "$1.85M"]], header_row?: true, x?: 0.8, y?: 1.8, w?: 11.7, h?: 3.6 }`
- `add_text`: `{ slide: 2, text: "Caption", x: 1, y: 5.5, w: 6, h: 1 }`
- `add_shape`: `{ slide: 2, shape: "roundRect" | "rect" | "ellipse", text?: "Node", x: 1, y: 2, w: 3, h: 1.5 }`
- `format_text`: `{ slide: 1, ids: ["obj_id"], bold?: true, size?: 24, color?: "#1d4ed8", align?: "left" | "center" | "right" }`
- `replace_text`: `{ find: "old", replace: "new" }`
- `delete_objects`: `{ slide: 1, ids: ["obj_id"] }`
