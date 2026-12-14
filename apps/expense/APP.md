# Expense (`expense`)

Read `help/database.md` with `app_help(app_id="expense", topic="database")` before using `db_sql` with `database="expense"`. Check relationships and revision fields before writing. No open window is required.


Travel & business expense tracker supporting multi-currency line items, categories, expense reports, and approval workflows. Control via `desktop_app_run(app_id="expense", code)`.

## Exposed `app` API
- `await app.overview()`: Loads and returns base currency, categories, expenses, and reports.
- **Categories**: `app.listCategories()`, `await app.addCategory({ name, icon?, slot? })`
- **Expenses**: `await app.listExpenses()`, `await app.addExpense({ date: "YYYY-MM-DD", merchant, amount, currency?, categoryId?, notes?, billable?, reimbursable? })`, `await app.updateExpense(id, patch)`, `await app.deleteExpense(id)`
- **Reports**: `app.listReports()`, `await app.createReport({ title, notes? })`, `await app.setReport(expenseIds, reportId)`, `await app.transitionReport(id, "submitted"|"approved"|"reimbursed"|"draft")`

## Golden Pattern
```js
const e1 = await app.addExpense({ date: '2026-12-08', merchant: 'Delta Air Lines', amount: 680, categoryId: 'travel', notes: 'SFO-NYC roundtrip' });
const e2 = await app.addExpense({ date: '2026-12-08', merchant: 'Marriott Hotel', amount: 320, categoryId: 'lodging', notes: '1 night stay' });
const rep = await app.createReport({ title: 'Dec Client Visit Travel', notes: '2 travel expenses' });
await app.setReport([e1.id, e2.id], rep.id);
return await app.overview();
```
