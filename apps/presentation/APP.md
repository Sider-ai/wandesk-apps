# Presentations (`presentation`)

Build and edit PowerPoint (`.pptx`) decks: slides, text, tables, native charts, pictures and speaker notes. Everything runs through `app_run`, where `app` is ready to use. Do not read the app's program files; this manual and `app.commands("<word>")` hold every argument.

## Build a deck in one call
`slide.build` adds complete slides, checks them and reports problems. Plan all slides first, then send them together.

```js
const deck = await app.exec("slide.build", {
  theme: "cobalt",
  replace: true, // removes the slides that were there; omit to append
  slides: [
    { layout: "title", kicker: "CITY LIBRARY", title: "Reading\nhabits 2025", body: "What members borrowed and when", notes: "Welcome everyone. Ten minutes, questions at the end." },
    { layout: "canvas", kicker: "01 / LOANS", title: "Digital loans passed print in June", footer: "Source: loan system",
      notes: "Point at the crossing lines first.",
      objects: [
        { type: "chart", kind: "line", x: 0.8, y: 1.8, w: 7.6, h: 4.7, number_format: "#,##0",
          categories: ["Mar", "Apr", "May", "Jun", "Jul"],
          series: [{ name: "Print", values: [4200, 4100, 3900, 3600, 3500] }, { name: "Digital", values: [2900, 3200, 3500, 3900, 4300] }] },
        { type: "shape", shape: "rect", x: 8.8, y: 1.9, w: 3.7, h: 2.1, fill: "#DBE5FA" },
        { type: "text", x: 9.05, y: 2.1, w: 3.2, h: 0.8, text: "+48%", size: 40, bold: true, color: "#245CE0" },
        { type: "text", x: 9.05, y: 3.0, w: 3.2, h: 0.8, text: "digital loans, March to July", size: 16 },
        { type: "text", x: 8.8, y: 4.4, w: 3.7, h: 1.9, size: 16, list: "bullet", text: "Audiobooks lead growth\nPrint is steady for children\nWeekends are busiest" },
      ] },
    { layout: "canvas", kicker: "02 / BRANCHES", title: "Riverside lends the most per visitor",
      objects: [
        { type: "table", x: 0.8, y: 1.9, w: 11.7, size: 16, col_widths: [2, 1, 1, 1], aligns: ["left", "right", "right", "right"],
          rows: [["Branch", "Visitors", "Loans", "Per visitor"], ["Riverside", "3,120", "7,488", "2.4"], ["Old Town", "4,050", "7,290", "1.8"], ["Hillside", "1,980", "2,970", "1.5"]] },
      ] },
    { layout: "columns", kicker: "03 / NEXT", title: "Three steps for spring",
      columns: [{ heading: "Extend", body: "Open on Sundays" }, { heading: "Lend", body: "Add 60 e-readers" }, { heading: "Listen", body: "Survey in April" }] },
  ],
});
if (deck.problems.length) return deck; // fix these before saving
return { deck, file: await app.saveToCloud("/Documents/Reading habits.pptx") };
```

It returns `{ slideCount, built: [{ slide, objectIds }], problems, ignored? }`. `problems` must be empty: each names the slide, object id and the height needed. If any object is wrong the call throws, naming e.g. `slides[1].objects[0] (chart)`, and adds nothing, so correct it and send it again.

## Coordinates
- Say only what the user gave you. A promise, date, price or figure they did not state is a guess: leave it out, or mark it as one in your reply.
- Slide `13.333 × 7.5` inches, origin top left. Positions are inches, font sizes points, colors `#RRGGBB`, slide numbers 1-based.
- `canvas`: title on top; keep objects within **x 0.8–12.5, y 1.8–6.6**. Two halves: x 0.8 and 6.8, w 5.7. Three cards: x 0.8, 4.8, 8.8, w 3.7. Four: x 0.8, 3.8, 6.8, 9.8, w 2.7.
- Text height per line is size × 1.2 / 72 in: 16 pt needs 0.27, 28 pt 0.47, 40 pt 0.67. A CJK character is as wide as the font size, a Latin letter about half.
- Objects stack in the order given: put a card's shape before its text.

## Layouts and themes
| layout | takes |
| --- | --- |
| `title` | `title` (2 lines), `body` (21 pt): opening slide |
| `canvas` | `title` (1 line, about 40 CJK or 60 Latin characters): free area for objects |
| `content` | `title`, `body` (up to 6 lines at 25 pt) |
| `columns` | `title`, `columns: [{ heading, body }]`, 1 to 3 |
| `section` | `title`, `body` on the accent color |
| `blank` | nothing; place all text yourself |

All take `kicker` (14 pt label on top), `footer` (9 pt, adds the page number), `notes`, and in `slide.build` also `background` and `transition`. When the user needs large type, pass `minSize` (points) to `slide.build` and `file.check`, leave `kicker` out, and enlarge what they report with `format.text`.

| theme | background | text | accent | muted | panel |
| --- | --- | --- | --- | --- | --- |
| `studio` | `#F5F3EE` | `#202420` | `#315C48` | `#62685E` | `#DCE5DA` |
| `cobalt` | `#F0F4FC` | `#15284B` | `#245CE0` | `#506581` | `#DBE5FA` |
| `clay` | `#FCF1EB` | `#44251F` | `#AD4930` | `#76594E` | `#EFD8CC` |
| `midnight` | `#18222B` | `#F1F5EE` | `#B9D8A0` | `#BCC8CA` | `#2C3B45` |

Text, tables and charts take the theme's colors by themselves; use the table's values for cards and highlights. Leave `font` out: every language, Chinese included, already displays.

## Check, change, save
- **Look**: `await app.exec("edit.select", { slide: 2 })`, then `app_screenshot`. It shows the selected slide. Do not start a slide show to check; if one is running, `view.endShow`.
- **Read**: `slide.read { slide }` lists every object with id, position, text, table cells and chart data.
- **Change**: `edit.set_text { slide, id, text }`, `arrange.bounds { slide, items: [{ id, x, y, w, h }] }`, `edit.chart`, `edit.set_table_cells`, `format.text`, `format.objects`, `edit.delete_objects { slide, ids }`; then `file.check`.
- **Add one object**: `insert.text|shape|line|table|chart|image` with `slide` and the same fields. They return `{ slide, ids: [7] }`.
- **Save**: `app.saveToCloud("/Documents/Name.pptx")` creates folders, replaces a file of that name and returns `{ path }`. Autosave then keeps that file current. `file.new { name, theme }` starts another deck without touching this one.
- **State**: `app.overview()` gives name, path, saved, slideCount, slideIndex (0-based) and theme. `app.undo(n)`, `app.redo(n)`.

Commands return `{ ok: true, id, ...result }` or throw an error that says what to write. Lists: `app.commands()`; arguments: `app.commands("insert.table")`.

## Topics (`app_help("presentation", topic)`)
- [Charts, tables and pictures](help/media-charts.md) (`media-charts`): chart options, table styling, images.
- [Slides and text](help/slides-text.md) (`slides-text`): slide order, notes, text, shapes, cards and flow diagrams.
- [Themes, saving and export](help/themes-export.md) (`themes-export`): recolor, save paths, PDF and images.
