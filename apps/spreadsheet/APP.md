# Spreadsheet (`spreadsheet`) — APP.md

原生电子表格应用，支持多工作表、完整 Excel 公式引擎、图表、条件格式、透视表、数据验证、排序筛选与 `Ctrl+Z` 撤销。

## 核心工作流
1. 了解当前工作簿：调用 `get_workbook_info` 获取所有工作表名和数据范围。
2. 读取数据：调用 `read_range` 查看单元格值与公式。
3. 批量写入数据与公式：优先使用 `write_cells`（一次写入整块二维数组）和 `fill_formula`（整列自动填充相对公式）。
4. 美化与可视化：使用 `format_cells`、`set_column_width`、`create_chart`、`create_table`、`add_conditional_format`。

## 常用 Actions（通过 `desktop_app_call(app_id="spreadsheet", action, args)` 调用）

### 读取与计算
- `get_workbook_info`: `{}` — 列出所有工作表、数据区域、图表、筛选与当前选区。
- `read_range`: `{ range: "A1:F20", include_formulas?: true, include_formats?: false }`
- `calculate`: `{ formula: "=SUM(B2:B10)", sheet?: "Sheet1" }` — 直接求值但不修改表格。
- `find`: `{ query: "关键词", sheet?: "Sheet1" }`

### 写入与编辑
- `write_cells`:
  - `start_cell` (必填): 左上角单元格，如 `"A1"` 或 `"Summary!B2"`
  - `values` (必填): 二维数组 `[["类目", "预算", "实际", "差额"], ["房租", 3500, 3500, "=B2-C2"]]`
  - 以 `"="` 开头的字符串自动作为公式计算；数字请传 JSON number。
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
