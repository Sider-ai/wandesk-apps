# Ledger (ledger)

Track income, expenses, and monthly balances. Each change writes to the transactions table.

Before using `db_sql` with `database="ledger"`, read `help/database.md` for relationships and revision checks.

## Unified Command Registry

Use the open window through `app_run`.

- L1 shortcuts — `await app.overview()` returns month, count, income, expense, and balance.
- L2 discovery — `app.commands()` returns `{ total, groups }` with IDs by group.
  Pass one group, comma-separated groups, `all`, or `*` for `{ commands: [{ id, group, summary, args }] }`.
  Other keywords match IDs, groups, summaries, and argument names.
- L2 execution — `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with suggestions.
- Groups — `ledger`, `transaction`, `view`.

## Constants & Direct-Build Reference (Zero-Probe)

- The ledger starts empty in the current local month. `view.month` accepts YYYY-MM through the current month.
- Use `transaction.add` with type `income` or `expense`, a positive amount in major currency units, and a YYYY-MM-DD date. Notes default to an empty string. Dates are stored at local noon.
- Pass the numeric `transaction.id` to `transaction.get`, `transaction.update` or `transaction.delete`. Updates take changed fields alongside the ID.
- To record and verify an expense in one run, list the same month. Balance equals income minus expenses.

```js
await app.exec('transaction.add', { type: 'expense', amount: 12.5, date: '2025-04-09', note: 'Lunch' });
return await app.exec('transaction.list', { month: '2025-04' });
```
