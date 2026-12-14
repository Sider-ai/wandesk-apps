# 单元格与公式

按 A1 地址读写二维数据，保留编号并按相对引用填充公式。

## 地址和范围

- `await app.tool(name, args = {})` 执行一次工具调用。
- `read_range` 接收 range、include_formulas 和 include_formats。
- range 可用 A1、B2:D12 或带工作表名的 Sales!A1:C5。
- 工作表名含空格时加单引号，例如 `'May Sales'!B2`。
- 省略表名时使用 `app.aiEnv.sheetId()` 所指工作表。
- include_formulas 默认 true，include_formats 默认 false。
- 单次读取最多 2500 个单元格，大表分块读取。

## 写值

- `write_cells` 要求 start_cell 和 values，前者指定左上角。
- values 为非空二维数组，每个内层数组是一行。
- 单次按行数乘最大行宽计算，最多 10000 格。
- 数值使用 number，布尔值使用 true 或 false，日期用 YYYY-MM-DD 字符串。
- null 保留单元格，空字符串清空内容，已有格式保留。
- 字符串按录入规则解析。编号带前导零时写成 `"'00123"`。
- 先读取目标区域，确认允许覆盖。

## 公式

- 以等号开始的字符串会作为公式录入。
- `fill_formula` 接收 range 和 formula，按左上角公式向其余位置填充。
- 相对引用会随行列变化，固定引用用 $A$1。
- 写入合并区域时只在左上角放值。
- 避免覆盖数组公式的部分结果，受保护区域可能拒绝修改。
- 工具返回的 content 是说明文字，检查其中的公式错误。

## 写入已确认可用的空白区域

```js
const values = [["编号","数量","单价"],["'00123",2,30],["'00124",3,18]];
const r = await app.tool("write_cells",{start_cell:"A1",values});
if (!r.ok) throw Error(r.content);
return await app.tool("read_range",{range:"A1:C3"});
```

## 计算两行金额

```js
const r = await app.tool("fill_formula",{range:"D2:D3",formula:"=B2*C2"});
if (!r.ok) throw Error(r.content);
return await app.tool("read_range",{range:"D2:D3",include_formulas:true});
```

## 核对结果

1. 确认 activeSheet 与预期一致。
2. 核对首尾公式的相对引用。
3. 检查编号有没有被转成数字。
4. 需要云端文件时等待 `app.saveToCloud()` 并核对 path。

## 源码位置

- `src/lib/wandesk-app.js`
- `src/core/aitools.js`
- `src/core/workbook.js`
- `src/lib/doc.js`
