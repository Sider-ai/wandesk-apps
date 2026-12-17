# cap-table · Business data

registry.activeId points to companies.recordId. Restrict scopeKey to captable:<company ID>: for a single company; securities.stakeholderId and classId point to the recordId of that company’s stakeholder and share class. Transfers, splits, exercises, expirations, cancellations, and liquidations must be calculated by the application, not simply added together. events contains audit events; check the completed status of decisions using the same transaction ID.

The parameter is captable:<company ID>:securities:v1. quantity is the number of security units; unit prices and investments are in the major unit of company.currency. recordedAt is an ISO timestamp; date and effectiveDate are business dates. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="cap-table" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| registry | activeId TEXT |
| companies | label TEXT, createdAt REAL |
| company | name TEXT, entityType TEXT, jurisdiction TEXT, currency TEXT, incorporated TEXT, poolAuthorized REAL |
| plans | name TEXT, reserve REAL, createdAt REAL |
| valuations | date TEXT, pricePerShare REAL, value REAL |
| splits | date TEXT, numerator REAL, denominator REAL |
| classes | name TEXT, kind TEXT, authorized REAL, pricePerShare REAL, conversionPrice REAL |
| stakeholders | name TEXT, email TEXT, type TEXT, departed TEXT, createdAt REAL |
| securities | stakeholderId TEXT, classId TEXT, planId TEXT, kind TEXT, label TEXT, date TEXT, quantity REAL, pricePerShare REAL, cashInvested REAL, strikePrice REAL, principal REAL, cap REAL, discount REAL, createdAt REAL, cancelledDate TEXT, convertedAt TEXT |
| scenarios | name TEXT, createdAt REAL, updatedAt REAL |
| exits | name TEXT, createdAt REAL, updatedAt REAL |
| hiring | name TEXT, createdAt REAL, updatedAt REAL |
| activity | action TEXT, at REAL |
| restorePoints | label TEXT, at REAL |
| audit | latest TEXT, count REAL |
| events | companyId TEXT, recordedAt TEXT, effectiveDate TEXT, operation TEXT, source TEXT, explanation TEXT |
| nodes | companyId TEXT, previous TEXT, recordedAt TEXT, operation TEXT |
| decisions | status TEXT, at TEXT |
| intents | scalar (single value) or attributes (extended attributes) |
| changes | field TEXT, effectiveDate TEXT |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- registry.companies → companies
- company.plans → plans
- company.valuations → valuations
- company.splits → splits
- events.changes → changes

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT kind,COUNT(*) FROM "securities" WHERE scopeKey=? GROUP BY kind
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
