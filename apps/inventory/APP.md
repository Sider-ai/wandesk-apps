# Inventory (`inventory`)

Run JavaScript with `app_run(app_id="inventory", code)`. For direct SQL without an open window, read [the database guide](help/database.md) before using `db_sql` with `database="inventory"`.

## Unified Command Registry

- **L1 shortcuts** remain available on `app`. Use `app.overview()` for a snapshot. Keep using `listProducts()`, `productBySku(sku)`, `addProduct(data)`, `updateProduct(id, patch)`, `deleteProduct(id)` and `app.store`.
- **L2 discovery** uses `app.commands()` for counts and grouped IDs, `app.commands('stock')` for group schemas, `app.commands('create')` for keyword search and `app.commands('*')` for all schemas.
- **L2 execution** uses `await app.exec(id, args)`. Pass named fields directly. Success returns `{ ok: true, id, ...result }` where `id` is the command ID. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ name }` to navigate. Its schema lists valid names.

## Constants & Direct-Build Reference (Zero-Probe)

- Create a location, then pass `location.id` as `locationId` to `product.create`. Opening `quantity` defaults to 0 at the home location or in unassigned stock.
- `unit` defaults to `each` for whole items. Measured units such as `kg` and `L` allow fractions. `cost` defaults to 0. `price`, `lowStock` and `reorderQty` default to null.
- Use `product.bySku` with `{ sku }`. For `stock.adjust`, supply the product ID and either a signed `delta` or an absolute `set`. For `stock.transfer`, pass `{ id, from, to, qty }` with location IDs.

```js
const { location } = await app.exec('location.create', { name: 'West' });
const { product } = await app.exec('product.create', { name: 'Bolts', sku: 'B-12', locationId: location.id, quantity: 20 });
return await app.exec('stock.adjust', { id: product.id, delta: -3 });
```
