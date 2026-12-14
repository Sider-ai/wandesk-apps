# Accounting (`accounting`)

Read `help/database.md` with `app_help(app_id="accounting", topic="database")` before using `db_sql` with `database="accounting"`. Check relationships and revision fields before writing. No open window is required.


Double-entry bookkeeping app supporting chart of accounts, customers/vendors, items/services, transactions, and financial reports. Control via `desktop_app_run(app_id="accounting", code)`.

## Exposed `app` API
- `app.overview()`: Company profile, currency, chart of accounts with balances, contact counts, and transaction count.
- **Accounts**: `app.listAccounts()`, `app.saveAccount(a)`, `app.accountBalance(id)`
- **Contacts**: `app.listContacts("customer"|"vendor")`, `app.saveContact({ kind: "customer"|"vendor", name, email?, phone? })`
- **Items**: `app.listItems()`, `app.saveItem({ name, rate, description?, incomeAccountId? })`
- **Transactions**: `app.listTxns()`, `app.putTxn(record)`, `app.removeTxn(id)`, `await app.flush()`

## Golden Pattern
```js
const ov = app.overview();
const c = app.saveContact({ kind: 'customer', name: 'Horizon Data Inc.', email: 'ap@horizon.example' });
await app.flush();
return { company: ov.company, customer: c, accountCount: ov.accounts.length };
```
