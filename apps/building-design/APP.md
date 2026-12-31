# Building Design (`building-design`)

Floor plans, 3D models and drawing sheets. Use `app_run(app_id="building-design", code)`. Everything below goes through `app.exec(id, args)`; it returns `{ ok, id, ...result }` or throws a message that says what to write instead. No shell, source reading or temporary files are needed.

Unit: **mm**, x to the east, y to the north, z up. Walls are given by their centre line.

## Workflow

1. `project.new { name, path }` with the path the user asked for (`.bdp`). It keeps saving there.
2. `model.add { elements }`: walls first, then doors, windows, rooms, floor, furniture, roof. One call is one undo step; if one element is wrong nothing is added and the message names it.
3. `query.plan_check`: fix everything in `issues`; compare `area_m2`, `doors_to` and `contents` with the request.
4. `view.capture`: look at the plan and at a 3D view, fix, look again.
5. Dimension, make a sheet, `file.export`, `file.save`.

```js
await app.exec('project.new', { name: 'Pottery Studio', path: '/Documents/pottery-studio.bdp', overwrite: true });
await app.exec('model.add', { elements: [
  { kind: 'wall', points: [[0, 0], [9000, 0], [9000, 6000], [0, 6000]], closed: true, type: 'Generic - 200 mm' },
  { kind: 'wall', points: [[6000, 0], [6000, 6000]], type: 'Interior - 125 mm Partition' },
  { kind: 'wall', points: [[6000, 3500], [9000, 3500]], type: 'Interior - 125 mm Partition' },
  { kind: 'floor', boundary: [[0, 0], [9000, 0], [9000, 6000], [0, 6000]], type: 'Concrete - 150' },
] });
await app.exec('model.add', { elements: [
  { kind: 'door', at: [2000, 0], type: 'Double Glazed', into: [2000, 1000] },
  { kind: 'door', at: [6000, 1500], type: 'Single Flush', width: 900, into: [7000, 1500], hinge: [6000, 0] },
  { kind: 'door', at: [6000, 4500], type: 'Single Flush', width: 800, into: [7000, 4500], hinge: [6000, 3500] },
  { kind: 'window', at: [4500, 0], type: 'Fixed', width: 1800 },
  { kind: 'window', at: [3000, 6000], width: 2400, height: 1500, sill: 900 },
  { kind: 'window', at: [9000, 1750], width: 1200, height: 1500 },
  { kind: 'room', at: [3800, 2100], name: 'Workshop' },
  { kind: 'room', at: [7800, 2950], name: 'Office' },
  { kind: 'room', at: [7800, 4200], name: 'Store' },
  { kind: 'component', type: 'Dining Table', at: [3000, 3400], size: [2400, 1000] },
  { kind: 'component', type: 'Counter Run', at: [1300, 5600], back: 'north' },
  { kind: 'component', type: 'Desk', at: [8525, 1750], back: 'east' },
  { kind: 'component', type: 'Task Chair', at: [7750, 1750], back: 'west' },
  { kind: 'component', type: 'Bookshelf', at: [7700, 5725], back: 'north' },
  { kind: 'roof', boundary: [[0, 0], [9000, 0], [9000, 6000], [0, 6000]], slope: 25, gables: [1, 3], overhang: 400 },
] });
return await app.exec('query.plan_check');
```

Look at the plan (the picture comes back with the result):

```js
await app.exec('model.dimension_outside');
return await app.exec('view.capture', { view: 'Level 1' });
```

Look inside from above, then at the whole building:

```js
await app.exec('view.set_3d', { from: 'south-west', pitch: 50, cut: 1500, hide: ['roofs', 'ceilings'] });
return await app.exec('view.capture', { view: '3D View' });
```
```js
await app.exec('view.set_3d', { from: 'south-east', pitch: 25, cut: null, hide: [], shadows: true });
return await app.exec('view.capture', { view: '3D View' });
```

Drawing sheet and files, at full paths:

```js
await app.exec('view.sheet', { name: 'Ground Floor', number: 'A101', size: 'A3', views: [{ view: 'Level 1' }, { view: '3D View' }] });
await app.exec('file.export', { path: '/Documents/pottery-studio.pdf', view: 'A101', overwrite: true });
return await app.exec('view.capture', { view: 'A101' });
```
```js
await app.exec('file.export', { path: '/Documents/pottery-studio-plan.png', view: 'Level 1', width: 2400, overwrite: true });
await app.exec('file.export', { path: '/Documents/pottery-studio-3d.png', view: '3D View', overwrite: true });
return await app.exec('project.save');
```

## Elements of model.add

All take `level` (default the lowest; a new project has `Level 1` at 0 and `Level 2` at 3000). `type` is a name or part of one; `query.types { kind, text }` lists names and sizes. Bold fields are required.

| kind | fields |
|---|---|
| wall | **points**, closed, type, height (else up to the next level), baseOffset, locationLine center/exterior/interior |
| door | **at** (centre, on a wall line), type, width, height, into (a point on the side it opens to), hinge (a point toward the hinge side) |
| window, opening | **at**, type (window), width, height, sill |
| room | **at** (a clear spot inside: name, number and area print there), name, number |
| roomSeparator | **points**: divides an open space into rooms without a wall |
| floor, ceiling | **boundary**, holes, type, offset (ceiling 2700) |
| roof | **boundary** (outer wall line), slope in degrees (0 flat), gables (numbers of edges that stay upright; edge 0 is point 0 to 1), overhang, type, offset. Sits on the level above |
| component | **type**, **at** (centre of its footprint), back north/south/east/west (side against the wall) or rotation, size [w, d, h], offset. Furniture, kitchen, bathroom, trees |
| column, beam | column **at**, height, rotation; beam **a**, **b**, offset (its top, above the level) |
| stair | **a**, **b** (start and direction), width, shape straight/l/u, turn left/right. Climbs to the next level |
| railing, grid | railing **points**, closed; grid **a**, **b**, name |
| dimension | **points** (2 or more in a line), **line** (a point the dimension line passes through), view |
| text | **at**, **text**, size in mm on paper (2.5), rotation, align, view |

## Placing things

- Leave half the wall thickness: furniture against a 200 mm wall on x = 0 has its back at x = 100, so a 600 deep piece with `back: 'west'` is centred at x = 400.
- Doors need clear floor: `width` deep on the opening side. The far edge of an opening stays at least 100 mm from a wall that meets it.
- Common sizes: outer walls 200 to 300, partitions 100 to 125, room doors 800 to 900, bathroom doors 700 to 800, passages 900 or more, rooms 2700 high.

## Views and files

- Views: `Level 1` (plan), `3D View`, `North`, `South`, `East`, `West`, and those you add with `view.section` and `view.sheet`.
- `file.export` picks the format from the extension: `.pdf .png .svg` drawing, `.dxf` plan lines, `.csv` schedule, `.ifc .obj .glb` whole model. Existing files need `overwrite: true`. Pictures of 3D views can take seconds each: export at most two or three files per run (a run ends after 60 s).
- Changing an existing project, sections, upper floors and schedules: `help/editing.md` (`app_help(app_id="building-design", topic="editing")`).
- `app.commands("model,view")` lists every argument.
