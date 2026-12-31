# Cutouts and masks

Remove a background, cut out a subject or a shape, and export it with transparency.

A mask hides pixels without deleting them. `mask.set { id, action }`:

| action | result |
| --- | --- |
| `subject` | finds the subject and hides the background |
| `selection`, `hide-selection` | keeps, or hides, what is selected |
| `invert` | swaps shown and hidden |
| `refine-edge` | cleans the edge of hair and fur |
| `apply`, `remove` | makes the mask final, or drops it and shows everything again |

## Remove a background

```js
const { layers } = await app.exec('file.open', { path: '/Pictures/product.png' });
await app.exec('mask.set', { id: layers[0].id, action: 'subject' });
return await app.exec('view.capture');
```

Hidden parts show as a checkerboard. Always look: automatic selection works best with one clear subject on a plain background.

```js
return await app.exec('file.export', { path: '/Pictures/product-cutout.png' });
```

PNG, WebP and AVIF keep transparency; JPG fills it with white. `trim: true` with `layer: id` cuts off the empty border.

## Put a new background behind it

```js
const { result } = await app.exec('layer.list');
const { layer } = await app.exec('insert.rect', { name: 'Backdrop', x: 0, y: 0, width: 4000, height: 4000, fill: '#dfe8e4' });
await app.exec('arrange.move', { id: layer.id, where: 'bottom' });
await app.exec('format.style', { id: result[0].id, style: { dropShadow: { distance: 12, size: 30, opacity: 40 } } });
return await app.exec('view.capture');
```

## Cut out by hand

Outline the object in canvas pixels, taken from `view.capture` (multiply by `width / picture width` if it was scaled down). `op` is `replace`, `add`, `subtract` or `intersect`.

```js
const { layers } = await app.exec('file.open', { path: '/Pictures/photo.jpg' });
await app.exec('select.shape', { type: 'polygon', points: [[590, 375], [830, 330], [855, 520], [660, 560]] });
await app.exec('select.shape', { type: 'ellipse', x: 400, y: 350, width: 200, height: 100, op: 'add' });
await app.exec('mask.set', { id: layers[0].id, action: 'selection' });
return await app.exec('view.capture');
```

`select.invert` and `select.none` change the selection; `select.sky` finds a sky. To put a picture into a shape, place it above the shape and use `layer.set { id, clipped: true }`.
