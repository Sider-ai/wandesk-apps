# field-service · Business data

Clients and dispatch. clientId points to clients, jobId to jobs, and payments.invoiceId to invoices. Quote and invoice line items are stored in separate tables.

Amounts are in cents, time strings use their original time zone, and minutes is a duration in minutes. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="field-service" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| team | name TEXT, email TEXT, phone TEXT, role TEXT, color TEXT, laborRate REAL, active REAL |
| products | active REAL, name TEXT, kind TEXT, description TEXT, unitPrice REAL, unitCost REAL, taxable REAL |
| clients | firstName TEXT, lastName TEXT, company TEXT, useCompanyName REAL, billingSame REAL, leadSource TEXT, notes TEXT, createdAt TEXT, updatedAt TEXT |
| jobs | number REAL, clientId TEXT, propertyId TEXT, title TEXT, instructions TEXT, billing TEXT, createdAt TEXT, quoteId TEXT |
| quotes | number REAL, clientId TEXT, propertyId TEXT, title TEXT, taxRate REAL, status TEXT, sentAt TEXT, approvedAt TEXT, createdAt TEXT, jobId TEXT, message TEXT |
| invoices | number REAL, clientId TEXT, propertyId TEXT, subject TEXT, taxRate REAL, issueDate TEXT, terms TEXT, dueDate TEXT, sentAt TEXT, createdAt TEXT |
| payments | invoiceId TEXT, clientId TEXT, amount REAL, method TEXT, date TEXT, reference TEXT, createdAt TEXT |
| requests | number REAL, clientId TEXT, propertyId TEXT, title TEXT, details TEXT, source TEXT, createdAt TEXT |
| expenses | date TEXT, title TEXT, category TEXT, amount REAL, paidBy TEXT, notes TEXT, createdAt TEXT, jobId TEXT |
| time_entries | memberId TEXT, date TEXT, start TEXT, end TEXT, notes TEXT, createdAt TEXT |
| events | kind TEXT, title TEXT, date TEXT, start TEXT, end TEXT, notes TEXT |
| items | productId TEXT, name TEXT, description TEXT, qty REAL, unitPrice REAL, unitCost REAL, taxable REAL |
| visits | date TEXT, start TEXT, end TEXT, status TEXT |
| properties | name TEXT, street TEXT, city TEXT, state TEXT, postalCode TEXT |
| meta | scalar (single value) or attributes (extended attributes) |
| seq | scalar (single value) or attributes (extended attributes) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- jobs.visits → visits
- clients.properties → properties
- jobs.items → items
- invoices.items → items
- quotes.items → items

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT clientId,count(*) FROM "jobs" GROUP BY clientId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
