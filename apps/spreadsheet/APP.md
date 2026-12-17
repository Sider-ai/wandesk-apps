# Spreadsheets (`spreadsheet`)

Edit multi-sheet workbooks, formulas, formatting, and charts. Use read_range to inspect grid values and screenshots to check charts and clipping.

Use `app` directly in asynchronous `app_run` code.

## Common operations

- `app.overview()` returns name, path, status, activeSheet, and sheets.
- `app.wb.sheet(app.aiEnv.sheetId())` reads the tool's current worksheet object.
- `await app.tool("read_range", {range:"A1:D10"})` shows calculated results.
- `await app.tool("write_cells", {start_cell:"A1", values:[["Quantity"],[3]]})` writes a two-dimensional array.
- `await app.tool("format_cells", {range:"A1:D1", bold:true})` changes formatting.
- `await app.tool("manage_sheet", {action, sheet, new_name})` manages sheets. For rename, pass the existing name as `sheet` and the new name as `new_name`.
- `await app.saveToCloud(nameOrPath)` saves the XLSX. With no argument, it uses the current XLSX path or names the file in the app directory if no path is bound.

Ordinary tools return ok, changed, and content. Check ok before continuing.

## Example

```js
const r = await app.tool("manage_sheet",{action:"add",sheet:"Monthly Report"});
if (!r.ok) throw Error(r.content);
const w = await app.tool("write_cells",{start_cell:"'Monthly Report'!A1",values:[["Revenue","Cost","Profit"],[800,300,"=A2-B2"]]});
if (!w.ok) throw Error(w.content);
return await app.tool("read_range",{range:"'Monthly Report'!A1:C2"});
```

## Guides

- [Cells and formulas](help/cells-formulas.md) (`cells-formulas`) Read and write two-dimensional data using A1 addresses, preserve identifiers, and fill formulas with relative references.
- [Cell formatting and dimensions](help/formatting.md) (`formatting`) Set fonts, number formats, borders, row heights, and column widths.
- [Worksheets and structured tables](help/sheets-tables.md) (`sheets-tables`) Switch sheets by name and turn contiguous data into a filterable table.
- [Charts and data series](help/charts.md) (`charts`) Create charts from data ranges and change legends, dimensions, and series styles by chart ID.
