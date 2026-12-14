# Point of Sale (`pos`)

Read `help/database.md` with `app_help(app_id="pos", topic="database")` before using `db_sql` with `database="pos"`. Check relationships and revision fields before writing. No open window is required.


Retail register and product catalog manager with categories, tax rates, cart checkout, and daily reconciliation. Control via `desktop_app_run(app_id="pos", code)`.

## Exposed `app` API
- `app.overview()`: Currency, products, categories, and tax rates.
- `app.listProducts()` / `await app.addProduct({ name, price, categoryId?, sku?, favorite? })` / `await app.updateProduct(id, patch)` / `await app.deleteProduct(id)`
- `app.listCategories()` / `await app.addCategory(name)` / `await app.addTax({ name, rate })`
- `app.store`: Full POS store instance.
