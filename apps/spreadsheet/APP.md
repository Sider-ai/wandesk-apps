# 电子表格（`spreadsheet`）

编辑多表工作簿、公式、格式和图表。网格中的值请用 read_range 读取，图表和裁切情况用截图检查。

在 `desktop_app_run` 的异步代码中直接使用 `app`。

## 常用操作

- `app.overview()` 查看 name、path、status、activeSheet 和 sheets。
- `app.wb.sheet(app.aiEnv.sheetId())` 读取工具当前工作表对象。
- `await app.tool("read_range", {range:"A1:D10"})` 查看计算结果。
- `await app.tool("write_cells", {start_cell:"A1", values:[["数量"],[3]]})` 写二维数组。
- `await app.tool("format_cells", {range:"A1:D1", bold:true})` 修改格式。
- `await app.saveToCloud(nameOrPath)` 保存 XLSX。省略参数沿用当前 XLSX 路径，未绑定时在应用目录命名。
普通工具返回 ok、changed、content。检查 ok 后再执行后续步骤。

## 示例

```js
const r = await app.tool("manage_sheet",{action:"add",sheet:"月报"});
if (!r.ok) throw Error(r.content);
const w = await app.tool("write_cells",{start_cell:"月报!A1",values:[["收入","成本","利润"],[800,300,"=A2-B2"]]});
if (!w.ok) throw Error(w.content);
return await app.tool("read_range",{range:"月报!A1:C2"});
```

## 专题目录

- [单元格与公式](help/cells-formulas.md)（`cells-formulas`） 按 A1 地址读写二维数据，保留编号并按相对引用填充公式。
- [单元格格式与尺寸](help/formatting.md)（`formatting`） 设置字体、数字格式、边框、行高和列宽。
- [工作表与结构化表格](help/sheets-tables.md)（`sheets-tables`） 按名称切换工作表，将连续数据区转换成带筛选的表格。
- [图表与数据系列](help/charts.md)（`charts`） 通过数据区域创建图表，用图表 ID 修改图例、尺寸和系列样式。
