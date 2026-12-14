# 工作表与结构化表格

按名称切换工作表，将连续数据区转换成带筛选的表格。

## 定位工作表

- `app.overview()` 返回 activeSheet 和 sheets。
- sheets 每项含 id 和 name，工具的 sheet 参数用 name。
- `app.wb.sheet(id)` 通过内部 ID 读取工作表。
- `app.env.sheetId()` 是界面当前表，`app.aiEnv.sheetId()` 用于工具上下文。
- `await app.tool("get_workbook_info")` 查看工作簿结构。
- `await app.tool("get_sheet_details", {sheet})` 查看表格以外的规则和对象。

## 工作表管理

- `await app.tool("manage_sheet", {action, sheet, new_name})` 按操作提供参数。
- add 的 sheet 是新表名，省略可自动命名。
- rename 用 sheet 指定原名，new_name 指定新名。
- duplicate 复制，delete 删除。删除前核对引用与授权。
- activate 切换当前表，隐藏表要先在界面取消隐藏。
- 结构保护会阻止新增、重命名、复制与删除。
- `freeze_panes` 使用 sheet、rows、columns，后两者是冻结行列数，0 取消。

## 建立表格

- `await app.tool("create_table", {range, name, totals_row})` 作用于已有数据。
- range 必填，第一行作为表头，使用唯一、非空的文字标题。
- name 可选，使用字母、数字和下划线，避免重名与单元格地址。
- totals_row 为布尔值，默认 false。启用前检查表格下方空间。
- 创建后提供筛选与隔行底色，公式可按表名引用。
- 图表工作表没有可编辑的单元格。

## 添加并切换工作表

```js
const sheet = "销售";
const add = await app.tool("manage_sheet",{action:"add",sheet});
if (!add.ok) throw Error(add.content);
const active = await app.tool("manage_sheet",{action:"activate",sheet});
if (!active.ok) throw Error(active.content);
return app.overview();
```

## 将已有数据转换为表格

```js
const range = "销售!A1:D12";
const r = await app.tool("create_table",{range,name:"SalesData",totals_row:false});
if (!r.ok) throw Error(r.content);
return await app.tool("get_workbook_info");
```

## 核对结果

1. 新建后核对实际表名，必要时显式激活。
2. 检查首行数据没有被当成表头。
3. 确认新表范围与现有表格没有重叠。
4. 批量任务尽量带表名，避免用户切换工作表时写错位置。

## 源码位置

- `src/lib/wandesk-app.js`
- `src/core/aitools.js`
- `src/core/workbook.js`
