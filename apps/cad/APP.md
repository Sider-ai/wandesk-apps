# 2D CAD (`cad`)

Use `app_run(app_id="cad", code)` to draw in the live editor. Everything goes through `await app.exec(id, args)`, which returns `{ ok: true, id, ...result }` or raises an error that says what to write instead. The commands below cover drawing, dimensions, the title block, saving and checking: no need to look at the app's files or at saved DXF text.

## Rules

- World units, +X right, +Y up. Units default to `mm`. Draw at real size, also for buildings and other large things. Angles are **radians**, counterclockwise from +X.
- One `draw.add` call takes a whole list of entities (a few hundred is fine) and is one undo step. On an error nothing is drawn, so fix the list and send it again. Build repeated parts with JavaScript loops.
- Name the file first: `project.new { path }` creates it and later changes save themselves there. Without a path the app saves a draft under its own folder, which `file.save { path }` replaces. Paths look like `/Documents/flange.dxf`; use `.dxf` or `.dwg` as the user asked.

## A complete drawing

```js
await app.exec('project.new', { path: '/Documents/flange.dxf' });
await app.exec('layer.add', { layers: [
  { name: 'Outline', color: 7, lineweight: 50, current: true },
  { name: 'Center', color: 1, linetype: 'Center2', lineweight: 13 },
  { name: 'Dimensions', color: 3, lineweight: 13 }
] });
await app.exec('project.settings', { ltscale: 0.5, dim: { textHeight: 3.5, arrowSize: 3, centerMark: 0 } });

const holes = Array.from({ length: 6 }, (_, i) => i * Math.PI / 3).map(a => [45 * Math.cos(a), 45 * Math.sin(a)]);
await app.exec('draw.add', { layer: 'Outline', entities: [
  { type: 'circle', cx: 0, cy: 0, r: 60 },
  { type: 'circle', cx: 0, cy: 0, r: 20 },
  ...holes.map(([cx, cy]) => ({ type: 'circle', cx, cy, r: 5.5 }))
] });
await app.exec('draw.add', { layer: 'Center', entities: [
  { type: 'circle', cx: 0, cy: 0, r: 45 },
  { type: 'line', x1: -66, y1: 0, x2: 66, y2: 0 },
  { type: 'line', x1: 0, y1: -66, x2: 0, y2: 66 }
] });
await app.exec('draw.add', { layer: 'Dimensions', entities: [
  { type: 'dimension', dimType: 'horizontal', x1: -60, y1: 0, x2: 60, y2: 0, lx: 0, ly: -76, text: '⌀<>' },
  { type: 'dimension', dimType: 'diameter', cx: 0, cy: 0, r: 20, lx: -58, ly: 58 },
  { type: 'dimension', dimType: 'diameter', cx: holes[1][0], cy: holes[1][1], r: 5.5, lx: 46, ly: 62, text: '6x <>' },
  { type: 'leader', points: [[45 * Math.cos(-0.5), 45 * Math.sin(-0.5)], [66, -46], [72, -46]], text: 'PCD 90', h: 3.5 }
] });
await app.exec('draw.frame', { scale: 1, fields: [['Name', 'Flange'], ['Material', 'Steel'], ['Scale', '1:1'], ['Date', '2026-01-15']] });
const { overlaps } = await app.exec('view.check');
return { overlaps, saved: await app.exec('file.save', { path: '/Documents/flange.dxf' }) };
```

`file.save` returns `{ path, entities, extents }`. Finish with one look: `return await app.exec('view.render')` gives you the picture. Move any text listed in `overlaps` (`entity.update { ids, values: { lx, ly } }`), then save again. End with `view.fit`, so that the user sees the whole drawing.

## Entities for `draw.add`

Each is `{ type, ...fields }`, plus optional `layer`, `color`, `linetype`, `lineweight`. The call's own `layer` applies to entities without one.

