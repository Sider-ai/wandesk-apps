# Point of Sale (`pos`)

Run JavaScript with `app_run(app_id="pos", code)`. For direct SQL without an open window, read [the database guide](help/database.md) before using `db_sql` with `database="pos"`.

## Unified Command Registry

- **L1 shortcuts** remain available on `app`. Use `app.overview()` for a snapshot. Use `listProducts()`, `addProduct(data)`, `updateProduct(id, input)`, `deleteProduct(id)`, `listCategories()`, `addCategory(name)`, `addTax({ name, rate })` and `app.store`.
- **L2 discovery** uses `app.commands()` for counts and grouped IDs, `app.commands('sale')` for group schemas, `app.commands('create')` for keyword search and `app.commands('*')` for all schemas.
- **L2 execution** uses `await app.exec(id, args)`. Pass named fields directly. Success returns `{ ok: true, id, ...result }` where `id` is the command ID. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ name }` to navigate. Its schema lists valid names.

## Constants & Direct-Build Reference (Zero-Probe)

- Pass `name` and `price` in major currency units to `product.create`. `soldBy` defaults to `each` or accepts `measure`. Set `trackStock: true` and numeric `stock` to track quantities.
- `taxId: null` uses the default tax. `'none'` is tax-free. The first tax created becomes the default if none is set.
- `sale.complete` records a real sale. Supply plain catalog items with `productId` and optional `qty` (default 1). Payment methods are `cash|card|other|credit`. Credit requires a funded customer.
- Use `receipt.id` and `receipt.date` for refunds with `{ receiptId, date, picks: [{ index, qty }] }`. Refunds default to cash and restock.

```js
const { product } = await app.exec('product.create', { name: 'Notebook', price: 5, trackStock: true, stock: 10 });
return await app.exec('sale.complete', { items: [{ productId: product.id }], payment: { method: 'cash' } });
```
