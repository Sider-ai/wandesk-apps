# Tables

Tables are named by number, from 1, in document order; rows and columns count from 1. No cursor is needed. Create a table with a `table` block in `doc.build` or `doc.insert` (`app_help("documents", "build")`).

## Format

`table.format` changes the whole table, or only `row` and `column`: a number, a list, `"last"`, and for rows `"header"`.

```js
await app.exec("table.format", { table: 1, font: "Arial", size: 9.5, borders: "horizontal", borderColor: "#94A3B8", paddingPt: 3 });
await app.exec("table.format", { table: 1, row: "header", bold: true, color: "white", shading: "#1F3A5F", align: "center" });
await app.exec("table.format", { table: 1, column: [2, 3], align: "right" });
await app.exec("table.format", { table: 1, row: "last", shading: "#E2E8F0" });
return (await app.exec("doc.read", { table: 1 })).cells.slice(0, 5);
```

Other properties: `italic`, `underline`, `valign`, `lineSpacing`, `spaceBeforePt`, `spaceAfterPt`, `shading: "none"`, `tableAlign`. The result gives the number of cells and the rows changed.

## Rows and columns

Each call does one thing.

```js
await app.exec("table.rows", { table: 1, insertAfter: 3, data: [["Harbour", "0", "0", "Opens in 2027"], ["Airport", "0", "0", "Planned"]] });
await app.exec("table.columns", { table: 1, insertAfter: 3, data: [["Stations", "14", "9", "0", "0", "23"]] });
await app.exec("table.columns", { table: 1, widthsCm: [3, 2.6, 2.6, 2.4, 5.4] });
await app.exec("table.rows", { table: 1, delete: 5 });
return (await app.exec("doc.read", { table: 1 })).columnWidthsCm;
```

- Inserted rows look like the row above, and like the body when they follow the header. The table keeps its width.
- `table.rows` also sets `heightCm` (with `row`), `headerRows` and `keepOnOnePage: true`. `table.columns` also deletes: `delete: [2, 3]` or `"last"`.
- One cell's text: `doc.edit { edits: [{ table: 1, row: 2, column: 4, text: "New" }] }`. Line breaks make paragraphs in the cell.

## Merge and split

```js
await app.exec("table.cells", { table: 1, row: 4, column: [4, 5], action: "merge" }); // cells of one row, or of one column
await app.exec("table.cells", { table: 1, row: 4, column: 4, action: "split" });
return (await app.exec("doc.read", { table: 1 })).cells.length;
```

In `doc.read`, `"\u2190"` (arrow left) marks a position covered by the cell to its left and `"\u2191"` (arrow up) by the cell above. Merging keeps the text of all cells. Merging and deleting tables is refused while changes are tracked.

## A table that breaks across pages

`doc.read` gives `pages` for each table, and `pageStarts[n].continues` names the table and row a page goes on with. Rows never split. For a short table use `table.rows { table: 1, keepOnOnePage: true }`; a long one repeats its header.
