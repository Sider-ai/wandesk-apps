# 报销管理（expense）

差旅与费用报销应用，支持多币种费用明细录入、分类管理、报销单打包与状态流转。通过 `desktop_app_run(app_id="expense", code)` 直接操控。

## `app` 上有什么
- `await app.overview()`：加载并返回币种设置、分类列表、费用明细与报销单汇总。
- **分类**：`app.listCategories()`、`await app.addCategory({ name, icon?, slot? })`
- **费用明细**：`await app.listExpenses()`、`await app.addExpense({ date: "YYYY-MM-DD", merchant, amount, currency?, categoryId?, notes?, billable?, reimbursable? })`、`await app.updateExpense(id, patch)`、`await app.deleteExpense(id)`
- **报销单**：`app.listReports()`、`await app.createReport({ title, notes? })`、`await app.setReport(expenseIds, reportId)`、`await app.transitionReport(id, "submitted"|"approved"|"reimbursed"|"draft")`

## 常用写法
```js
const e1 = await app.addExpense({ date: '2026-12-08', merchant: '国航机票', amount: 1680, categoryId: 'travel', notes: '北京-上海往返' });
const e2 = await app.addExpense({ date: '2026-12-08', merchant: '全季酒店', amount: 520, categoryId: 'lodging', notes: '出差住宿 1 晚' });
const rep = await app.createReport({ title: '12月上海客户拜访差旅报销', notes: '共 2 笔差旅费用' });
await app.setReport([e1.id, e2.id], rep.id);
return await app.overview();
```
