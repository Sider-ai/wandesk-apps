# Editing, arrays, blocks, other scales and exports

## Edit an existing drawing

Work on a copy, find the objects by what they are, then change them.

```js
await app.exec('file.open', { path: '/Documents/flange.dxf' });
await app.exec('file.save', { path: '/Documents/flange-v2.dxf' });
const { entities } = await app.exec('entity.list', { layer: 'Outline', type: 'circle' });
const bolts = entities.filter(e => e.r === 5.5).map(e => e.id);
await app.exec('entity.update', { ids: bolts, values: { r: 6.5 } });
// Dimensions keep their own points, so replace those that measured the old size.
const dims = (await app.exec('entity.list', { type: 'dimension' })).entities.filter(e => e.shows.includes('11'));
await app.exec('entity.delete', { ids: dims.map(e => e.id) });
const hole = entities.find(e => bolts.includes(e.id) && e.cy > 1);
await app.exec('draw.dimension', { layer: 'Dimensions', dimType: 'diameter', cx: hole.cx, cy: hole.cy, r: 6.5, lx: 46, ly: 62, text: '6x <>' });
return await app.exec('file.save', { path: '/Documents/flange-v2.dxf' });
```

## Move, copy, array, mirror, offset, fillet

`entity.transform` changes the originals; with `copies: n` it leaves them and adds n copies, each one step further. All return `{ ids, extents }`.

```js
await app.exec('project.new', { path: '/Documents/bracket.dwg' });
const bar = await app.exec('draw.add', { entities: [
  { type: 'polyline', points: [[0, 0], [120, 0], [120, 12], [12, 12], [12, 80], [0, 80]], closed: true }
] });
await app.exec('entity.fillet', { ids: bar.ids, r: 3 });                          // all corners of one polyline
const slot = await app.exec('draw.add', { entities: [{ type: 'rect', x: 24, y: 3, w: 16, h: 6, r: 3 }] });
await app.exec('entity.transform', { ids: slot.ids, dx: 30, copies: 2 });         // row of 3 in all
const dot = await app.exec('draw.add', { entities: [{ type: 'circle', cx: 80, cy: 50, r: 3 }] });
await app.exec('entity.transform', { ids: dot.ids, angle: Math.PI / 4, cx: 65, cy: 50, copies: 7 }); // ring of 8
const ring = await app.exec('draw.add', { entities: [{ type: 'circle', cx: 65, cy: 50, r: 22 }] });
await app.exec('entity.offset', { ids: ring.ids, distance: 4, x: 65, y: 50 });    // x, y picks the side: inward
const all = (await app.exec('entity.list')).entities.map(e => e.id);
await app.exec('entity.transform', { ids: all, mirror: [-20, 0, -20, 80], copies: 1 }); // mirrored copy
return await app.exec('view.render');
```

`entity.fillet { ids: [line1, line2], r }` rounds the corner between two lines, trimming or extending them. `scale` also needs `cx`, `cy`.

## Blocks and a floor plan at 1:50

Draw at real size and enlarge everything that is measured on paper by 50.

```js
await app.exec('project.new', { path: '/Documents/studio-plan.dxf' });
await app.exec('project.settings', { ltscale: 50, dim: { scale: 50, textHeight: 3, arrowType: 'tick', precision: 0 } });
await app.exec('layer.add', { layers: [
  { name: 'Walls', color: 7, lineweight: 50 }, { name: 'Doors', color: 4, lineweight: 25 },
  { name: 'Notes', color: 7, lineweight: 18 }, { name: 'Dimensions', color: 3, lineweight: 13 }
] });
// Door 900 wide, hinged at its origin, opening up and to the right.
await app.exec('block.define', { name: 'Door900', entities: [
  { type: 'line', x1: 0, y1: 0, x2: 0, y2: 900 },
  { type: 'arc', cx: 0, cy: 0, r: 900, start: 0, end: Math.PI / 2 }
] });
await app.exec('draw.add', { layer: 'Walls', entities: [
  // Wall band 200 thick, with a door gap from x = 1000 to 1900 in the lower wall.
  { type: 'polyline', closed: true, points: [[1900, 0], [5000, 0], [5000, 4000], [0, 4000], [0, 0], [1000, 0], [1000, 200], [200, 200], [200, 3800], [4800, 3800], [4800, 200], [1900, 200]] }
] });
await app.exec('draw.add', { layer: 'Doors', entities: [{ type: 'insert', name: 'Door900', x: 1000, y: 200 }] });
await app.exec('draw.add', { layer: 'Notes', entities: [
  { type: 'text', x: 3200, y: 2200, h: 3.5 * 50, value: 'Studio', halign: 'center' },
  { type: 'text', x: 3200, y: 1900, h: 2.5 * 50, value: (4.6 * 3.6).toFixed(1) + ' m2', halign: 'center' }
] });
await app.exec('draw.add', { layer: 'Dimensions', entities: [
  { type: 'dimension', dimType: 'horizontal', x1: 0, y1: 0, x2: 1000, y2: 0, lx: 500, ly: -500 },
  { type: 'dimension', dimType: 'horizontal', x1: 1000, y1: 0, x2: 1900, y2: 0, lx: 1450, ly: -500 },
  { type: 'dimension', dimType: 'horizontal', x1: 1900, y1: 0, x2: 5000, y2: 0, lx: 3450, ly: -500 },
  { type: 'dimension', dimType: 'horizontal', x1: 0, y1: 0, x2: 5000, y2: 0, lx: 2500, ly: -900 },
  { type: 'dimension', dimType: 'vertical', x1: 0, y1: 0, x2: 0, y2: 4000, lx: -500, ly: 2000 }
] });
const frame = await app.exec('draw.frame', { scale: 50, fields: [['Drawing', 'Studio plan'], ['Scale', '1:50']] });
await app.exec('file.save', { path: '/Documents/studio-plan.dxf' });
return { frame, check: await app.exec('view.check') };
```

Section hatching: `{ type: 'hatch', loops: [{ type: 'rect', x: 0, y: 0, w: 40, h: 12 }, { type: 'circle', cx: 20, cy: 6, r: 3 }], pattern: 'LINES' }`. LINES is already drawn at 45 degrees; lower `scale` for denser lines.

## Export

`file.export` writes a copy by extension and leaves the drawing where it is. PDF fits the page unless `scale` is given; at a true scale pass the `paper` that `draw.frame` returned.

```js
const pdf = await app.exec('file.export', { path: '/Documents/studio-plan.pdf', paper: 'A4', scale: 50, monochrome: true });
const png = await app.exec('file.export', { path: '/Documents/studio-plan.png', width: 2400 });
return { pdf, png };
```

`view.render { area: [x0, y0, x1, y1] }` shows a detail. A message that a file already exists means another file has that name: pass `overwrite: true` only if the user wants it replaced.
