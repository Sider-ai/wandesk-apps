# Changing a project, sections, floors, schedules

## Open, find, change

`query.find_elements { kind, level, text }` gives ids. `model.set_parameters { ids, values }` changes stored fields; `query.get_element { id }` shows them. Undo with `history.undo`.

| to change | values |
|---|---|
| wall | `height` with `topLevelId: null`, `typeId` |
| door, window | `t` (mm from wall point `a` to its centre), `width`, `height`, `sill`, `flipFacing`, `flipHand`, `typeId` |
| component | `at` (or `model.move`), `rotation` (0 back to the north, 90 west, 180 south, -90 east), `typeId` |
| room | `name`, `number`, `at` |

```js
await app.exec('file.open', { path: '/Documents/pottery-studio.bdp' });
// Make the building 1 m longer: the east wall takes its neighbours and the floor along.
const { elements: walls } = await app.exec('query.find_elements', { kind: 'wall' });
const east = walls.find((w) => w.a[0] === 9000 && w.b[0] === 9000);
const { elements: things } = await app.exec('query.find_elements', { kind: 'component' });
const workplace = things.filter((c) => /Desk|Task Chair/.test(c.type));
await app.exec('model.move', { ids: [east.id, ...workplace.map((c) => c.id)], by: [1000, 0] });
// A roof is made again for the new outline.
const { elements: roofs } = await app.exec('query.find_elements', { kind: 'roof' });
await app.exec('model.delete', { ids: roofs.map((r) => r.id) });
await app.exec('model.add', { elements: [
  { kind: 'roof', boundary: [[0, 0], [10000, 0], [10000, 6000], [0, 6000]], slope: 25, gables: [1, 3], overhang: 400, type: 'Metal' },
] });
await app.exec('model.dimension_outside');
return await app.exec('query.plan_check');
```

`model.move { ids, by: [dx, dy] }` moves anything but doors and windows; those take a new `t`. Dimensions placed on wall faces, wall centres and opening edges follow the walls; `model.dimension_outside` run again replaces its own.

## Dimensions and notes at chosen places

```js
await app.exec('model.add', { elements: [
  { kind: 'dimension', points: [[6000, 3500], [10000, 3500]], line: [6000, 600] },
  { kind: 'dimension', points: [[100, 100], [100, 5900]], line: [600, 0] },
  { kind: 'text', at: [2100, 1500], text: 'Non-slip floor', size: 2.5 },
] });
return await app.exec('view.capture', { view: 'Level 1' });
```

## Section and elevation

```js
await app.exec('view.section', { name: 'Section A', a: [-500, 2500], b: [10500, 2500], toward: [5000, 6000], scale: 50 });
await app.exec('file.export', { path: '/Documents/section-a.pdf', view: 'Section A', overwrite: true });
return await app.exec('view.capture', { view: 'Section A' });
```
```js
return await app.exec('view.capture', { view: 'South' });
```

## Another floor with a stair

`model.create_level { name, elevation }` adds a level with its plan. Leave a hole in the upper floor where the stair arrives.

```js
await app.exec('project.new', { name: 'Two Floors', path: '/Documents/two-floors.bdp', overwrite: true });
await app.exec('model.create_level', { name: 'Roof Level', elevation: 6000 });
const box = [[0, 0], [8000, 0], [8000, 5000], [0, 5000]];
await app.exec('model.add', { elements: [
  { kind: 'wall', points: box, closed: true, type: 'Generic - 200 mm' },
  { kind: 'floor', boundary: box, type: 'Generic - 300' },
  { kind: 'door', at: [6500, 0], into: [6500, 1000] },
  { kind: 'room', at: [5000, 2500], name: 'Shop' },
  { kind: 'stair', a: [800, 4350], b: [5500, 4350], width: 1000 },
] });
await app.exec('model.add', { level: 'Level 2', elements: [
  { kind: 'wall', points: box, closed: true, type: 'Generic - 200 mm' },
  { kind: 'floor', boundary: box, holes: [[[800, 3800], [5400, 3800], [5400, 4900], [800, 4900]]], type: 'Generic - 300' },
  { kind: 'railing', points: [[800, 3750], [5400, 3750]] },
  { kind: 'window', at: [4000, 0], width: 1800 },
  { kind: 'room', at: [5000, 2000], name: 'Gallery' },
  { kind: 'roof', boundary: box, slope: 0, type: 'Concrete - 200' },
] });
await app.exec('view.section', { name: 'Stair Section', a: [-500, 4350], b: [8500, 4350], toward: [4000, 5000] });
return await app.exec('view.capture', { view: 'Stair Section' });
```

## Schedules

```js
await app.exec('view.create_schedule', { category: 'window', name: 'Window Schedule' });
await app.exec('file.export', { path: '/Documents/windows.csv', view: 'Window Schedule', overwrite: true });
return await app.exec('project.project_summary');
```

## Look of a view

`view.set { view, scale, detail, style, hiddenCats, shadows, roomFill }`: a plan at `scale: 50` prints twice as large as at 100. Hide things with `hiddenCats`, such as `['furniture', 'grids']`; `[]` shows all again.
