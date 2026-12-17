# Accounting (`accounting`)

## Unified Command Registry

Use `app_run(app_id="accounting", code)` in an open window. L2 groups include project, account, contact, item, txn, ledger, report, view.
- `app.commands()` returns the count and IDs by group. Pass a group or comma-separated groups for argument schemas, a keyword to search, or `"*"` for all schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ page: "home" }` to navigate.

For direct database access without a window, read [help/database.md](help/database.md) before using `db_sql` with `database="accounting"`.

## L1 shortcuts

- `app.overview()`, `listAccounts(opts)`, `saveAccount(data)`, `accountBalance(id, opts)`.
- `listContacts(kind)`, `saveContact(data)`, `listItems()`, `saveItem(data)`.
- `listTxns()`, raw `putTxn(record)`, `removeTxn(id)`, `await app.flush()`, `app.store` and `app.sync`. Prefer `txn.put` and `txn.remove` for validation and closed-period checks.

## Constants & Direct-Build Reference (Zero-Probe)

- Company defaults are USD, January fiscal start and month-first display. Supply YYYY-MM-DD dates and integer cents. Ledger postings use positive debits and negative credits.
- Accounts default to active. Types are `bank`, `ar`, `otherCurrentAsset`, `fixedAsset`, `otherAsset`, `ap`, `creditCard`, `otherCurrentLiability`, `longTermLiability`, `equity`, `income`, `otherIncome`, `cogs`, `expense`, `otherExpense`.
- Use `displayName` with contact kind `customer` or `vendor`. Items default to `service` and also support `nonInventory`. Pass an existing ID to edit.
- `ledger.journal` defaults to today. Supply at least two lines with equal debit and credit totals. `ledger.postings` takes the transaction ID.
- Reports include `report.pnl`, `report.bs`, `report.gl` and `report.tb`. Basis defaults to `accrual` where supported, with `cash` available. Default dates cover January 1 through today or a snapshot today.
- Create a customer and flush queued writes in one run. Check the remaining pending count.

```js
const { contact } = await app.exec('contact.save', { kind: 'customer', displayName: 'Example Studio' });
const { pending } = await app.exec('project.flush');
return { customerId: contact.id, pending };
```
