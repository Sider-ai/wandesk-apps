# Help Desk (`help-desk`)

Run JavaScript with `app_run(app_id="help-desk", code)`. For direct SQL without an open window, read [the database guide](help/database.md) before using `db_sql` with `database="help-desk"`.

## Unified Command Registry

- **L1 shortcuts** remain available on `app`. Use `app.overview()` for a snapshot. Use `createDesk({ name, agentName })`, `listTickets()`, `createTicket(data)`, `updateTicket(id, patch)`, `replyTicket(id, text)` and `ticketAction(id, action, body)`. The desk instance remains at `app.app`.
- **L2 discovery** uses `app.commands()` for counts and grouped IDs, `app.commands('ticket')` for group schemas, `app.commands('create')` for keyword search and `app.commands('*')` for all schemas.
- **L2 execution** uses `await app.exec(id, args)`. Pass named fields directly. Success returns `{ ok: true, id, ...result }` where `id` is the command ID. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ name }` to navigate. Its schema lists valid names.

## Constants & Direct-Build Reference (Zero-Probe)

- On first use, `desk.create` opens a desk named `Support` by default. The agent defaults to the current username or `Agent`.
- `ticket.create` requires a subject and requester (customer ID or `{ name, email }`). The optional `body` is public. Defaults are `new` and `normal` before triggers.
- Set `priority` to `low|normal|high|urgent`. Submit `new|open|pending|hold|solved`. Use `ticket.update` with `{ id, patch }` and the numeric ticket ID.
- `ticket.reply` is public and `ticket.note` is internal. Both take `{ id, text }`. `ticket.delete` moves to trash and `ticket.restore` reverses it.

```js
if (!app.overview().desk) await app.exec('desk.create');
const { ticket } = await app.exec('ticket.create', {
  subject: 'Missing receipt', requester: { name: 'Alex', email: 'alex@example.com' }
});
return await app.exec('ticket.note', { id: ticket.id, text: 'Check the receipt archive.' });
```
