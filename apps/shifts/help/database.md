# shifts · Business data

Employee scheduling. assigneeId points to employees; swaps and attendance reference shifts through shiftId. availability.employeeId identifies the employee.

Amounts use the currency’s major unit, shift start and end are local times, and breakMinutes is in minutes. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="shifts" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| employees | name TEXT, role TEXT, targetHours REAL, maxHours REAL, hourlyRate REAL, email TEXT, phone TEXT, color TEXT, active REAL, createdAt TEXT |
| shifts | date TEXT, start TEXT, end TEXT, role TEXT, assigneeId TEXT, note TEXT, breakMinutes REAL, createdAt TEXT |
| swaps | shiftId TEXT, fromEmployeeId TEXT, toEmployeeId TEXT, reason TEXT, status TEXT, createdAt TEXT |
| attendance | shiftId TEXT, clockIn TEXT, clockOut TEXT, breakMinutes REAL, note TEXT |
| availability | employeeId TEXT |
| timesheets | scalar (single value) or attributes (extended properties) |
| availability_map | scalar (single value) or attributes (extended properties) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- timesheets.rows → attendance
- availability_map.rows → availability

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT assigneeId,count(*) FROM "shifts" GROUP BY assigneeId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
