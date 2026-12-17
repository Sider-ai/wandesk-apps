# childcare · Business data

A student’s roomId points to the class in rooms. Daily activities, attendance, family messages, invoices, and payments link to students through studentId; family contacts link through studentIds.

Amounts are in cents, time strings use their original time zone, and minutes is a duration in minutes. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="childcare" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| rooms | name TEXT, ageRange TEXT, ratio REAL, capacity REAL, color TEXT, order REAL |
| staff | firstName TEXT, lastName TEXT, title TEXT, email TEXT, phone TEXT, hireDate TEXT, active REAL |
| students | firstName TEXT, lastName TEXT, preferredName TEXT, birthday TEXT, gender TEXT, status TEXT, roomId TEXT, startDate TEXT, allergies TEXT, medications TEXT, dietary TEXT, conditions TEXT, address TEXT, staffNotes TEXT |
| guardians | firstName TEXT, lastName TEXT, relation TEXT, email TEXT, phone TEXT, canPickup REAL, emergency REAL, primary REAL, billing REAL |
| plans | name TEXT, amountCents REAL, frequency TEXT, description TEXT |
| events | title TEXT, date TEXT, allDay REAL, kind TEXT, description TEXT, start TEXT, end TEXT |
| menus | weekStart TEXT, notes TEXT |
| invoices | number REAL, studentId TEXT, issueDate TEXT, dueDate TEXT, period TEXT, status TEXT, createdAt TEXT, updatedAt TEXT |
| payments | studentId TEXT, amountCents REAL, date TEXT, method TEXT, reference TEXT, kind TEXT, createdAt TEXT, updatedAt TEXT |
| announcements | title TEXT, body TEXT, author TEXT, at TEXT, pinned REAL |
| threads | lastAt TEXT, lastText TEXT, lastFrom TEXT, lastAuthor TEXT, staffReadAt TEXT |
| attendance | kind TEXT, staffId TEXT, roomId TEXT, createdAt TEXT, updatedAt TEXT, studentId TEXT |
| activities | type TEXT, studentId TEXT, roomId TEXT, day TEXT, at TEXT, by TEXT, byId TEXT, createdAt TEXT, updatedAt TEXT, note TEXT, staffOnly REAL, groupId TEXT |
| messages | studentId TEXT, at TEXT, from TEXT, author TEXT, text TEXT, createdAt TEXT, updatedAt TEXT |
| items | name TEXT, description TEXT, amountCents REAL, qty REAL, rateCents REAL |
| family | scalar (single value) or attributes (extended attributes) |
| checkins | kind TEXT, at TEXT, by TEXT, note TEXT |
| meta | scalar (single value) or attributes (extended attributes) |
| seq | scalar (single value) or attributes (extended attributes) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- invoices.items → items
- guardians.studentIds → family
- attendance.events → checkins

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT roomId,count(*) FROM "students" GROUP BY roomId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
