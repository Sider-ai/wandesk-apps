# Documents (`documents`)

Write, edit, check and save Word (`.docx`) documents. Everything runs through `app_run`, where `app` is ready to use. Do not read the app's program files or unpack the `.docx`: `doc.read` returns its structure, and this manual and `app.commands("<word>")` hold every argument.

## Write a whole document in one call
Plan the content first, then send it all with `doc.build`. It writes a new file and opens it.

```js
const made = await app.exec("doc.build", {
  path: "/Documents/Bike share review.docx", // overwrite: true replaces an existing file
  page: { size: "A4", marginsCm: { top: 2.2, bottom: 2, left: 2.4, right: 2.4 } },
  theme: { font: "Calibri", size: 11, color: "#1F3A5F" }, // color is for the title and headings
  header: { left: "City Transport Office", right: "2026 review", line: true }, footer: "Page {page} of {pages}",
  blocks: [
    { type: "title", text: "Bike share review 2026" }, { type: "subtitle", text: "Prepared for the transport committee" },
    { type: "heading", level: 1, text: "Summary" },
    "Trips rose **18%** to 412,000. Most growth came from the two new river stations.",
    { type: "heading", level: 1, text: "Results by district" },
    { type: "table", caption: "Table 1. Trips and repairs", totalRow: true,
      align: ["left", "right", "right", "left"],
      rows: [["District", "Trips", "Repairs", "Note"], ["Centre", "231,000", "1,140", "Docks full at 9:00 on weekdays"],
        ["River", "181,000", "620", "Two stations opened in May"], ["Total", "412,000", "1,760", ""]] },
    { type: "heading", level: 1, text: "Next steps" },
    { type: "list", ordered: true, items: ["Add 20 docks in Centre", { text: "Move repairs to River", items: ["Rent the depot", "Train two staff"] }, "Report again in June"] },
  ],
});
return made;
```
It returns `{ path, pages, pageStarts }`: `pageStarts` says what begins each page and how full the page is. If anything is wrong the call throws, naming e.g. `blocks[5].rows[2][1]`, and writes nothing; correct it and send it again.

- A length limit: add `maxPages: 2`. Spacing, then text size and margins are tightened until it fits; `problems` says when the text is simply too long.
- Chinese, Japanese and Korean text gets A4, a suitable font (Microsoft YaHei for Chinese) and centered titles by itself. Set `theme.firstLineIndent: true` for a two-character indent.
- All block types and options (merged cells, pictures, contents, page breaks, column widths): `app_help("documents", "build")`.

## Read what is there
```js
const doc = await app.exec("doc.read"); // the open document; first app.openPath("/Documents/x.docx") for another
const table = await app.exec("doc.read", { table: 1 }); // every cell with font, size, alignment, shading
return { pages: doc.pages, pageStarts: doc.pageStarts, blocks: doc.blocks, cell: table.cells[0] };
```

`blocks` lists each paragraph with `paragraph` (its index, from 0), `page`, `style`, `text`, `size` and other formatting, and each table with `table` (its number, from 1), `cells`, `pages` and `columnWidthsCm`. Indexes move when paragraphs are added or removed: read again before the next change. Rows and columns count from 1.

## Change part of a document
Everything not named stays as it is. Each call is one undo step, and changes nothing if it throws.

```js
await app.exec("doc.edit", { edits: [
  { match: "Most growth came", text: "Nearly all growth came" },
  { table: 1, row: 3, column: 3, text: "650", bold: true, color: "#B91C1C" },
] });
await app.exec("table.format", { table: 1, row: "header", shading: "#1F3A5F", color: "white" });
await app.exec("doc.insert", { after: "Report again in June", blocks: [{ type: "heading", level: 1, text: "Costs" }, "The budget stays at $96,000."] });
await app.exec("edit.replace", { query: "Centre", text: "Old Town" }); // everywhere, headers and footers too
return await app.saveToCloud();
```

- `format.text`, `format.paragraph`, `format.style`, `edit.insert_text` and `edit.delete_selection` take `match` too. When the text occurs several times they change nothing and list the places: add `occurrence: 2`, `all: true`, `paragraph: 4`, or `table: 1, row: 2`. The result gives `total`, `changed` and the `places` changed.
- For table text always use `table.format`, or `table`, `row` and `column`: a word in a cell often occurs in a heading as well.

## Check and save
```js
await app.exec("view.pages"); // then one app_screenshot: up to 8 whole pages side by side; { from: 9 } for more
return (await app.exec("file.overview")).pages;
```

- `await app.exec("view.pages", { page: 2, at: 0.5 })` shows page 2 at reading size, starting halfway down. One look at all pages is enough when `doc.read` agrees; do not go through them screenshot by screenshot.
- `await app.saveToCloud()` waits until the open file is saved; `await app.saveToCloud("/Documents/Copy.docx")` saves a copy and continues in it. `doc.build` has already saved.
- PDF: the user chooses File > Print > Save as PDF. No command writes one.

## Find a command
`app.commands()` lists the groups `file`, `doc`, `edit`, `format`, `insert`, `table`, `layout`, `review`, `view`; `app.commands("table")` or `app.commands("indent")` gives arguments. Run any with `await app.exec(id, args)`. Never say something is impossible before searching here. A misspelt argument is refused with the list of valid ones.

## More (`app_help("documents", topic)`)
- [Blocks, themes and long documents](help/build.md) (`build`) Every `doc.build` block and option, pictures, contents, fitting pages.
- [Editing and formatting text](help/edit.md) (`edit`) Targets, replacing, inserting, deleting, fonts, spacing, styles, lists.
- [Tables](help/tables.md) (`tables`) Formatting, rows, columns, widths, merging, keeping a table on one page.
- [Pages, headers and footers](help/pages.md) (`pages`) Paper, margins, page numbers, first page, breaks, sections.
- [Track changes and comments](help/review.md) (`review`) Recorded edits, accepting and rejecting, comments.
- [Files and Markdown](help/files.md) (`files`) Opening, saving, copies, Markdown import, undo.
