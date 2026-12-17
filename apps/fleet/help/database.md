# fleet · Business data

Fleet operations. vehicleId points to vehicles, contactId to contacts, and vendorId to vendors. Query fuel, mileage, and maintenance by their actual dates.

Amounts are in cents, time strings use their original time zone, and minutes is a duration in minutes. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="fleet" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| vehicles | createdAt TEXT, updatedAt TEXT, name TEXT, vin TEXT, plate TEXT, registrationState TEXT, type TEXT, fuelType TEXT, year REAL, make TEXT, model TEXT, trim TEXT, color TEXT, status TEXT, groupId TEXT, ownership TEXT, operatorId TEXT, meterUnit TEXT, meter REAL, meterDate TEXT, inServiceDate TEXT, inServiceMeter REAL, estServiceLifeMonths REAL, estServiceLifeMeter REAL, estResaleValue REAL, notes TEXT, archived REAL |
| contacts | createdAt TEXT, updatedAt TEXT, firstName TEXT, lastName TEXT, email TEXT, phone TEXT, groupId TEXT, jobTitle TEXT, employeeNumber TEXT, startDate TEXT, archived REAL, hourlyRate REAL |
| vendors | createdAt TEXT, updatedAt TEXT, name TEXT, address TEXT, phone TEXT, email TEXT, website TEXT, contactName TEXT, archived REAL |
| assignments | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, contactId TEXT, start TEXT, notes TEXT, end TEXT |
| meters | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, date TEXT, value REAL, note TEXT, void REAL |
| fuel | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, kind TEXT, date TEXT, time TEXT, meter REAL, volume REAL, price REAL, total REAL, fuelType TEXT, vendorId TEXT, partial REAL, reset REAL, reference TEXT, notes TEXT, by TEXT |
| expenses | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, date TEXT, type TEXT, amount REAL, notes TEXT |
| issues | createdAt TEXT, updatedAt TEXT, number REAL, vehicleId TEXT, summary TEXT, description TEXT, priority TEXT, status TEXT, reportedDate TEXT, reportedBy TEXT, assigneeId TEXT, dueDate TEXT, resolvedAt TEXT |
| inspection_forms | createdAt TEXT, updatedAt TEXT, name TEXT, description TEXT, color TEXT, archived REAL |
| inspections | createdAt TEXT, updatedAt TEXT, formId TEXT, formName TEXT, vehicleId TEXT, date TEXT, startedAt TEXT, submittedAt TEXT, by TEXT, meter REAL, failed REAL |
| service_tasks | createdAt TEXT, updatedAt TEXT, name TEXT, category TEXT, description TEXT, archived REAL |
| service_programs | createdAt TEXT, updatedAt TEXT, name TEXT, description TEXT, archived REAL |
| reminders | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, taskId TEXT, programId TEXT, scheduleId TEXT, meterInterval REAL, lastDate TEXT, lastMeter REAL, startDate TEXT, startMeter REAL |
| renewals | createdAt TEXT, updatedAt TEXT, kind TEXT, vehicleId TEXT, type TEXT, dueDate TEXT, notes TEXT, contactId TEXT |
| service_entries | createdAt TEXT, updatedAt TEXT, vehicleId TEXT, date TEXT, startDate TEXT, meter REAL, vendorId TEXT, repairClass TEXT, reference TEXT, taxPercent REAL, notes TEXT |
| work_orders | createdAt TEXT, updatedAt TEXT, number REAL, vehicleId TEXT, status TEXT, repairClass TEXT, issueDate TEXT, startDate TEXT, dueDate TEXT, assigneeId TEXT, meter REAL, taxPercent REAL, notes TEXT, vendorId TEXT |
| parts | createdAt TEXT, updatedAt TEXT, number TEXT, description TEXT, category TEXT, manufacturer TEXT, mpn TEXT, unit TEXT, unitCost REAL, archived REAL |
| purchase_orders | createdAt TEXT, updatedAt TEXT, number REAL, vendorId TEXT, status TEXT, date TEXT, expectedDate TEXT, location TEXT, taxPercent REAL, shipping REAL, notes TEXT |
| comments | text TEXT, body TEXT, at REAL |
| items | partId TEXT, taskId TEXT, name TEXT, qty REAL, unitCost REAL |
| results | itemId TEXT, label TEXT, type TEXT, value TEXT, pass REAL, note TEXT |
| meta | scalar (single value) or attributes (extended attributes) |
| seq | scalar (single value) or attributes (extended attributes) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- work_orders.lineItems → items
- service_entries.lineItems → items
- purchase_orders.items → items
- inspections.results → results

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT vehicleId,count(*) FROM "fuel" GROUP BY vehicleId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
