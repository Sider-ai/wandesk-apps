# pos · Business data

Point of sale. sales contains receipts; type distinguishes sales from refunds. Exclude voided records. lines.productId references products, sales.customerId references customers, and payments contains payment splits. settlements records save receipts for inventory operations only and is excluded from revenue.

Amounts use the receipt currency’s major unit; at is Unix milliseconds. Read calendar dates in the app’s local time zone. Numeric createdAt and updatedAt values are Unix milliseconds; booleans are 1 or 0.

Use db_sql with database="pos" to access this app’s separate database without opening a window. Tables may not exist before first use. Check sqlite_master and PRAGMA table_info first. Quote all table names with double quotes.

| Table | Business columns (SQLite type follows each name) |
|---|---|
| settlements | at REAL |
| products | name TEXT, sku TEXT, price REAL, cost REAL, stock REAL, categoryId TEXT, taxId TEXT, slot TEXT, barcode TEXT |
| categories | name TEXT |
| taxes | name TEXT, rate REAL |
| discounts | name TEXT, type TEXT, value REAL |
| customers | name TEXT, email TEXT, phone TEXT |
| credit | customerId TEXT, receiptId TEXT, amount REAL, at REAL |
| months | scalar (single value) or attributes (extended properties) |
| holds | name TEXT, at REAL |
| draft | at REAL |
| drawers | scalar (single value) or attributes (extended properties) |
| stock_months | scalar (single value) or attributes (extended properties) |
| stocktake | startedAt REAL |
| stocktake_months | scalar (single value) or attributes (extended properties) |
| snapshots | name TEXT, path TEXT, at REAL |
| sales | number TEXT, date TEXT, at REAL, currency TEXT, type TEXT, customerId TEXT, subtotal REAL, total REAL, tax REAL, discountAmount REAL, voided REAL, voidedAt REAL, originalId TEXT, note TEXT |
| lines | productId TEXT, name TEXT, unitPrice REAL, qty REAL, unitCost REAL, subtotal REAL, taxRate REAL, discountAmount REAL, tax REAL, total REAL |
| payments | method TEXT, amount REAL |
| drawer | date TEXT, openedAt REAL, closedAt REAL, opening REAL, closing REAL |
| stock | date TEXT, productId TEXT, at REAL, delta REAL, quantity REAL, reason TEXT |
| counts | date TEXT, at REAL, counted REAL |

recordId is the business identifier; records with their own id retain its original value. Locate child items without their own identifier by parent record and positionIndex order. id and revision are used only for database rows and concurrency control. scopeKey distinguishes collections or partitions. Match child items exactly using the same scopeKey and parentKey = the parent row’s rowKey; parentRecordId is the parent record identifier.

- sales.lines → lines
- sales.payments → payments

details stores other nested items; relationKey identifies the owning field, scalar is a single value, and attributes holds extended scalar values. shape describes field types and order. partitions records partition versions and is excluded from business statistics.

~~~sql
SELECT type,currency,SUM(total) FROM sales WHERE voidedAt IS NULL GROUP BY type,currency
~~~

Cross-app analysis requires an explicit external identifier or a unique mapping verified by the user; do not infer a match from identical names or local IDs. Aggregate amounts separately by currency. Before writing, check related records, partition versions, and business rules. Cross-app queries must read each database separately.
