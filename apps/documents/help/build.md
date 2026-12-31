# Blocks, themes and long documents

`doc.build` writes a new file from one description. `doc.insert` takes the same `blocks` for an open document.

## Blocks

| type | fields |
|---|---|
| a plain string | a paragraph |
| `title`, `subtitle` | `text` |
| `heading` | `level` 1 to 6, `text` |
| `paragraph` | `text`, `style` (a paragraph style name) |
| `list` | `items` (strings or `{ text, items }`), `ordered`, `numbering` such as `"(1)"`, `"a)"`, `"I."`, `continue: true` to go on counting |
| `table` | `rows`, see below |
| `image` | `path` (a file such as `/Pictures/a.png`), `widthCm`, `heightCm`, `alt`, `caption`, `align` |
| `toc` | table of contents from the headings: `title`, `levels` |
| `divider` | a thin line: `color` |
| `pageBreak` | the next block starts a page |

- Text blocks and lists also take `font`, `size` (pt), `bold`, `italic`, `underline`, `strike`, `color`, `highlight`, `verticalAlign`, and `align` (`left`, `center`, `right`, `justify`), `lineSpacing`, `spaceBeforePt`, `spaceAfterPt`, `indentLeftCm`, `firstLineIndentCm`, `shading`, `keepNext`, `pageBreakBefore`.
- `text` may hold `**bold**`, or be a list: `["Total ", { text: "$12", bold: true, color: "#B91C1C" }, { text: "source", link: "https://example.com" }]`. A line break in a string stays inside the paragraph.

## Tables

- `rows` is a list of rows; a cell is a string, or `{ text, bold, color, align, valign, shading, colSpan, rowSpan }`. As in HTML, leave out the cells a merged cell covers.
- `headerRows` (default 1) is shaded, bold and repeated on every page; use 0 for a form. `totalRow: true` makes the last row bold. `banded: true` shades every second row.
- `align` is one value or a list with one for each column. Widths follow the text; set them with `columnWidthsCm: [3, 6, 4]` or in proportion with `columnWidths: [1, 2, 1]`.
- `borders`: `all`, `horizontal`, `outer`, `none`. Also `borderColor`, `headerShading`, `headerColor`, `rowHeightCm`, `size`, `font`, `caption`, and `keepTogether: true` to keep a short table on one page.

## Document options

- `page`: `size` (`A4`, `A3`, `A5`, `Letter`, `Legal`), `orientation`, `marginsCm` (a number or `{ top, right, bottom, left }`), `columns`.
- `theme`: `font`, `headingFont`, `size`, `color`, `titleAlign`, `align`, `lineSpacing`, `spaceAfterPt`, `firstLineIndent`, `tableSize`. They become the document's styles.
- `header`, `footer`: text, or `{ left, center, right, line, size, color }`. `{page}` and `{pages}` become the numbers. `skipFirstPage: true` leaves the first page without them; `pageNumberStart: 0` changes the count.
- `maxPages`: fit into this many pages. `properties`: `{ title, subject, creator, keywords }`.

## Example: cover, contents, merged cells

```js
return await app.exec("doc.build", {
  path: "/Documents/Garden handbook.docx", overwrite: true, skipFirstPage: true,
  theme: { font: "Georgia", headingFont: "Arial", color: "#14532D", align: "justify" },
  header: "Garden handbook", footer: { left: "Hill Park", right: "{page}" },
  blocks: [
    { type: "title", text: "Garden handbook", spaceBeforePt: 160 }, { type: "subtitle", text: "For volunteers" },
    { type: "pageBreak" }, { type: "toc", title: "Contents", levels: 2 },
    { type: "pageBreak" }, { type: "heading", level: 1, text: "Opening hours" },
    { type: "table", headerRows: 2, align: ["left", "center", "center"], rows: [
      [{ text: "Area", rowSpan: 2 }, { text: "Open", colSpan: 2 }], ["Summer", "Winter"],
      ["Greenhouse", "8:00-20:00", "9:00-16:00"], ["Orchard", { text: "Always open", colSpan: 2, italic: true }]] },
    { type: "heading", level: 2, text: "Keys" },
    { type: "list", items: ["Collect the key at the gate", ["Questions: ", { text: "garden desk", bold: true }]] },
    { type: "divider" }, { type: "paragraph", text: "Printed on recycled paper.", align: "center", italic: true, color: "#6B7280" },
  ],
});
```

## Example: one page at most

```js
return await app.exec("doc.build", {
  path: "/Documents/Notice.docx", overwrite: true, maxPages: 1, page: { size: "Letter" },
  blocks: [{ type: "heading", level: 1, text: "Water shut-off" }, "The water is off on Monday from 9:00 to 12:00.",
    { type: "list", ordered: true, numbering: "(1)", items: ["Fill a kettle before nine", "Close every tap", "Let the tap run for a minute afterwards"] }],
});
```

## Common errors

- `already exists`: pass `overwrite: true` (the old file goes to its version history) or another name.
- `has no field`: the message lists the valid fields of that block.
- `columnWidthsCm add up to ...`: the widths must fit in the page minus its margins.
- After changing headings later, run `await app.exec("doc.update_contents")` to rebuild the contents.
