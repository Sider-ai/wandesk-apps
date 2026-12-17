# crm · Business data

Companies, contacts, deals, activities, and follow-ups. companyId, contactId, and dealId point to the recordId of companies, contacts, and deals respectively. deals.contactId identifies the primary contact; deal_contacts lists all participants and roles. trash is the recycle bin and backup is a pre-import snapshot; exclude both from current performance.

value is in the major unit of the account currency. billing distinguishes one-time, monthly, and annual billing; term is in months. Do not treat value directly as cash received. confidence ranges from 0 to 1. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="crm" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| companies | name TEXT, industry TEXT, website TEXT, size TEXT, notes TEXT, createdAt REAL |
| contacts | name TEXT, title TEXT, email TEXT, phone TEXT, companyId TEXT, source TEXT, status TEXT, notes TEXT, createdAt REAL |
| deals | name TEXT, value REAL, stage TEXT, contactId TEXT, companyId TEXT, expectedClose TEXT, notes TEXT, createdAt REAL, updatedAt REAL, closedAt REAL, closeReason TEXT, closeReasonNote TEXT, confidence REAL, billing TEXT, term REAL |
| activities | type TEXT, date TEXT, summary TEXT, notes TEXT, contactId TEXT, companyId TEXT, dealId TEXT, createdAt REAL |
| tasks | title TEXT, due TEXT, dueTime TEXT, done REAL, doneAt REAL, contactId TEXT, dealId TEXT, createdAt REAL, templateId TEXT, spawnedId TEXT |
| templates | name TEXT, subject TEXT, body TEXT, createdAt REAL |
| attachments | name TEXT, path TEXT, size REAL, type TEXT, contactId TEXT, companyId TEXT, dealId TEXT, uploadedAt REAL |
| trash | kind TEXT, at REAL, name TEXT |
| backup | at REAL, reason TEXT |
| deal_contacts | contactId TEXT, role TEXT |
| stage_history | stage TEXT, at REAL |
| repeats | every REAL, unit TEXT |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- deals.contacts → deal_contacts
- deals.stageHistory → stage_history
- tasks.repeat → repeats

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT c.name, SUM(d.value) FROM deals d JOIN companies c ON c.recordId=d.companyId WHERE d.stage='won' GROUP BY c.recordId,c.name
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
