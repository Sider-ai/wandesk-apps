# 表格与单元格

在光标处建表，控制列宽、重复表头和合并区域。

## 插入位置

- `app.engine.insertTable(rows, columns)` 在当前光标插入表格。
- 参数均为整数，行数 1 到 500，列数 1 到 32。
- 底层 `app.engine.model.insertTable(rows = 2, columns = 2, availableWidth)` 接受可用宽度。
- 优先调用编辑器入口，它会根据父单元格计算嵌套表格可用宽度。
- 非空文本选区会被拒绝。先放置光标。
- `app.engine.model.tableContext` 可判断光标是否已在表中。

## 设置宽度

- `app.engine.setTableProperties(patch)` 作用于当前表格。
- layout 支持 fixed 和 autofit，alignment 支持 left、center、right。
- columns 为正整数数组，每列一个宽度，单位为 twip，1 英寸为 1440 twip。
- indent 是整数 twip，范围 -31680 到 31680。
- width 为含 type 和 value 的对象，类型为 auto、nil、dxa 或 pct。
- dxa 使用正整数 twip，pct 每单位为 0.02%，5000 表示 100%。
- `app.engine.fitTable(mode)` 可用 contents 或 page。

## 表内操作

- `app.engine.setTableHeaderRows(count)` 从首行起重复，0 取消，不能超过总行数。
- 纵向合并可能扩大表头范围。
- `app.engine.setCellVerticalAlignment(value)` 接受 top、center、bottom 或 null 清除。
- `app.engine.mergeCells()` 合并当前单元格选区，`app.engine.splitCell()` 拆分。
- `app.engine.mergeCellBelow()` 尝试向下合并。
- `app.engine.insertTableRow()` 和 `app.engine.insertTableColumn()` 在表内操作。
- `app.engine.tabCell(1)` 到下一格，最后一格可能新增一行。

## 新建三列表格

```js
const e = app.engine;
if (e.model.tableContext) throw Error("请将光标放在表外");
if (!e.insertTable(4, 3)) throw Error("无法插入表格");
return app.overview();
```

## 设置当前三列表格

```js
const e = app.engine;
const table = e.model.tableContext?.table;
if (table?.grid.length !== 3) throw Error("请选择三列表格");
if (!e.setTableProperties({layout:"fixed", columns:[2400,3600,2400]})) throw Error("列宽设置失败");
e.setTableHeaderRows(1);
return table.rows.length;
```

## 核对结果

1. 检查宽度总和能否放入版心。
2. 在跨页处检查重复表头，表头不会自动加粗。
3. 合并前确认选区没有包含多余的数据。
4. 按 Tab 浏览时避免在末格新增空行。

## 源码位置

- `src/main.js`
- `src/engine/canvas-editor.js`
- `src/engine/model.js`
- `src/engine/cell-alignment.js`
