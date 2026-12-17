# legal · Business data

For matters, clientId points to contacts. Activities, bills, and payments reference matters through matterId; billId points to bills.

Amounts are in cents, time strings retain their original time zone, and minutes measures duration in minutes. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="legal" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| users | name TEXT, role TEXT, rateCents REAL, color TEXT, targetHours REAL, email TEXT, active REAL, createdAt TEXT |
| contacts | type TEXT, firstName TEXT, lastName TEXT, createdAt TEXT, companyName TEXT, website TEXT, jobTitle TEXT, companyId TEXT |
| matters | number REAL, clientId TEXT, description TEXT, practiceAreaId TEXT, stageId TEXT, status TEXT, openDate TEXT, closedDate TEXT, pendingDate TEXT, responsibleId TEXT, originatingId TEXT, staffId TEXT, clientRef TEXT, location TEXT, solDate TEXT, solSatisfied REAL, trustMinimumCents REAL, createdAt TEXT, displayNumber TEXT |
| activities | kind TEXT, date TEXT, userId TEXT, matterId TEXT, categoryId TEXT, description TEXT, minutes REAL, rateCents REAL, billable REAL, createdAt TEXT, amountCents REAL, billId TEXT, qty REAL, priceCents REAL |
| bills | number REAL, matterId TEXT, clientId TEXT, issueDate TEXT, dueDate TEXT, status TEXT, taxRate REAL, taxName TEXT, taxExpenses REAL, message TEXT, periodFrom TEXT, periodTo TEXT, sentAt TEXT, createdAt TEXT |
| payments | date TEXT, billId TEXT, matterId TEXT, contactId TEXT, amountCents REAL, method TEXT, reference TEXT, accountId TEXT, createdAt TEXT |
| transactions | accountId TEXT, type TEXT, date TEXT, amountCents REAL, matterId TEXT, contactId TEXT, description TEXT, paymentId TEXT, billId TEXT, createdAt TEXT, method TEXT, reference TEXT, payee TEXT |
| accounts | name TEXT, type TEXT, institution TEXT, last4 TEXT, openingBalanceCents REAL, isDefault REAL, createdAt TEXT |
| tasks | name TEXT, description TEXT, matterId TEXT, assigneeId TEXT, dueDate TEXT, priority TEXT, done REAL, createdAt TEXT, completedAt TEXT |
| events | title TEXT, kind TEXT, date TEXT, allDay REAL, start TEXT, end TEXT, matterId TEXT, location TEXT, description TEXT, reminder REAL, createdAt TEXT |
| notes | matterId TEXT, subject TEXT, body TEXT, date TEXT, authorId TEXT, createdAt TEXT |
| communications | kind TEXT, subject TEXT, date TEXT, time TEXT, matterId TEXT, toUserId TEXT, fromUserId TEXT, minutes REAL, body TEXT, createdAt TEXT, contactId TEXT, direction TEXT |
| documents | matterId TEXT, name TEXT, category TEXT, folder TEXT, description TEXT, authorId TEXT, createdAt TEXT |
| task_lists | name TEXT, practiceAreaId TEXT, createdAt TEXT |
| templates | name TEXT, category TEXT, body TEXT, createdAt TEXT |
| lines | activityId TEXT, description TEXT, qty REAL, rateCents REAL, amountCents REAL |
| files | name TEXT, path TEXT, size REAL |
| meta | scalar (single value) or attributes (extended properties) |
| seq | scalar (single value) or attributes (extended properties) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- bills.lines → lines
- documents.file → files

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT matterId,count(*) FROM "activities" GROUP BY matterId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
