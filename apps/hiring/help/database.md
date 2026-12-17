# hiring · Business data

Candidates link to jobs through jobId. Interviews, evaluations, and offers link to candidates through candidateId; scorecards.interviewId points to interviews.

Salaries and bonuses are in the major unit of the currency specified by currency. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="hiring" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| jobs | title TEXT, department TEXT, location TEXT, type TEXT, workMode TEXT, description TEXT, salaryMin REAL, salaryMax REAL, currency TEXT, status TEXT, createdAt TEXT |
| candidates | name TEXT, email TEXT, phone TEXT, jobId TEXT, stage TEXT, status TEXT, source TEXT, link TEXT, notes TEXT, createdAt TEXT, stageChangedAt TEXT |
| interviews | candidateId TEXT, jobId TEXT, date TEXT, start TEXT, end TEXT, type TEXT, location TEXT, meetingLink TEXT, notes TEXT, createdAt TEXT |
| scorecards | candidateId TEXT, interviewId TEXT, jobId TEXT, author TEXT, recommendation TEXT, notes TEXT, createdAt TEXT |
| offers | candidateId TEXT, jobId TEXT, salary REAL, currency TEXT, bonus REAL, equity TEXT, startDate TEXT, expires TEXT, notes TEXT, status TEXT, sentAt TEXT, signerName TEXT, createdAt TEXT, signedAt TEXT, resolvedAt TEXT |
| plans | scalar (single value) or attributes (extended attributes) |
| onboarding | candidateId TEXT, startDate TEXT |
| history | stage TEXT, at TEXT, from TEXT, to TEXT |
| attachments | name TEXT, path TEXT, size REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- candidates.history → history
- candidates.attachments → attachments
- plans.rows → onboarding

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT jobId,count(*) FROM "candidates" GROUP BY jobId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
