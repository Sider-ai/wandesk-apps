# Adjustments and filters

Every adjustment kind with its settings, corrections of one area, and pixel filters.

## Adjustment kinds

`adjust.add { kind, params, opacity, above, name }` adds a layer; `adjust.set { id, params }` changes the given settings and keeps the others. Settings you leave out have no effect.

| kind | params |
| --- | --- |
| `light-tone` | `exposure` -5 to 5 (stops), `contrast`, `highlights`, `shadows`, `whites`, `blacks` -100 to 100 |
| `color-vibrance` | `temperature` (minus blue, plus yellow), `tint` (minus green, plus magenta), `vibrance`, `saturation`, all -100 to 100 |
| `levels` | `rgb`, `r`, `g`, `b`: each `{inBlack, inWhite, gamma, outBlack, outWhite}`, neutral 0, 255, 1, 0, 255 |
| `curves` | `rgb`, `r`, `g`, `b`: each `{points: [[x, y], ...]}` from 0 to 255, first x 0 and last x 255 |
| `brightness-contrast` | `brightness`, `contrast` |
| `exposure` | `exposure`, `offset`, `gamma` |
| `hue-saturation` | `master: {hue, saturation, lightness}` |
| `color-balance` | `shadows`, `midtones`, `highlights`: each `[cyan-red, magenta-green, yellow-blue]` -100 to 100 |
| `black-white` | `tint` true or false, `tintHue`, `tintSaturation` |
| `clarity-dehaze` | `clarity`, `dehaze` |
| `grain` | `amount`, `size`, `roughness` |
| `vibrance`, `photo-filter`, `channel-mixer`, `invert`, `posterize`, `threshold`, `gradient-map`, `selective-color` | a wrong setting returns an error with the full list |

```js
await app.exec('file.open', { path: '/Pictures/photo.jpg' });
await app.exec('adjust.add', { kind: 'levels', params: { rgb: { inWhite: 225, gamma: 1.15 }, b: { inWhite: 190, gamma: 1.3 } } });
await app.exec('adjust.add', { kind: 'curves', params: { rgb: { points: [[0, 0], [64, 54], [192, 204], [255, 255]] } } });
return await app.exec('adjust.add', { kind: 'color-balance', params: { midtones: [0, 0, 20] } });
```

## Correct one area

With a selection, a new adjustment works only inside it. The selection becomes the layer's mask.

```js
await app.exec('select.shape', { type: 'ellipse', x: 440, y: 190, width: 380, height: 310 });
await app.exec('adjust.add', { kind: 'light-tone', params: { exposure: 1 }, name: 'Brighter middle' });
return await app.exec('select.none');
```

## Filters

`filter.apply { id, filter, params }` changes the pixels of one layer; work on a copy to keep the original. `layer.duplicate` puts the copy above it.

```js
const { layers } = await app.exec('file.open', { path: '/Pictures/photo.jpg' });
const { result: copy } = await app.exec('layer.duplicate', { id: layers[0].id });
await app.exec('filter.apply', { id: copy.id, filter: 'gaussian-blur', params: { radius: 6 } });
return await app.exec('layer.set', { id: copy.id, opacity: 60 });
```

Common filters: `gaussian-blur {radius}`, `unsharp-mask {amount, radius, threshold}`, `reduce-noise {strength, preserve, color, sharpen}`, `motion-blur {angle, distance}`, `mosaic {cellSize}`, `add-noise {amount}`. A selection limits the filter to its area, for example `mosaic` over a face or a number plate.
