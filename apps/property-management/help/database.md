# property-management · Business data

Properties, units, and leases. propertyId points to properties, unitId points to units, and tenantIds links tenants. A transaction’s leaseId points to its lease; line items reference accounts through accountId.

Amounts are in cents, time strings retain their original time zone, and minutes measures duration in minutes. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="property-management" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| accounts | createdAt TEXT, updatedAt TEXT, number TEXT, name TEXT, type TEXT, active REAL, system REAL, bank REAL, role TEXT, description TEXT |
| team | createdAt TEXT, updatedAt TEXT, name TEXT, role TEXT, email TEXT, phone TEXT, color TEXT |
| owners | createdAt TEXT, updatedAt TEXT, kind TEXT, firstName TEXT, lastName TEXT, managementFee REAL, agreementStart TEXT, company TEXT |
| properties | createdAt TEXT, updatedAt TEXT, name TEXT, type TEXT, managerId TEXT, bankAccountId TEXT, reserve REAL, active REAL, yearBuilt REAL, description TEXT, singleUnit REAL |
| units | createdAt TEXT, updatedAt TEXT, propertyId TEXT, name TEXT, beds REAL, baths REAL, sqft REAL, marketRent REAL |
| tenants | createdAt TEXT, updatedAt TEXT, firstName TEXT, lastName TEXT, company TEXT |
| leases | createdAt TEXT, updatedAt TEXT, number REAL, propertyId TEXT, unitId TEXT, type TEXT, start TEXT, end TEXT, deposit REAL, signedOn TEXT, lateFeesThrough TEXT |
| vendors | createdAt TEXT, updatedAt TEXT, company TEXT, firstName TEXT, lastName TEXT, category TEXT, accountId TEXT, insuranceExpires TEXT, active REAL |
| work_orders | createdAt TEXT, updatedAt TEXT, number REAL, title TEXT, description TEXT, propertyId TEXT, unitId TEXT, vendorId TEXT, assigneeId TEXT, status TEXT, priority TEXT, dueDate TEXT, entry TEXT, requestedBy TEXT, completedOn TEXT, cost REAL |
| tasks | createdAt TEXT, updatedAt TEXT, number REAL, title TEXT, kind TEXT, status TEXT, priority TEXT, dueDate TEXT, assigneeId TEXT, category TEXT, propertyId TEXT, unitId TEXT, tenantId TEXT, description TEXT, ownerId TEXT, leaseId TEXT |
| applicants | createdAt TEXT, updatedAt TEXT, firstName TEXT, lastName TEXT, email TEXT, phone TEXT, unitId TEXT, propertyId TEXT, status TEXT, appliedOn TEXT, moveIn TEXT, income REAL, employer TEXT, source TEXT |
| events | createdAt TEXT, updatedAt TEXT, title TEXT, date TEXT, start TEXT, end TEXT, propertyId TEXT, notes TEXT |
| inspections | createdAt TEXT, updatedAt TEXT, propertyId TEXT, unitId TEXT, type TEXT, date TEXT, inspectorId TEXT, status TEXT |
| budgets | createdAt TEXT, updatedAt TEXT, propertyId TEXT, year REAL |
| messages | createdAt TEXT, updatedAt TEXT, kind TEXT, subject TEXT, body TEXT, propertyId TEXT, at TEXT, status TEXT |
| transactions | createdAt TEXT, updatedAt TEXT, kind TEXT, date TEXT, memo TEXT, ref TEXT, leaseId TEXT, propertyId TEXT, unitId TEXT, method TEXT, payer TEXT, bankAccountId TEXT, dueDate TEXT, auto REAL, vendorId TEXT, payee TEXT, ownerId TEXT |
| lines | accountId TEXT, amount REAL, debit REAL, credit REAL, memo TEXT |
| tenancies | scalar (single value) or attributes (extended properties) |
| allocations | transactionId TEXT, amount REAL |
| meta | scalar (single value) or attributes (extended properties) |
| seq | scalar (single value) or attributes (extended properties) |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- transactions.lines → lines
- leases.tenantIds → tenancies
- transactions.allocations → allocations

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT propertyId,count(*) FROM "leases" GROUP BY propertyId
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
