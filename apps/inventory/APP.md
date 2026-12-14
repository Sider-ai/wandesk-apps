# Inventory (`inventory`)

Read `help/database.md` with `app_help(app_id="inventory", topic="database")` before using `db_sql` with `database="inventory"`. Check relationships and revision fields before writing. No open window is required.


SKU inventory and multi-warehouse stock manager. Control via `desktop_app_run(app_id="inventory", code)`.

## Exposed `app` API
- `app.overview()`: Product count, warehouse locations, and product list.
- `app.listProducts()` / `await app.addProduct({ name, sku?, quantity?, minQuantity?, unitCost?, price?, category?, notes? })` / `await app.updateProduct(id, patch)` / `await app.deleteProduct(id)`
- `app.productBySku(sku)`: Look up product by SKU.
- `app.store`: Full inventory store instance.
