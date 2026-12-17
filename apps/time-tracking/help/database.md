# time-tracking · Business data

Time entries reference projects through entries.projectId; projects and invoices reference clients through clientId. See timer for a running timer.

seconds is in seconds; rate is in major currency units per hour. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="time-tracking" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| clients | name TEXT, rate REAL, currency TEXT, archived REAL |
| projects | name TEXT, clientId TEXT, rate REAL, billable REAL, archived REAL |
| months | scalar (single value) or attributes (extended properties) |
| timer | startedAt REAL, projectId TEXT, task TEXT, notes TEXT, billable REAL |
| backups | date TEXT, size REAL |
| invoices | number TEXT, clientId TEXT, currency TEXT, total REAL, date TEXT, createdAt REAL |
| entries | date TEXT, projectId TEXT, task TEXT, notes TEXT, seconds REAL, startedAt REAL, endedAt REAL, billable REAL, rate REAL, invoicedAt REAL, lockedRate REAL, lockedCurrency TEXT, createdAt REAL, updatedAt REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.


details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT projectId,SUM(seconds)/3600.0 FROM "entries" WHERE billable=1 GROUP BY projectId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
