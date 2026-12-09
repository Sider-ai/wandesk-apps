# 电子表格（spreadsheet）

原生电子表格应用，支持多工作表、完整 Excel 公式引擎、图表、条件格式、透视表、数据验证、排序筛选与 `Ctrl+Z` 撤销。通过 `desktop_app_run(app_id="spreadsheet", code)` 直接操控。

## `app` 上有什么
- `app.wb`：活的工作簿实例（`wb.sheets`、`wb.sheet(id)` 等）。
- `app.env` / `app.aiEnv`：当前工作表与选区上下文。
- `app.overview()`：返回当前文件名、云盘路径、保存状态、活动工作表与全部工作表列表。
- `app.saveToCloud(nameOrPath?)`（别名 `app.save`）：静默命名并直接保存 `.xlsx` 到用户云盘（不弹保存框；传文件名如 `"2026预算表"` 会存到默认表格目录，也可传完整路径如 `"电子表格/2026预算表.xlsx"`）。**新建或改完表格后务必调用一次，防止关窗丢稿。**
- `app.tool(name, args)`：调用全部 43 个原生电子表格工具（支持 `save_cloud`）。

## 常用写法
```js
// 一段代码完成：重命名工作表、批量写入、填公式、格式化、自适应列宽、冻结首行、建汇总表与柱状图
await app.tool('manage_sheet', { action: 'rename', sheet: 'Sheet1', new_name: '明细' });
await app.tool('write_cells', {
  start_cell: '明细!A1',
  values: [
    ['类目', '预算', '实际', '差额'],
    ['研发', 100, 92, null],
    ['市场', 80, 88, null],
  ],
});
await app.tool('fill_formula', { range: '明细!D2:D3', formula: '=B2-C2' });
await app.tool('format_cells', { range: '明细!A1:D1', bold: true, fill_color: '#e0e7ff', font_color: '#1e3a8a', align: 'center' });
await app.tool('format_cells', { range: '明细!B2:D3', number_format: '#,##0.00' });
await app.tool('freeze_panes', { sheet: '明细', rows: 1, columns: 0 });
await app.tool('set_column_width', { sheet: '明细', columns: 'A:D', width: 'fit' });
await app.tool('create_chart', { data_range: '明细!A1:C3', type: 'column', title: '预算与实际对比', anchor_cell: 'F1' });
await app.saveToCloud('预算与实际对比');
return app.overview();
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
> 提示：所有 `range` / `start_cell` / `data_range` 均支持带工作表名前缀（如 `"大区汇总!A1:D6"`）；省略表名时默认作用于当前活动表（可用 `manage_sheet({ action: "activate", sheet: "表名" })` 切换）。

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

### 排版、图表与结构（注意精确字段名！）
- `format_cells`: `{ range: "A1:D1", bold?: true, italic?: false, fill_color?: "#e0e7ff", font_color?: "#1e3a8a", font_size?: 11, number_format?: "#,##0.00" | "0.0%" | "percent", align?: "left" | "center" | "right", borders?: "all" | "outer" | "inner" | "none" }`
- `set_column_width`: `{ sheet?: "明细", columns: "A:D", width: "fit" | 140 }`（自适应列宽必须传 `width: "fit"`，也可传像素值 `24..800`）
- `create_chart`: `{ data_range: "A1:C8", type: "column" | "bar" | "line" | "pie" | "area", title?: "月度支出对比", anchor_cell?: "F1" }`（数据范围字段名是 `data_range`，不是 `range`）
- `create_table`: `{ range: "A1:D10", name?: "BudgetTable", totals_row?: false }`
- `sort_range`: `{ range: "A1:D10", keys: [{ column: "C", ascending: false }], has_header?: true }`
- `manage_sheet`: `{ action: "add" | "rename" | "duplicate" | "delete" | "activate", sheet?: "Sheet1", new_name?: "明细" }`（新建时用 `sheet` 指定新表名；重命名时 `sheet` 为原表名、`new_name` 为新表名）
- `freeze_panes`: `{ sheet?: "明细", rows?: 1, columns?: 0 }`
- `select_range`: `{ range: "A1:D10" }`
