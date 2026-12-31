# Editing and formatting text

Read with `doc.read`, change with the commands below, and read again when indexes matter.

## Say where

- `match`: text inside one paragraph, exactly as written. Add `matchCase` or `wholeWord` when needed.
- `occurrence: 2`: the second place it occurs. `all: true`: every place.
- `paragraph: 4`: the index from `doc.read`, alone or to narrow `match`.
- `table: 1`, with `row` and `column` (from 1; `"last"`, a list, and for rows `"header"`), alone or to narrow `match`.
- With none of them, the current selection.

A `match` that occurs several times without one of these is refused with the list of places. `await app.exec("edit.find", { query: "River" })` lists them beforehand.

## Several changes in one step

`doc.edit` takes `edits`, each with a place and any of `text`, `style`, and the text and paragraph properties. All are checked first, so one mistake changes nothing. New text keeps the look of the text it replaces; `**bold**` works in it.

```js
await app.exec("doc.edit", { edits: [
  { paragraph: 0, text: "Bike share review, 2026" },
  { match: "Prepared for", italic: true },
  { match: "The budget stays", style: "Normal", align: "justify", lineSpacing: 1.3, spaceAfterPt: 10 },
] });
return (await app.exec("doc.read", { limit: 4 })).blocks;
```

## Insert and delete

```js
await app.exec("doc.insert", { before: "Next steps", blocks: ["Repairs are counted per visit.", { type: "table", rows: [["Month", "Visits"], ["May", "140"], ["June", "155"]] }] });
await app.exec("doc.insert", { after: { table: 2 }, blocks: ["Source: workshop log."] });
const doc = await app.exec("doc.read"), extra = doc.blocks.find(b => b.text === "Source: workshop log.");
await app.exec("doc.delete", { paragraph: extra.paragraph }); // or { from: 3, to: 5 }, or { table: 2 }
return await app.exec("doc.delete", { table: 2 });
```

- `doc.insert` places: `after` or `before` a paragraph index, its text, or `{ table: 1 }`; or `at: "end"`, `at: "start"`.
- `edit.insert_text { match, position: "after", text }` adds words inside a paragraph.

## Replace

`edit.replace { query, text }` replaces everywhere, headers and footers included. One place: `occurrence: 2`, or `table: 1, row: 3`. `all: false` replaces the only one there is.

## Format

```js
const one = await app.exec("format.text", { match: "River", table: 1, bold: true, color: "#1D4ED8" });
await app.exec("format.paragraph", { match: "Trips rose", align: "justify", lineSpacing: 1.5, firstLineIndentCm: 0.75 });
await app.exec("format.style", { match: "Costs", styleId: "Heading2" });
return one.places;
```

- `size`, `spaceBeforePt` and `spaceAfterPt` are pt. `lineSpacing` is a multiple; with `lineRule: "exact"` or `"atLeast"` it is pt. A negative `firstLineIndentCm` hangs.
- `font` sets Latin and East Asian letters. `color` takes `#RRGGBB` or a name; `highlight` takes `"yellow"`, `"green"`, `"none"`.
- `clear: true` first removes direct formatting. `format.style { listAvailable: true }` lists the styles of an imported file.
- Lists: `format.list { match, kind: "bullet" }`, `"numbered"`, `"none"`; `levelDelta: 1` indents; `restart: true` starts at 1.
- Links: `insert.hyperlink { match, url }`. Pictures at the cursor: `app.insertImage("/Pictures/a.png", { widthCm: 8 })`; elsewhere an `image` block with `doc.insert`.
