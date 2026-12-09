# Spreadsheet (`spreadsheet`)

Native spreadsheet engine with multi-sheet workbooks, Excel formula engine, charts, conditional formatting, pivot tables, data validation, sorting/filtering, and undo (`Ctrl+Z`). Control via `desktop_app_run(app_id="spreadsheet", code)`.

## Exposed `app` API
- `app.wb`: Live workbook instance (`wb.sheets`, `wb.sheet(id)`).
- `app.env` / `app.aiEnv`: Active sheet and selection context.
- `app.overview()`: Returns file name, cloud path, save status, active sheet, and all sheets.
- `app.saveToCloud(nameOrPath?)` (alias `app.save`): Silently name and save `.xlsx` directly to the user's cloud storage (no file picker dialog; pass a name like `"Q1 Budget"` or full path like `"Spreadsheets/Q1 Budget.xlsx"`). **Always call after creating or editing a workbook so work is not lost when closing the window.**
- `app.tool(name, args)`: Invoke all 43 native spreadsheet tools (including `save_cloud`).

## Golden Pattern
```js
await app.tool('manage_sheet', { action: 'rename', sheet: 'Sheet1', new_name: 'Details' });
await app.tool('write_cells', {
  start_cell: 'Details!A1',
  values: [
    ['Category', 'Budget', 'Actual', 'Variance'],
    ['R&D', 100, 92, null],
    ['Marketing', 80, 88, null],
  ],
});
await app.tool('fill_formula', { range: 'Details!D2:D3', formula: '=B2-C2' });
await app.tool('format_cells', { range: 'Details!A1:D1', bold: true, fill_color: '#e0e7ff', font_color: '#1e3a8a', align: 'center' });
await app.tool('format_cells', { range: 'Details!B2:D3', number_format: '#,##0.00' });
await app.tool('freeze_panes', { sheet: 'Details', rows: 1, columns: 0 });
await app.tool('set_column_width', { sheet: 'Details', columns: 'A:D', width: 'fit' });
await app.tool('create_chart', { data_range: 'Details!A1:C3', type: 'column', title: 'Budget vs Actual', anchor_cell: 'F1' });
await app.saveToCloud('Budget vs Actual');
return app.overview();
```

## Tool Reference (`await app.tool(name, args)`)
> All `range`, `start_cell`, and `data_range` arguments accept a sheet prefix (e.g. `"Summary!A1:D6"`); omitting it targets the active sheet (switch via `manage_sheet({ action: "activate", sheet: "SheetName" })`).

### Read & Evaluate
- `get_workbook_info`: `{}` — List all sheets, used ranges, charts, filters, and selection.
- `read_range`: `{ range: "A1:F20", include_formulas?: true, include_formats?: false }`
- `calculate`: `{ formula: "=SUM(B2:B10)", sheet?: "Sheet1" }` — Evaluate without modifying cells.
- `find`: `{ query: "keyword", sheet?: "Sheet1" }`

### Write & Edit
- `write_cells`: `{ start_cell: "A1", values: [[...]] }` — Strings starting with `"="` are formulas; pass numbers as JSON numbers.
- `fill_formula`: `{ range: "D2:D10", formula: "=B2-C2" }` — Fill relative formulas down/across.
- `clear_range`: `{ range: "A1:F20", what?: "contents" | "formats" | "all" }`
- `copy_range`: `{ source: "A1:D5", destination: "F1", what?: "all" | "values" | "formulas" | "formats" }`
- `find_replace`: `{ find: "old", replace: "new", range?: "A1:Z100" }`

### Formatting, Charts & Structure (exact parameter names)
- `format_cells`: `{ range: "A1:D1", bold?: true, italic?: false, fill_color?: "#e0e7ff", font_color?: "#1e3a8a", font_size?: 11, number_format?: "#,##0.00" | "0.0%" | "percent", align?: "left" | "center" | "right", borders?: "all" | "outer" | "inner" | "none" }`
- `set_column_width`: `{ sheet?: "Details", columns: "A:D", width: "fit" | 140 }` (use `width: "fit"` for auto-fit, or pixel number `24..800`)
- `create_chart`: `{ data_range: "A1:C8", type: "column" | "bar" | "line" | "pie" | "area", title?: "Monthly Spend", anchor_cell?: "F1" }` (field is `data_range`, NOT `range`)
- `create_table`: `{ range: "A1:D10", name?: "BudgetTable", totals_row?: false }`
- `sort_range`: `{ range: "A1:D10", keys: [{ column: "C", ascending: false }], has_header?: true }`
- `manage_sheet`: `{ action: "add" | "rename" | "duplicate" | "delete" | "activate", sheet?: "Sheet1", new_name?: "Details" }`
- `freeze_panes`: `{ sheet?: "Details", rows?: 1, columns?: 0 }`
- `select_range`: `{ range: "A1:D10" }`
- `save_cloud`: `{ name?: "Budget", path?: "Spreadsheets/Budget.xlsx" }`
