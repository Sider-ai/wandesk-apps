# email · Business data

Email, attachment, and draft bodies are not stored in tables. flags.messageId matches the message identifier before the double hyphen in snoozes.name. scopeKey uses :read: or :star: to distinguish read and starred flags; a positive changed value means enabled and a negative value means disabled. snoozes stores reminders, origins points to the original folder, and awakened contains awakened messages.

The absolute value of changed is Unix seconds; until and at are Unix milliseconds, and day is the mail directory date. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="email" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| flagSets | scalar (single value) or attributes (extended attributes) |
| flags | messageId TEXT, changed REAL |
| snoozes | until REAL, path TEXT, name TEXT, day TEXT, previews REAL |
| origins | box TEXT, path TEXT, day TEXT |
| awakened | at REAL, path TEXT |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- flagSets.entries → flags
- snoozes.from → origins

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT name, until FROM snoozes ORDER BY until
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
