# Invoicing (`invoicing`)

## Unified Command Registry

Use `app_run(app_id="invoicing", code)` in an open window. L2 groups include project, client, invoice, quote, doc, payment, report, view.
- `app.commands()` returns the count and IDs by group. Pass a group or comma-separated groups for argument schemas, a keyword to search, or `"*"` for all schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ page: "home" }` to navigate.

For direct database access without a window, read [help/database.md](help/database.md) before using `db_sql` with `database="invoicing"`.

## L1 shortcuts

- `app.overview()`, `listClients()`, `addClient(data)`, `updateClient(id, patch)`, `deleteClient(id)`.
- `listDocs()`, `saveDoc(doc)`, `deleteDoc(id)`, `addPayment(docId, data)` and `app.store`. Await all writes. Offline snapshots are read-only.

## Constants & Direct-Build Reference (Zero-Probe)

- `invoice.create` and `quote.create` reserve numbers and save drafts. Provide `clientId` and `items` with `name`, positive `qty` and numeric `rate` in major currency units. Item IDs are generated.
- Issue date defaults to today. Use YYYY-MM-DD. Client billing defaults override settings. Factory defaults are USD, 14 days to invoice `dueDate`, 30 days to quote `validUntil`, and prefixes `INV-`, `EST-`, `RCT-`.
- `doc.status` accepts `draft` or `sent` for both kinds, `void` for invoices, and `accepted` or `declined` for quotes. Marking sent does not send email. Use `quote.convert` for a linked invoice.
- `payment.add` takes `docId` and a positive `amount`. Use `refund: true` for refunds. Read calculated status and totals with `doc.get`. Use `doc.save` with a complete `doc` for edits.
- Create a client and a numbered draft in one run. The result contains the saved document and calculated totals.

```js
const { client } = await app.exec('client.add', { name: 'Example Studio' });
return await app.exec('invoice.create', {
  clientId: client.id, items: [{ name: 'Design review', qty: 2, rate: 150 }],
});
```
