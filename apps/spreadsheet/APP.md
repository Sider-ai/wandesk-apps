# Spreadsheets (`spreadsheet`)

Edit workbooks, calculate formulas, format cells, and build tables and charts. Use `cells.read` to check calculated values and `app_screenshot` to verify charts and column widths.

Use `app` directly in asynchronous `app_run` code.

## Unified Command Registry (Discover Any Feature)

Commands follow `group.action` across eight groups — `file`, `edit`, `sheet`, `cells`, `format`, `table`, `chart`, and `view`.

- `app.commands()` lists groups, counts, and command IDs.
- `app.commands("cells,format")` returns argument schemas for those groups. Use `"all"` or `"*"` for every command.
- `app.commands("new_name")` searches IDs, groups, descriptions, and argument names. Native tool names such as `read_range` work too.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }` or throws with a correction hint. Native tool results include `changed` and `content`.

Search with `app.commands("<keyword>")` before concluding a feature is unavailable.

## Fast-Lane L1 Shortcuts

- `app.overview()` returns name, path, status, activeSheet, sheets, canUndo, and canRedo.
- `await app.undo(steps?)` and `await app.redo(steps?)` use the editor history. Both default to one step and report the actual count.
- `await app.exec("sheet.manage", { action: "rename", sheet: "Sheet1", new_name: "Sales" })` renames a sheet. For add, duplicate, activate, or delete, pass only `action` and `sheet`.
- `await app.saveToCloud(nameOrPath)` or `await app.exec("file.save", { path })` saves an XLSX. Omit the target to use the current XLSX path or the app directory.
- `await app.tool(name, args)` still runs native tools. Check `ok` before continuing. Use `app.wb.sheet(app.aiEnv.sheetId())` for direct worksheet access.

## Example (One-Script Edit, Format & Save)

```js
await app.exec("sheet.manage", { action: "add", sheet: "Monthly Report" });
await app.exec("sheet.manage", { action: "activate", sheet: "Monthly Report" });
await app.exec("cells.write", {
  start_cell: "A1",
  values: [["Revenue", "Cost", "Profit"], [800, 300], [950, 400]]
});
await app.exec("cells.fill_formula", { range: "C2:C3", formula: "=A2-B2" });
await app.exec("format.cells", { range: "A1:C1", bold: true });
const { content } = await app.exec("cells.read", { range: "A1:C3" });
return { content, saved: await app.saveToCloud() };
```

## Deep-Dive Topics (`app_help("spreadsheet", topic)`)

- [Cells and formulas](help/cells-formulas.md) (`cells-formulas`) Read and write two-dimensional data using A1 addresses, preserve identifiers, and fill formulas with relative references.
- [Cell formatting and dimensions](help/formatting.md) (`formatting`) Set fonts, number formats, borders, row heights, and column widths.
- [Worksheets and structured tables](help/sheets-tables.md) (`sheets-tables`) Switch sheets by name and turn contiguous data into a filterable table.
- [Charts and data series](help/charts.md) (`charts`) Create charts from data ranges and change legends, dimensions, and series styles by chart ID.
