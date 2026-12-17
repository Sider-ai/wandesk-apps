# inventory · Business data

Inventory. stock.locationId refers to locations; stock and supply sources link to products through parentRecordId. activity.productId points to a product and orders.supplierId to a supplier. Stocktakes and stock movements are accounted for by the application.

Amounts are in the currency’s major unit, quantities use the product unit, and at is Unix milliseconds. Read calendar dates in the application’s local date; numeric createdAt and updatedAt are Unix milliseconds, and booleans are 1 or 0.

Use db_sql with database="inventory" to access this application’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite types follow names) |
|---|---|
| products | name TEXT, sku TEXT, barcode TEXT, category TEXT, unit TEXT, quantity REAL, locationId TEXT, supplierId TEXT, familyId TEXT, cost REAL, price REAL, lowStock REAL, reorderQty REAL, archived REAL, createdAt REAL, updatedAt REAL |
| stock | locationId TEXT, qty REAL |
| families | name TEXT, category TEXT |
| locations | name TEXT, note TEXT |
| suppliers | name TEXT, contact TEXT, email TEXT, phone TEXT, website TEXT, leadTimeDays REAL, minOrder REAL |
| activity | at REAL, kind TEXT, productId TEXT, locationId TEXT, name TEXT, unit TEXT, delta REAL, quantity REAL, note TEXT, reason TEXT, cost REAL, price REAL |
| archives | month TEXT, count REAL |
| orders | supplierId TEXT, supplierName TEXT, reference TEXT, status TEXT, orderedAt REAL, receivedAt REAL, closedAt REAL |
| order_lines | productId TEXT, name TEXT, sku TEXT, code TEXT, unit TEXT, qty REAL, received REAL, price REAL |
| sources | supplierId TEXT, code TEXT, price REAL, packSize REAL, leadTimeDays REAL, preferred REAL |
| components | productId TEXT, qty REAL |
| counts | startedAt REAL, updatedAt REAL, blind REAL |
| count_lines | productId TEXT, name TEXT, sku TEXT, unit TEXT, bin TEXT, expected REAL, counted REAL |
| stocktakes | startedAt REAL, committedAt REAL, counted REAL, value REAL |
| takeout | startedAt REAL, updatedAt REAL, reason TEXT, locationId TEXT, note TEXT |
| takeout_lines | productId TEXT, name TEXT, sku TEXT, barcode TEXT, unit TEXT, qty REAL, price REAL, reason TEXT, locationId TEXT |
| snapshots | name TEXT, at REAL |
| backups | name TEXT, at REAL |
| backup | name TEXT, at REAL |
| op | clock REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without independent identifiers by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match children precisely using the same scopeKey and parentKey = parent row.rowKey; parentRecordId identifies the parent record.

- products.stock → stock
- products.sources → sources
- products.components → components
- orders.lines → order_lines
- counts.rows → count_lines
- takeout.lines → takeout_lines

details stores other nested items; relationKey identifies the owning field, scalar holds a single value, and attributes holds extended scalar values. shape describes field types and order. partitions tracks partition versions and is excluded from business statistics.

~~~sql
SELECT p.sku,s.locationId,s.qty FROM stock s JOIN products p ON p.recordId=s.parentRecordId AND p.scopeKey=s.scopeKey
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer links from matching names or local IDs. Aggregate amounts separately by currency. Before writing, verify related records, partition versions, and business rules. Query each database separately for cross-app analysis.
