# Pages, headers and footers

## Paper and margins

```js
return await app.exec("layout.page_setup", { size: "A4", orientation: "portrait", marginTopCm: 2, marginBottomCm: 2, marginLeftCm: 2.5, marginRightCm: 2.5 });
```

- `size`: `A4`, `A3`, `A5`, `Letter`, `Legal`, or `widthCm` and `heightCm`. `columns`: 1 to 4.
- With several sections, `scope: "document"` changes all, `"section"` the current one, `"forward"` from the cursor on. Go to a place first with `edit.select { paragraph: 12 }`.

## Header, footer and page numbers

```js
return await app.exec("layout.header_footer", {
  header: { left: "City Transport Office", right: "Draft", line: "#1F3A5F" },
  footer: { text: "{page} / {pages}", align: "right", size: 9, color: "#6B7280" },
  skipFirstPage: true,
});
```

- `header` and `footer`: text (centered), `{ text, align }`, or `{ left, center, right }`, with `line`, `font`, `size`, `bold`, `color`. `{page}` is the page number, `{pages}` the page count. `null` empties one; what is not named stays.
- `skipFirstPage: true` leaves the first page without header and footer. `pageNumberStart: 0` with it numbers the page after a cover as 1.
- `pageNumberFormat`: `decimal`, `lowerRoman`, `upperRoman`, `lowerLetter`, `upperLetter`.
- To change words in a header, use `edit.replace`. `doc.read` returns the header and footer text.

## Breaks

- A block starts a page: `format.paragraph { match: "Costs", pageBreakBefore: true }`; `false` removes it.
- A heading always stays with the text after it. Keep other paragraphs together with `keepNext: true`.
- A new section, for example for a landscape page: `insert.break { kind: "nextPage" }` at the cursor.

## Fewer or more pages

Read `pages` and `pageStarts` (what begins each page, `fullPercent`) with `doc.read`. To shorten, change one thing for the whole document and read the count in the same call:

```js
await app.exec("format.paragraph", { all: true, lineSpacing: 1.1, spaceAfterPt: 4 });
const { pages, pageStarts } = await app.exec("doc.read", { limit: 1 });
return { pages, pageStarts };
```
