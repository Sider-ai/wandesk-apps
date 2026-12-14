# Inventory (`inventory`)

Read `help/database.md` with `app_help(app_id="inventory", topic="database")` for read-only Space queries before opening a window.


SKU inventory and multi-warehouse stock manager. Control via `desktop_app_run(app_id="inventory", code)`.

## Exposed `app` API
- `app.overview()`: Product count, warehouse locations, and product list.
- `app.listProducts()` / `await app.addProduct({ name, sku?, quantity?, minQuantity?, unitCost?, price?, category?, notes? })` / `await app.updateProduct(id, patch)` / `await app.deleteProduct(id)`
- `app.productBySku(sku)`: Look up product by SKU.
- `app.store`: Full inventory store instance.
