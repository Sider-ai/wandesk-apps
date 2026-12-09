# Photo Studio (`photo-studio`)

Native raster & PSD layer editor supporting canvases, gradient fills, shapes, text layers, layer styles, filters, and PNG/PSD export. Control via `desktop_app_run(app_id="photo-studio", code)`.

> **Important:** Canvas content is NOT in `document.body.innerText`. Never click menu dialogs to create documents or text; always use the atomic `app.tool(...)` API below.

## Exposed `app` API
- `app.editor`: Live Photo Studio `Editor` instance.
- `app.tool(name, args)`: Invoke atomic canvas/layer/command tools (`app.tools`).
- `app.script(method, ...args)`: Direct access to `ScriptHost` APIs (e.g. `documents.list`, `layers.list`, `layers.setStyle`, `layers.setText`, `documents.export`).

## Golden Pattern (One-Script Banner)
```js
await app.tool('new_document', { name: 'Launch Banner', width: 1200, height: 630, background: '#0b1b3a' });
await app.tool('fill_gradient', {
  name: 'Deep Blue Gradient',
  angle: 135,
  stops: [
    { offset: 0, color: '#07142b' },
    { offset: 0.55, color: '#0f2d5e' },
    { offset: 1, color: '#1e4fa3' },
  ],
});
await app.tool('add_text_layer', { name: 'Title', text: 'Wandesk 2.0 Launch', size: 72, color: '#ffffff', bold: true, align: 'center', y: 210 });
await app.tool('add_text_layer', { name: 'Subtitle', text: 'Cloud AI Native Desktop OS', size: 30, color: '#cbd5e1', align: 'center', y: 315 });
await app.tool('add_rect', { name: 'Bottom Accent', x: 0, y: 612, width: 1200, height: 18, fill: '#38bdf8' });
return await app.tool('get_document');
```

## Tool Reference (`await app.tool(name, args)`)
- `new_document`: `{ name?, width, height, background?: "white"|"black"|"transparent"|"#hex", resolution? }` — Headless canvas creation (no dialog).
- `fill_gradient`: `{ name?, angle?: 135, from?: "#hex", to?: "#hex", stops?: [{ offset: 0..1, color: "#hex" }], opacity?: 100 }`
- `add_rect`: `{ name?, x, y, width, height, fill: "#hex", radius?: 0, opacity?: 100 }`
- `add_text_layer`: `{ name?, text, size?: 64, color?: "#ffffff", font?, bold?, italic?, align?: "left"|"center"|"right", x?, y?, opacity?: 100 }` (omitting `x`/`y` centers automatically)
- `set_layer`: `{ id, name?, visible?, opacity?, blendMode?, dx?, dy? }`
- `remove_layer`: `{ id }`
- `get_document`: `{}` — Returns dimensions, color mode, selection, and full layer tree.
- `script`: `{ method, args?: [...] }` — Call underlying `ScriptHost` methods.
- `search_commands` / `run_command`: Search and execute built-in filter/adjustment commands (do not use `file.new` dialog; use `new_document`).
