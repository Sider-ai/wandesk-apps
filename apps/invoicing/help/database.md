# invoicing · Business data

kind distinguishes invoices from quotes. clientId points to clients; quoteId and invoiceId link quotes and invoices. payments records actual receipts; distinguish refunds before summing individual lines.

Amounts are in the currency’s major unit. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="invoicing" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| clients | name TEXT, company TEXT, email TEXT, phone TEXT, address TEXT |
| items | name TEXT, description TEXT, qty REAL, rate REAL, price REAL |
| recurring | clientId TEXT, freq TEXT, anchorDay REAL, nextDue TEXT, paused REAL |
| years | scalar (single value) or attributes (extended attributes) |
| documents | kind TEXT, number TEXT, clientId TEXT, issueDate TEXT, dueDate TEXT, status TEXT, currency TEXT, quoteId TEXT, invoiceId TEXT, total REAL, subtotal REAL, discount REAL, tax REAL, createdAt REAL, updatedAt REAL |
| lines | name TEXT, description TEXT, qty REAL, quantity REAL, rate REAL, price REAL, amount REAL, taxRate REAL |
| payments | date TEXT, amount REAL, method TEXT, reference TEXT |
| attachments | name TEXT, path TEXT, type TEXT, size REAL, addedAt REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- documents.items → lines
- documents.payments → payments
- documents.attachments → attachments

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT d.number,d.currency,SUM(p.amount) FROM documents d JOIN payments p ON d.rowKey=p.parentKey AND d.scopeKey=p.scopeKey GROUP BY d.recordId,d.currency
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
