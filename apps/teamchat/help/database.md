# teamchat · Business data

The user’s workspaces and channels. The scopeKey for channel messages is messages: followed by the channel recordId. parent points to the original message being replied to.

time is Unix milliseconds. There are no monetary amounts. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="teamchat" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| workspaces | name TEXT |
| channels | name TEXT |
| messages | text TEXT, parent TEXT, time REAL, pinned REAL |
| attachments | path TEXT, name TEXT, size REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- workspaces.channels → channels
- messages.attachments → attachments

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT scopeKey,count(*) FROM messages GROUP BY scopeKey
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
