# Building Design (`building-design`)

Use `app_run(app_id="building-design", code)` to work in the live editor.

## Unified Command Registry

- L1 shortcuts include `app.overview()`, `await app.saveToCloud()`, `await app.undo()` and `await app.redo()`.
- L2 discovery with `app.commands()` returns `{ total, groups }`, with command IDs grouped by name.
- Pass one group, `"model,query"`, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`.
- Other keywords search IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs raise an error with suggestions.
- Use `project.overview`, `project.save`, `history.undo` and `history.redo` for the same shortcuts through L2.
- The original controller, document and view remain available as `app.app`, `app.doc` and `app.activeView`.

## Constants & Direct-Build Reference (Zero-Probe)

- From home, `project.new` accepts `system` of `metric` (default) or `imperial`. Level 1 starts at 0 and Level 2 at 3000 mm (3048 mm imperial).
- All model inputs use millimetres in both systems. Use plan points [x, y] and vertical level elevations along Z.
- `model.create_walls` joins consecutive points on the first level by default. Set `closed: true` to close the chain. Walls use the centerline, zero offsets and room bounding.
- Omit `height` to constrain the top to the next level when available, otherwise the default is 3000 mm. An explicit positive height creates an unconnected top.
- `typeName` matches a wall type by substring and falls back to the current type. Metric choices include `Generic - 200 mm`, `Interior - 125 mm Partition` and `Exterior - Concrete 250 mm`.
- Use `model.create_level` with `elevation`, and `model.set_parameters` with `ids` and `values`.
- `query.find_elements` takes singular kinds such as `wall`, `door`, `window` or `room`. Read `query.get_element` via `element` and `query.room_areas` or `query.model_warnings` via `items`.
- One-shot workflow — start a project if needed, draw a closed footprint and inspect the project summary.

```js
if (!app.doc) await app.exec('project.new');
await app.exec('model.create_walls', {
  points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000]],
  closed: true, typeName: 'Generic', height: 3000
});
return await app.exec('project.project_summary');
```
