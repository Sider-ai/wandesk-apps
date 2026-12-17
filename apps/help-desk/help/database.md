# help-desk · Business data

The hd:<desk ID>: prefix in scopeKey limits results to one help desk. Within that desk, events.ticket points to tickets.recordId, requester to customers.recordId, and org to organizations.recordId. Exclude deleted, spam, and merged tickets from ticket statistics. Knowledge-base bodies and attachments are stored separately; changes contains synchronization records.

at, joinedAt, solvedAt, and closedAt are Unix milliseconds; autoCloseDays is in days and size in bytes. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="help-desk" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| desks | name TEXT, owner TEXT, timezone TEXT, createdAt REAL, autoCloseDays REAL |
| members | scalar (single value) or attributes (extended attributes) |
| agents | uuid TEXT, name TEXT, username TEXT, role TEXT, active REAL, joinedAt REAL |
| subscriptions | scalar (single value) or attributes (extended attributes) |
| subscriptionsByDesk | server TEXT, desk TEXT, name TEXT, role TEXT, at REAL |
| rules | name TEXT, type TEXT |
| counters | t REAL, u REAL, o REAL, a REAL |
| changes | k TEXT, r REAL, at REAL, by TEXT |
| tickets | subject TEXT, status TEXT, priority TEXT, type TEXT, requester REAL, org REAL, assignee TEXT, group TEXT, via TEXT, createdAt REAL, updatedAt REAL, solvedAt REAL, closedAt REAL, spam REAL, deleted REAL, mergedInto REAL, ver REAL |
| events | ticket REAL, kind TEXT, at REAL, public REAL, text TEXT |
| customers | name TEXT, email TEXT, uuid TEXT, org REAL, createdAt REAL, updatedAt REAL |
| organizations | name TEXT, createdAt REAL, updatedAt REAL |
| articles | title TEXT, status TEXT, author TEXT, createdAt REAL, updatedAt REAL, views REAL, up REAL, down REAL |
| files | name TEXT, path TEXT, mime TEXT, size REAL, createdAt REAL |
| lookup | scalar (single value) or attributes (extended attributes) |
| transient | scalar (single value) or attributes (extended attributes) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- members.rows → agents
- subscriptions.rows → subscriptionsByDesk

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT status, COUNT(*) FROM "tickets" WHERE deleted IS NULL AND spam=0 AND mergedInto IS NULL GROUP BY status
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
