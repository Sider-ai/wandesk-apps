# 多维表格（records）

云端结构化多维数据表（类似 Airtable），支持建库、建表、配置字段类型（文本/数字/单选/多选/日期/复选框）与批量写入记录。通过 `desktop_app_run(app_id="records", code)` 直接操控。

## `app` 上有什么
- `app.listBases()`：列出已有数据库。
- `await app.createBase({ name, color?, icon? })`：新建数据库并自动打开。
- `await app.openBase(id)`：打开指定数据库并返回其表与字段结构。
- `app.base`：当前打开的 `Base` 实例，常用方法：
  - `app.base.tables`：当前所有数据表（每个表有 `id`, `name`, `fields`, `ordered()`）。
  - `app.base.addTable(name, { fields })`：新建数据表。
  - `app.base.addField(tableId, { name, type, options? })`：新增字段（`type`: `'text' | 'number' | 'select' | 'multiselect' | 'date' | 'checkbox' | 'currency' | 'percent' | 'email' | 'url'`；单选/多选可传 `options: { choices: [{ id, name, color }] }`）。
  - `app.base.createRecords(tableId, cellsList)`：批量写入多条记录（`cellsList` 为 `[{ [fieldId]: value }, ...]`）。
  - `app.base.setCell(tableId, recId, fieldId, value)` / `app.base.deleteRecords(tableId, ids)`。

## 建库、配字段并批量导入示例
```js
const entry = await app.createBase({ name: 'Q1大客户商机库', color: 'blue' });
const base = app.base;
const table = base.tables[0];
const fRegion = base.addField(table.id, { name: '大区', type: 'select' });
const fAmount = base.addField(table.id, { name: '金额', type: 'number' });
const nameFieldId = table.fields[0].id;
const ids = base.createRecords(table.id, [
  { [nameFieldId]: '华东大客户 A', [fRegion.id]: '华东', [fAmount.id]: 120000 },
]);
return { baseId: entry.id, tableId: table.id, created: ids.length };
```
