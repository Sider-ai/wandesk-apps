# Worksheets and Structured Tables

Switch worksheets by name and convert a contiguous data range into a table with filters.

## Find a worksheet

- `app.overview()` returns activeSheet and sheets.
- Each entry in sheets has an id and name. Use the name for a tool's sheet parameter.
- `app.wb.sheet(id)` reads a worksheet by its internal ID.
- `app.env.sheetId()` identifies the current worksheet in the UI; `app.aiEnv.sheetId()` identifies it in the tool context.
- Use `await app.tool("get_workbook_info")` to inspect the workbook structure.
- Use `await app.tool("get_sheet_details", {sheet})` to inspect rules and objects outside tables.

## Manage worksheets

- `await app.tool("manage_sheet", {action, sheet, new_name})` accepts these parameters as appropriate for the action.
- For add, sheet is the new worksheet name; omit it to generate a name automatically.
- For rename, pass sheet as the current name and new_name as the new name.
- duplicate copies a worksheet; delete removes it. Check references and authorization before deleting.
- activate switches the current worksheet. Unhide a hidden worksheet in the UI first.
- Workbook structure protection prevents adding, renaming, duplicating, and deleting worksheets.
- `freeze_panes` accepts sheet, rows, and columns. The latter two specify the number of rows and columns to freeze; 0 removes the freeze.

## Create a table

- `await app.tool("create_table", {range, name, totals_row})` operates on existing data.
- range is required. The first row becomes the header, so use unique, nonempty text headings.
- name is optional. Use letters, numbers, and underscores, and avoid duplicate names and cell addresses.
- totals_row is a boolean and defaults to false. Check the space below the table before enabling it.
- The table provides filters and alternating row colors, and formulas can reference it by name.
- Chart sheets do not have editable cells.

## Add and activate a worksheet

```js
const sheet = "Sales";
const add = await app.tool("manage_sheet",{action:"add",sheet});
if (!add.ok) throw Error(add.content);
const active = await app.tool("manage_sheet",{action:"activate",sheet});
if (!active.ok) throw Error(active.content);
return app.overview();
```

## Convert existing data into a table

```js
const range = "Sales!A1:D12";
const r = await app.tool("create_table",{range,name:"SalesData",totals_row:false});
if (!r.ok) throw Error(r.content);
return await app.tool("get_workbook_info");
```

## Check the result

1. Check the actual worksheet name after creation and explicitly activate it if necessary.
2. Check that the first row of data was not mistaken for a header.
3. Confirm that the new table range does not overlap an existing table.
4. Include worksheet names in batch tasks where possible to avoid writing to the wrong location if the user switches worksheets.

## Source files

- `src/lib/wandesk-app.js`
- `src/core/aitools.js`
- `src/core/workbook.js`
