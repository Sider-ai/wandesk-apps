# 单元格格式与尺寸

设置字体、数字格式、边框、行高和列宽。

## 格式参数

- `await app.tool("format_cells", args)` 要求 args.range 为 A1 范围。
- bold、italic、underline、strikethrough、wrap 使用布尔值。
- font_size 使用 pt，6 到 72，按 0.5 pt 取整。
- font_color 和 fill_color 使用 #rrggbb，传 none 可恢复默认文字色或取消填充。
- align 取 left、center、right。
- vertical_align 取 top、middle、bottom。
- borders 取 all、outer、inner、none，仅提交需要改变的属性。

## 显示数值

- number_format 接受 general、number、currency、percent、date、time、datetime、text、scientific。
- 自定义格式代码最长 255 个字符，例 `#,##0.00`。
- decimals 指定 0 到 10 位小数，配合 number、currency、percent。
- currency 采用 ISO 货币代码，例如 USD、EUR 或 JPY。
- 0.25 显示为 25% 时保留原数值，不要先乘 100。
- 日期格式应配合已解析为日期的单元格。

## 行列尺寸

- `await app.tool("set_column_width", {sheet, columns, width})` 指定列。
- columns 用 A 或 A:C，width 为 24 到 800 像素或 fit。
- `await app.tool("set_row_height", {sheet, rows, height})` 指定行。
- rows 用 1 或 1:3 这样的字符串，height 为 18 到 400 像素或 fit。
- sheet 为工作表名，可省略。自动行高需要当前显示目标表。
- 长文本先设置列宽与换行，再按内容调整行高。

## 设置表头和金额列

```js
const h = await app.tool("format_cells",{range:"A1:D1",bold:true,fill_color:"#17365D",font_color:"#FFFFFF",align:"center"});
if (!h.ok) throw Error(h.content);
const r = await app.tool("format_cells",{range:"D2:D10",number_format:"currency",currency:"USD",decimals:2});
if (!r.ok) throw Error(r.content);
return await app.tool("read_range",{range:"A1:D3",include_formats:true});
```

## 调整列宽与行高

```js
const cols = await app.tool("set_column_width",{columns:"A:D",width:140});
if (!cols.ok) throw Error(cols.content);
return await app.tool("set_row_height",{rows:"1:3",height:"fit"});
```

## 核对结果

1. 核对格式是否只覆盖目标区域。
2. 检查数值与显示精度，金额计算应使用实际值。
3. 截图检查窄列、长标题与边框。
4. 工作表受保护时先确认可编辑区域。

## 源码位置

- `src/lib/wandesk-app.js`
- `src/core/aitools.js`
- `src/core/format.js`
- `src/core/workbook.js`
