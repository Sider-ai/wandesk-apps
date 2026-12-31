# Photo Studio (`photo-studio`)

Use `app_run` to edit photos and build layered pictures: correct light and color, crop to an exact size, add text and shapes, cut out subjects, save an editable file and export PNG or JPG.

## How to work

1. `file.open` the picture by path. The original file is never changed.
2. Correct and add layers. Everything stays editable.
3. Look at the result with `view.capture`. The picture comes back to you, so no shell, script or image library is needed.
4. `file.save` the editable project and `file.export` the finished image.

`await app.exec(id, args)` runs a command and returns `{ok: true, id, ...result}`. Wrong arguments throw an error that lists the right ones. One `app_run` can hold many commands. Each edit redraws the picture, which can take seconds on a large photo or a slow computer, so pass `timeout_ms: 300000` for a longer script. After a timeout the script may still be running: read `layer.list` before you repeat anything. `return` the last result.

Paths start at the workspace root, such as `/Pictures/photo.jpg`. Positions and sizes are canvas pixels from the top left. Colors are `#rrggbb`; transparency is `opacity` 0 to 100.

## Open and look

```js
const { document, layers } = await app.exec('file.open', { path: '/Pictures/photo.jpg' });
return { document, layers, stats: await app.exec('view.stats') };
```

```js
return await app.exec('view.capture', { maxSize: 1200 });
```

`view.stats` returns `average {red, green, blue}`, `brightness` 0 to 255, `blackPercent` and `whitePercent`. In a neutral photo the three averages are close together; a low blue value means a yellow cast. `view.capture { layer: id }` shows one layer.

## Set the size

```js
return await app.exec('canvas.fit', { width: 1200, height: 800, focusX: 0.5, focusY: 0.4 });
```

`canvas.fit` crops to the proportions and scales, so the output is exactly that size and nothing is stretched. `focusX` and `focusY` choose the part to keep (0 left or top, 0.5 center, 1 right or bottom). `canvas.crop {x, y, width, height}` cuts without scaling. `canvas.resize {width}` or `{height}` scales everything. Do this before placing text.

## Correct light and color

```js
await app.exec('adjust.auto', { mode: 'color' });
return await app.exec('view.stats');
```

`mode`: `color` removes a color cast and stretches the tones, `tone` stretches each channel, `contrast` keeps the colors. If it is too strong, lower it with `layer.set {id, opacity}`, or set values yourself:

```js
const { result } = await app.exec('layer.list');
await app.exec('layer.remove', { id: result.find((l) => l.name === 'Auto color').id });
const { layer } = await app.exec('adjust.add', { kind: 'light-tone', params: { exposure: 0.5, shadows: 25, highlights: -20 } });
await app.exec('adjust.add', { kind: 'color-vibrance', params: { temperature: -60, vibrance: 10 } });
return await app.exec('adjust.set', { id: layer.id, params: { exposure: 0.7 } });
```

Adjustment layers go above the selected layer and change everything below. Negative `temperature` is cooler (less yellow), negative `tint` greener. For a strong cast that this does not remove, lower `inWhite` of the weakest channel with `levels`. All kinds and their settings, local corrections and filters: `help/adjustments.md`.

## Add shapes, text and pictures

```js
await app.exec('insert.rect', { name: 'Band', x: 0, y: 620, width: 1200, height: 180, fill: '#10202c', opacity: 60 });
await app.exec('insert.text', { name: 'Title', text: 'Quiet corners', size: 64, bold: true, color: '#ffffff', x: 60, y: 645 });
await app.exec('insert.text', { name: 'Subtitle', text: 'Ten rooms worth a detour', size: 32, color: '#ffe3b0', x: 60, y: 730 });
await app.exec('insert.image', { name: 'Badge', path: '/Pictures/logo.png', x: 1020, y: 640, width: 140 });
return await app.exec('view.capture');
```

- Each returns `layer` with `id` and `bounds {x, y, width, height}`. New layers go above the selected one, and are then selected; use `layer.select {ids}` to choose the place. For text, `x` and `y` are the top left of the letters; without them it is centered. Use `\n` for more lines, with `align`. Chinese, Japanese and Korean text works.
- `insert.rect` takes `radius` for rounded corners; `insert.ellipse` has the same box. `canvas.gradient { x, y, width, height, angle: 90, from: '#00000000', to: '#000000cc' }` makes a soft dark area for text (`#rrggbbaa`).

```js
const { result } = await app.exec('layer.list');
const id = (name) => result.find((l) => l.name === name).id;
await app.exec('format.text', { id: id('Title'), text: 'Quiet places', size: 72 });
await app.exec('format.fill', { id: id('Band'), fill: '#23404f' });
await app.exec('layer.place', { id: id('Band'), y: 610, height: 190, x: 0, width: 1200 });
return await app.exec('format.style', { id: id('Title'), style: { dropShadow: { distance: 4, size: 10, opacity: 60 } } });
```

`layer.place` moves and resizes; one of `width` and `height` keeps the proportions. `layer.set` takes `name`, `opacity`, `visible`, `locked`, `blendMode` (such as `multiply`, `screen`, `overlay`). `arrange.move {id, where}` takes `top`, `bottom`, `up`, `down`. `format.style` effects: `dropShadow`, `stroke`, `outerGlow`, `innerShadow`, `colorOverlay`.

## Save and export

```js
return [
  await app.exec('file.save', { path: '/Pictures/quiet-places.photo' }),
  await app.exec('file.export', { path: '/Pictures/quiet-places.png' }),
  await app.exec('file.export', { path: '/Pictures/web/quiet-places.jpg', quality: 85, width: 600 }),
];
```

- `file.save`: `.photo` keeps every layer, text and adjustment editable. `.psd` is for other programs and keeps layers, text and common adjustments. Open either again with `file.open`.
- `file.export`: the extension decides the format (`.png .jpg .webp .avif .tif .bmp .gif`). `quality` 2 to 100 percent, default 90 (a value up to 1 is a share: 0.9 is 90, 1 is 100); `width`, `height` or `scale` for a smaller copy; `layer` for one layer with transparency. Exporting over the photo that was opened needs `overwrite: true`.
- Both write exactly to `path`, create missing folders and replace an existing file. Do not copy files with the shell.

## Cutouts and masks

`select.subject`, `select.shape` and `mask.set` hide a background or part of a layer without deleting pixels. See `help/cutouts.md`.

## More commands

- `file.new {name, width, height, background}` (`white`, `black`, `transparent` or `#rrggbb`) starts an empty picture. `edit.undo` and `edit.redo` step through changes.
- `app.commands()` lists the groups, `app.commands('mask')` or any keyword the matching commands with their arguments.
- `command.search {query}` finds the editor's own menu commands and `command.run {id, params}` runs one. Commands that open a dialog stop with an error that names their settings.
