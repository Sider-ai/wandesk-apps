# Vector Studio (`vector-studio`)

Use `app_run` to make logos, cards, posters, icons and diagrams as editable vector artwork, look at them, and export SVG, PDF or PNG.

## How to work

1. Write the whole design as one SVG and open it with `file.importSvg`. This is faster and more exact than drawing object by object.
2. Look at it with `view.capture`. The picture comes back to you, so no browser, HTTP server or shell is needed.
3. Correct single objects with `object.place`, `format.text` and `format.paint`, or import the corrected SVG again.
4. Write the files with `file.export`. One script can write several formats.

`await app.exec(id, args)` runs a command and returns `{ok: true, id, ...result}`. Wrong arguments throw an error that lists the right ones. One `app_run` can hold many commands; `return` the last result.

## Make a design

```js
const svgText = `<svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="80mm" viewBox="0 0 120 80">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1e3a5f"/><stop offset="1" stop-color="#3b82a0"/>
  </linearGradient></defs>
  <rect id="Background" width="120" height="80" fill="url(#sky)"/>
  <g id="Mark"><circle cx="24" cy="26" r="12" fill="#ffd166"/><path d="M12 30 Q24 18 36 30 L36 38 L12 38 Z" fill="#ffffff"/></g>
  <text id="Title" x="44" y="30" font-family="Noto Sans SC" font-weight="700" font-size="10" fill="#ffffff">Harbor</text>
  <text id="Note" x="60" y="66" font-family="Inter" font-size="5" text-anchor="middle" fill="#ffffff">Boat tours every day</text>
</svg>`;
return await app.exec('file.importSvg', { svgText, name: 'Harbor' });
```

Returns `{name, width, height, unit, artboards, layers, objects}`. `outside` lists objects that reach over the edge, usually text that is too long: make the font smaller or move it.

- **Size and unit.** `width`/`height` set the real size: `mm`, `cm`, `in`, `pt` or `px`. Coordinates follow `viewBox`, so `width="120mm"` with `viewBox="0 0 120 80"` lets you draw in millimeters, `font-size` included. Start the viewBox at `0 0`.
- **Names.** An element's `id` becomes the object's name. Name what you want to change later.
- **Text.** `y` is the baseline, `text-anchor` start, middle or end. Text stays editable. Use one `<text>` per line. There is no automatic wrapping. Chinese, Japanese and Korean text works; name a font such as `Noto Sans SC`.
- **Style.** Use attributes or `style`. Shapes, paths, groups, transforms, gradients, clip paths, opacity and `<image href="data:...">` are supported.

## Look at it

```js
return await app.exec('view.capture', { maxSize: 1200 });
```

Pass `id` to look closely at one object, or `artboard` for another page.

## Change objects

```js
const { objects } = await app.exec('object.list');
const byName = (name) => objects.find((o) => o.name === name).id;
await app.exec('format.text', { id: byName('Note'), text: 'Tickets at the pier' });
await app.exec('object.place', { id: byName('Mark'), x: 8, y: 10, width: 30 });
await app.exec('select.objects', { ids: [byName('Title')] });
await app.exec('format.paint', { fill: '#ffd166' });
return await app.exec('object.list');
```

- `object.list` gives `{id, type, name, group, text, font, x, y, width, height, outside}` in the document's unit, from the artboard's top left corner. Compare these boxes to check margins and centering.
- `object.place` moves the top left corner of the box. One of `width` and `height` keeps the proportions.
- `format.paint` takes `fill` and `stroke` as `#rrggbb` or null, `strokeWidth` in points and `opacity` 0 to 1. It works on the selection, as do `arrange.group`, `arrange.front`, `arrange.back`, `edit.duplicate`, `edit.clear` and `effect.set`.

## Add artwork to the open document

```js
const svgText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2 L15 9 L22 9 L16 14 L18 21 L12 17 L6 21 L8 14 L2 9 L9 9 Z" fill="#ffffff"/></svg>`;
return await app.exec('insert.svg', { svgText, name: 'Star', x: 100, y: 8, width: 12 });
```

## Open, save and export

Paths start at the workspace root, such as `/Pictures/logo.svg`. Missing folders are created and an existing file is replaced. The file is written exactly there; do not copy it with the shell.

```js
return [
  await app.exec('file.export', { path: '/Pictures/harbor.svg' }),
  await app.exec('file.export', { path: '/Pictures/harbor.pdf' }),
  await app.exec('file.export', { path: '/Pictures/harbor.png', scale: 3 }),
];
```

- SVG is also the editable file. It keeps the real size (`width="120mm"`), names and text. PDF is for printing: its text becomes outlines, and text in a font of the system, such as Chinese, a sharp image.
- PNG, JPG and WebP: `scale` is pixels per point (72 points per inch, default 2). For 300 ppi use `300 / 72`. `background: 'transparent'` or `'#rrggbb'`; `quality` for JPG and WebP is 2 to 100 percent (a value up to 1 is a share: 0.9 is 90, 1 is 100).

```js
await app.exec('file.open', { path: '/Pictures/harbor.svg' });
return await app.exec('object.list');
```

`file.open` reads SVG, AI and PDF files. Export to the same path to save the changes.

## More commands

- `app.commands()` returns the command groups; `app.commands('arrange')` or any keyword returns `{commands: [{id, summary, args}]}`.
- `file.new` `{name, width, height, units, artboards}` makes a blank document. `canvas.artboards` lists pages, `layer.list` lists layers. `edit.undo` and `edit.redo` step through changes.
- `effect.set` `{type: 'blur' | 'feather' | 'none', radius}` works on the selection.
- `file.exportSvg` returns the markup as `svg` without writing a file.
