# contracts · Business data

A contract’s contactId links to a contact; obligations, renewal history, and attachments link through their parent record. A non-null deletedAt indicates an item in the trash.

value is in the major unit of the contract currency and must be interpreted according to the billing cycle. termMonths is in months and noticeDays in days. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="contracts" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| contracts | title TEXT, contactId TEXT, type TEXT, status TEXT, value REAL, currency TEXT, billing TEXT, startDate TEXT, endDate TEXT, autoRenew REAL, termMonths REAL, noticeDays REAL, notes TEXT, createdAt REAL, updatedAt REAL, deletedAt REAL |
| contacts | name TEXT, email TEXT, company TEXT, phone TEXT, notes TEXT, deletedAt REAL |
| obligations | text TEXT, due TEXT, done REAL, owner TEXT |
| documents | name TEXT, path TEXT, type TEXT, size REAL, deletedAt REAL |
| terms | start TEXT, end TEXT, ending TEXT |
| decisions | kind TEXT, date TEXT |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- contracts.obligations → obligations
- contracts.documents → documents
- contracts.termHistory → terms
- contracts.decision → decisions

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT currency,billing,SUM(value) FROM contracts WHERE deletedAt IS NULL GROUP BY currency,billing
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
