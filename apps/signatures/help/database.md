# signatures · Business data

Documents for signing and templates. fields.signerId corresponds to signers in the same document; audit stores the signing trail. Original and signed PDFs and signature images are stored in cloud storage.

There are no monetary amounts. sentAt and completedAt are Unix milliseconds. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="signatures" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| documents | title TEXT, fileName TEXT, pageCount REAL, note TEXT, status TEXT, signOrder REAL, pdfAbsPath TEXT, createdAt REAL, updatedAt REAL, sentAt REAL, completedAt REAL |
| templates | title TEXT, fileName TEXT, pageCount REAL, createdAt REAL |
| signers | name TEXT, email TEXT, status TEXT, signedAt REAL |
| fields | signerId TEXT, type TEXT, page REAL, x REAL, y REAL, width REAL, height REAL, required REAL |
| audit | kind TEXT, type TEXT, signerId TEXT, at REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- documents.signers → signers
- documents.fields → fields
- documents.audit → audit

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT status,count(*) FROM documents GROUP BY status
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
