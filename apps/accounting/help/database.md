# accounting · Business data

Double-entry bookkeeping. transactions.contactId refers to contacts, lines.accountId to accounts, and lines.itemId to items. The type distinguishes invoices, receipts, and journal entries; estimates are not posted. General ledger debits and credits are calculated by business rules.

Amounts are in cents; debits are positive and credits negative. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="accounting" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| accounts | name TEXT, number TEXT, type TEXT, subtype TEXT, parentId TEXT, role TEXT, active REAL |
| contacts | name TEXT, email TEXT, phone TEXT, type TEXT |
| items | name TEXT, sku TEXT, description TEXT, rate REAL, incomeAccountId TEXT, expenseAccountId TEXT |
| transactions | type TEXT, date TEXT, number TEXT, dueDate TEXT, contactId TEXT, accountId TEXT, memo TEXT, amount REAL, total REAL, currency TEXT, void REAL |
| bank_lines | date TEXT, accountId TEXT, description TEXT, amount REAL, txnId TEXT |
| rules | name TEXT, accountId TEXT |
| recurring | name TEXT, nextDate TEXT, frequency TEXT |
| tax_rates | name TEXT, rate REAL |
| reconciliations | date TEXT, accountId TEXT, balance REAL |
| lines | itemId TEXT, accountId TEXT, description TEXT, memo TEXT, qty REAL, rate REAL, amount REAL, debit REAL, credit REAL, contactId TEXT, taxRateId TEXT |
| logs | client TEXT, at REAL |
| sequence | scalar (single value) or attributes (extended attributes) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- transactions.lines → lines

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT type, count(*) FROM transactions GROUP BY type
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
