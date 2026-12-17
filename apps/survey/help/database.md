# survey · Business data

entries.entryKey corresponds to surveys.recordId, and folder corresponds to folders.entryKey. Surveys contain pages and questions; choices.relationKey distinguishes options, rows, and columns. responses covers only responses received in the current space; match answers to questions using answers.questionId.

at, publishedAt, startedAt, and submittedAt are Unix milliseconds. responses is the count displayed in the list. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="survey" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| catalog | scalar (single value) or attributes (extended properties) |
| entries | entryKey TEXT, title TEXT, status TEXT, folder TEXT, questions REAL, pages REAL, responses REAL, collectors REAL, createdAt REAL, updatedAt REAL, publishedAt REAL |
| folderList | scalar (single value) or attributes (extended properties) |
| folders | entryKey TEXT, name TEXT, at REAL |
| channels | scalar (single value) or attributes (extended properties) |
| collectors | entryKey TEXT, name TEXT, status TEXT, type TEXT, createdAt REAL |
| surveys | title TEXT, description TEXT, createdAt REAL, updatedAt REAL |
| pages | title TEXT, description TEXT, randomize REAL |
| questions | type TEXT, title TEXT, description TEXT, required REAL, scale REAL, min REAL, max REAL, step REAL |
| choices | label TEXT, weight REAL |
| responses | collectorId TEXT, startedAt REAL, submittedAt REAL, status TEXT |
| answers | questionId TEXT, value TEXT |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- catalog.rows → entries
- folderList.rows → folders
- channels.rows → collectors
- surveys.pages → pages
- pages.questions → questions
- questions.choices → choices
- questions.rows → choices
- questions.columns → choices
- responses.answers → answers

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT title, status, responses FROM entries ORDER BY updatedAt DESC
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
