# 2D CAD (`cad`)

Use `app_run(app_id="cad", code)` to work in the live editor.

## Unified Command Registry

- L1 shortcuts include `app.overview()`, `await app.saveToCloud()`, `await app.undo()` and `await app.redo()`.
- L2 discovery with `app.commands()` returns `{ total, groups }`, with command IDs grouped by name.
- Pass one group, `"draw,layer"`, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`.
- Other keywords search IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs raise an error with suggestions.
- Use `project.overview`, `project.save`, `history.undo` and `history.redo` for the same shortcuts through L2.
- The original CAD controller remains available as `app.app`.

## Constants & Direct-Build Reference (Zero-Probe)

- `project.new` opens a blank drawing in a new tab. Coordinates are Cartesian world units, +X right and +Y up. Angles are radians counterclockwise from +X.
- Units default to `mm`. Supported units are `unitless`, `in`, `ft`, `mm`, `cm` and `m`.
- Layer `"0"` is initially current. Defaults are color 256 (ByLayer), linetype ByLayer, lineweight -1 and linetype scale 1. Use `layer.list`, `layer.add` and `layer.current`.
- Direct drawing accepts `line {x1,y1,x2,y2}`, `point {x,y}`, `circle {cx,cy,r}` and `arc {cx,cy,r,start,end}`. Radius must be positive. Optional `layer` overrides the current layer.
- `entity.list` filters by layer or type. Other stored types include `xline`, `ray`, `ellipse`, `polyline`, `spline`, `text`, `mtext`, `dimension`, `leader`, `hatch` and `insert`.
- One-shot workflow — open a new drawing, add a layer, draw on it and fit the view.

```js
await app.exec('project.new');
await app.exec('layer.add', { name: 'Holes' });
await app.exec('draw.circle', { layer: 'Holes', cx: 50, cy: 30, r: 8 });
await app.exec('view.fit');
return app.overview();
```
