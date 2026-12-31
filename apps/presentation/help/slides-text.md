# Slides, text and shapes

Order slides, write notes, format text, and compose cards and flow diagrams from shapes and lines.

## Slides

| command | arguments |
| --- | --- |
| `slide.add` | `layout, position?, title?, body?, columns?, kicker?, footer?, notes?`; returns `{ slide, ids }` |
| `slide.duplicate` / `slide.move` | `{ slide, position? }` / `{ slide, to }` |
| `slide.delete` | `{ slides: [2, 3] }`; one slide must remain, later numbers move up |
| `slide.notes` | `{ slide, notes }` replaces the speaker notes |
| `slide.properties` | `{ slides: [1] or all: true, background?, hidden?, transition?: none, fade, push, zoom }` |

`position` defaults to after the current slide, not the end: pass `app.slides.length + 1` to append.

```js
const position = app.slides.length + 1;
await app.exec("slide.add", { layout: "content", position, kicker: "SAFETY", title: "Before you climb",
  body: "Check the harness\nAgree on signals\nWatch the weather", footer: "Climbing club" });
await app.exec("slide.notes", { slide: position, notes: "Demonstrate the harness check live." });
await app.exec("slide.properties", { all: true, transition: "fade" });
return (await app.exec("slide.read", { slide: position })).content;
```

## Text

`insert.text` takes `slide, text, x, y, w, h` and `size, bold, italic, underline, color, align (left, center, right, justify), vertical_align (top, middle, bottom), list (bullet, number, none)`. A new line starts a paragraph. One box has one format: use a second box for a different size or color.

- Text never shrinks: `file.check` tells the height a box needs. Allow a spare line for translations.
- Readable sizes: title 28 to 36, body 16 to 20, table 12 to 16, footnote 10 or more.
- `format.text { slide, ids, size, ... }` restyles; `edit.replace { find, replace }` changes wording in the whole deck; `edit.find { query }` lists places.

## Shapes and lines

- `insert.shape`: `shape, x, y, w, h, fill, outline_color, outline_width, text` and the text options. Colors may be `"none"`.
- Shapes: `rect roundRect ellipse triangle rtTriangle diamond pentagon hexagon octagon star5 heart cloud plus wedgeRectCallout rightArrow leftArrow upArrow downArrow leftRightArrow chevron`.
- `insert.line`: `x1, y1, x2, y2, color, width, arrow: true`.
- `arrange.bounds` moves and resizes, `arrange.reorder { slide, ids, to: "front" }` stacks. `arrange.align { edge }`, `arrange.distribute { axis }` and `arrange.group` act on what `edit.select { slide, ids }` selected.

Number cards with a flow below, computed from lists:

```js
const cards = [["1.8 t", "waste avoided"], ["64%", "homes taking part"], ["12", "repair days"]];
const steps = ["Collect", "Sort", "Repair", "Return"];
const objects = [
  ...cards.flatMap(([value, label], i) => {
    const x = 0.8 + i * 4;
    return [
      { type: "shape", shape: "roundRect", x, y: 1.9, w: 3.7, h: 1.8, fill: "#DCE5DA" },
      { type: "text", x: x + 0.25, y: 2.1, w: 3.2, h: 0.75, text: value, size: 36, bold: true, color: "#315C48" },
      { type: "text", x: x + 0.25, y: 2.95, w: 3.2, h: 0.4, text: label, size: 16, color: "#62685E" },
    ];
  }),
  ...steps.flatMap((text, i) => {
    const x = 0.8 + i * 3.1;
    return [
      { type: "shape", shape: "rect", x, y: 4.6, w: 2.4, h: 0.9, fill: "#315C48", text, size: 18, bold: true, color: "#FFFFFF", align: "center", vertical_align: "middle" },
      ...(i < steps.length - 1 ? [{ type: "line", x1: x + 2.45, y1: 5.05, x2: x + 3.05, y2: 5.05, color: "#315C48", width: 2, arrow: true }] : []),
    ];
  }),
];
return await app.exec("slide.build", { theme: "studio", slides: [{ layout: "canvas", kicker: "RESULTS", title: "A year of repair", objects }] });
```
