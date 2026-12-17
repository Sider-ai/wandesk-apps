# records · Business data

bases.recordId identifies a database and corresponds to schemas.recordId. The scopeKey of records is bases/<base ID>/t/<table ID>/<partition number>.json. The fieldId of cells corresponds to fields.recordId; value holds a scalar, while arrays or objects are stored in links child rows. Confirm link targets using the field type and its options.

ct and mt are creation and modification times in Unix milliseconds. Interpret amounts and dates according to the type and options of the user-defined field. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="records" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| catalog | v REAL |
| bases | name TEXT, color TEXT, icon TEXT, starred REAL, deletedAt TEXT, createdAt REAL, updatedAt REAL |
| schemas | name TEXT, color TEXT, icon TEXT, v REAL |
| tables | name TEXT, primaryFieldId TEXT, nextNumber REAL |
| fields | name TEXT, type TEXT, description TEXT |
| views | name TEXT, type TEXT |
| chunks | v REAL |
| records | o REAL, ct REAL, mt REAL, cb TEXT, mb TEXT |
| cells | fieldId TEXT, value TEXT |
| links | scalar (single value) or attributes (extended properties) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- catalog.bases → bases
- schemas.tables → tables
- tables.fields → fields
- tables.views → views
- chunks.records → records
- records.c → cells
- cells.value → links

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT fieldId,COUNT(*) FROM cells GROUP BY fieldId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
