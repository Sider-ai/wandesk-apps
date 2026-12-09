# Building Design (`building-design`)

Native BIM & architectural floor-plan modeling tool supporting levels, walls, doors/windows, room area calculations, element parameters, views, and schedules. Control via `desktop_app_run(app_id="building-design", code)`.

## Exposed `app` API
- `app.app` / `app.doc` / `app.activeView`: BIM core, active document, and view.
- `app.tool(name, args)`: Invoke BIM modeling and query tools.

## Golden Pattern
```js
const summary = await app.tool('project_summary');
const areas = await app.tool('room_areas');
return { summary, areas };
```

## Tool Reference (`await app.tool(name, args)`)
- `project_summary`: `{}` — Project overview, levels, element counts, and views.
- `find_elements`: `{ category?: "Walls" | "Doors" | "Windows" | "Rooms", level?: "..." }`
- `room_areas`: `{}` — Calculate room areas and totals.
- `get_element`: `{ id: "..." }` — Inspect detailed element parameters.
- `create_level`: `{ name: "Level 2", elevation: 3.6 }`
- `create_walls`: `{ walls: [{ start: [0, 0], end: [6, 0], height?: 3.0, thickness?: 0.2 }] }`
- `set_parameters`: `{ id: "...", parameters: { ... } }`
- `open_view`: `{ view: "..." }`
- `create_schedule`: `{ category: "Walls" | "Doors" | "Windows" | "Rooms", ... }`
