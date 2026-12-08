# 电子表格（spreadsheet）

原生电子表格应用，支持多工作表、完整 Excel 公式引擎、图表、条件格式、透视表、数据验证、排序筛选与 `Ctrl+Z` 撤销。通过 `desktop_app_run(app_id="spreadsheet", code)` 直接操控。

## `app` 上有什么
- `app.wb`：活的工作簿实例（`wb.sheets`、`wb.sheet(id)` 等）。
- `app.env` / `app.aiEnv`：当前工作表与选区上下文。
- `app.overview()`：返回当前活动工作表名与全部工作表列表。
- `app.tool(name, args)`：调用全部 43 个原生电子表格工具。

## 常用写法
```js
// 批量写入数据并填充公式（一次执行完成）
await app.tool('write_cells', {
  start_cell: 'A1',
  values: [
    ['类目', '预算', '实际', '差额'],
    ...args.items.map((it) => [it.name, it.budget, it.actual, null]),
  ],
});
await app.tool('fill_formula', { range: `D2:D${args.items.length + 1}`, formula: '=B2-C2' });
await app.tool('set_column_width', { columns: 'A:D', fit: true });
return { written: args.items.length };
```

## 工具清单（通过 `await app.tool(name, args)` 调用）

### 读取与计算
- `get_workbook_info`: `{}` — 列出所有工作表、数据区域、图表、筛选与当前选区。
- `read_range`: `{ range: "A1:F20", include_formulas?: true, include_formats?: false }`
- `calculate`: `{ formula: "=SUM(B2:B10)", sheet?: "Sheet1" }` — 直接求值但不修改表格。
- `find`: `{ query: "关键词", sheet?: "Sheet1" }`

### 写入与编辑
- `write_cells`: `{ start_cell: "A1", values: [[...]] }` — 以 `"="` 开头自动作为公式计算，数字传 JSON number。
- `fill_formula`: `{ range: "D2:D10", formula: "=B2-C2" }` — 按相对引用向下/向右填充公式。
- `clear_range`: `{ range: "A1:F20", what?: "contents" | "formats" | "all" }`
- `copy_range`: `{ source: "A1:D5", destination: "F1", what?: "all" | "values" | "formulas" | "formats" }`
- `find_replace`: `{ find: "旧值", replace: "新值", range?: "A1:Z100" }`

### 排版、图表与结构
- `format_cells`: `{ range: "A1:D1", bold?: true, fill?: "#e0e7ff", color?: "#1e3a8a", number_format?: "#,##0.00", align?: "center" }`
- `set_column_width`: `{ columns: "A:D", fit: true }`（或指定 `width: 140`）
- `create_chart`: `{ range: "A1:C8", type: "column" | "bar" | "line" | "pie" | "area", title?: "月度支出对比" }`
- `create_table`: `{ range: "A1:D10", name?: "BudgetTable" }`
- `sort_range`: `{ range: "A1:D10", by: [{ column: "C", order: "desc" }], has_header?: true }`
- `manage_sheet`: `{ action: "add" | "rename" | "duplicate" | "delete" | "activate", name?: "Q3汇总", new_name?: "Q3财报" }`
- `freeze_panes`: `{ rows?: 1, columns?: 0 }`
- `select_range`: `{ range: "A1:D10" }`