| type | fields |
|---|---|
| line | x1, y1, x2, y2 |
| circle / arc | cx, cy, r / also start, end |
| rect | x, y (lower left), w, h, r? (rounded corners; r = h/2 makes a slot) |
| polyline | points `[[x, y, bulge?], ...]`, closed?, width?, r? (rounds every corner). bulge = tan(arc angle / 4), positive counterclockwise: 1 is a half circle |
| polygon | cx, cy, r (to a corner), sides, rot? |
| ellipse / spline | cx, cy, rx, ry, rot? / points it passes through, closed? |
| text | x, y, h, value, halign? left center right, valign? baseline middle top, rot? |
| mtext | x, y, h, value with `\n`, width? (wraps), attach? `tl` ... `br` |
| dimension | see below |
| leader | points (arrow at the first, text at the last), text, h |
| hatch | loops: outer boundary, then holes, each a point list or a closed shape `{ type: 'circle', ... }`; pattern? LINES CROSS SOLID STEEL BRICK DOTS GRID; scale?, angle? |
| insert | name of a block, x, y, sx?, sy?, rot? |

## Dimensions

The number is measured from the geometry, so give exact points of the object and leave `text` out. `text: '4x <>'` wraps the measured value.

| dimType | fields |
|---|---|
| horizontal / vertical | x1, y1, x2, y2 (the two measured points); lx, ly = any point on the dimension line. Only `ly` counts for horizontal, `lx` for vertical |
| aligned | same, measured along the slope |
| radius / diameter | cx, cy, r; lx, ly = where the text goes, outside the shape. For a rounded corner use the center of its arc |
| angular | cx, cy = corner; (x1, y1) and (x2, y2) on the two sides; lx, ly inside the angle |
| ordinate | ordAxis `x` or `y`, x1, y1 = feature, x2, y2 = text end, lx, ly same as x2, y2 |

Keep dimension lines outside the outline: the first 10 mm away, the next ones 8 mm further out each (paper mm), short ones nearest. Put sizes of inner features on a free side or in free space inside.

## Layers, scale and title block

- `layer.add` creates layers or changes existing ones. `color` is 1 red, 2 yellow, 3 green, 4 cyan, 5 blue, 6 magenta, 7 black/white, up to 255, or `"#rrggbb"`. `lineweight` is in 1/100 mm: 13 thin, 25, 35, 50 thick, 70.
- Linetypes: Continuous, Dashed, Hidden, Hidden2, Center, Center2, Phantom, Dot, DashDot, Border. If dashes look solid or too long, change `ltscale` with `project.settings`.
- For a sheet at 1:50, draw at real size, then use `project.settings { ltscale: 50, dim: { scale: 50 } }`, text and leader heights of 3.5 * 50, and `draw.frame { scale: 50 }`.
- `draw.frame` picks the smallest sheet from A4 to A0 that holds the contents with their dimensions, and centers them. Pass `paper` or `orientation` to force one. `fields` are `[label, value]` pairs in any language. To redo it, delete its `ids` first.

## Changing a drawing

- `file.open { path }` opens a .dxf or .dwg; **changes save into that same file**. To leave the original alone, call `file.save` with a new path before the first edit.
- `entity.list { layer?, type?, ids? }` returns every size: ids, coordinates, `size`, `area`, `bounds`, and `shows` (the text of a dimension). Use it to confirm sizes instead of parsing the file.
- `entity.update { ids, values }` changes stored fields such as `{ layer }`, `{ r }`, `{ value }` or `{ points }`. Dimensions do not follow the geometry: update their points too.
- `entity.transform`, `entity.offset`, `entity.fillet`, `entity.delete`, `block.define`: see `help/editing.md` (`app_help(app_id="cad", topic="editing")`), with arrays, floor plans, sections and exports to PDF or PNG.
- `project.overview`, `layer.list`, `history.undo`, `history.redo`, `view.fit` take no arguments. `app.commands("all")` lists all commands with their arguments.
