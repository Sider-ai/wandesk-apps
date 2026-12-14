# Invoicing (`invoicing`)

Read `help/database.md` with `app_help(app_id="invoicing", topic="database")` before using `db_sql` with `database="invoicing"`. Check relationships and revision fields before writing. No open window is required.


Invoice, quote, client, and payment tracker. Control via `desktop_app_run(app_id="invoicing", code)`.

## Exposed `app` API
- `app.listClients()` / `await app.addClient({ name, email?, address?, phone? })`
- `app.listDocs()`: List all invoices and quotes.
- `await app.saveDoc(doc)`: Create or update an invoice/quote and persist to cloud.
  - Fields: `{ id, kind: 'invoice' | 'quote', number: 'INV-0001', status: 'draft' | 'sent' | 'paid', clientId, issueDate: 'YYYY-MM-DD', dueDate: 'YYYY-MM-DD', currency: 'USD' | 'CNY', lines: [{ id, description, quantity, unitPrice, taxRate? }], notes? }`.
- `await app.deleteDoc(id)` / `await app.addPayment(docId, { amount, date, method? })`
- `app.store`: Underlying `Store` instance (`app.store.settings`, `app.store.nextNumber('invoice')`).

## Golden Pattern
```js
const client = await app.addClient({ name: 'Star Tech Ltd.', email: 'finance@star.example' });
const doc = {
  id: crypto.randomUUID(),
  kind: 'invoice',
  number: 'INV-0001',
  status: 'draft',
  clientId: client.id,
  issueDate: '2026-12-09',
  dueDate: '2026-12-23',
  currency: 'USD',
  lines: [
    { id: crypto.randomUUID(), description: 'UI Design Services', quantity: 2, unitPrice: 3000, taxRate: 0 },
    { id: crypto.randomUUID(), description: 'Frontend Engineering', quantity: 1, unitPrice: 12000, taxRate: 0 },
  ],
};
await app.saveDoc(doc);
return { clientId: client.id, invoiceNumber: doc.number, total: 18000 };
```
