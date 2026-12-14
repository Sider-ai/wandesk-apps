# Help Desk (`help-desk`)

Read `help/database.md` with `app_help(app_id="help-desk", topic="database")` before using `db_sql` with `database="help-desk"`. Check relationships and revision fields before writing. No open window is required.


Team support ticketing system with ticket creation, priority/status routing, agent replies, and internal notes. Control via `desktop_app_run(app_id="help-desk", code)`.

## Exposed `app` API
- `app.overview()`: Active desk metadata, agent info, tickets, and customers.
- `app.listTickets()`: List all tickets in the current desk.
- `await app.createTicket({ subject, body, priority?: "low"|"normal"|"high"|"urgent", status?: "open"|"pending"|"solved", requester?: { name, email } })`
- `await app.updateTicket(id, { status?, priority?, assignee?, tags? })`
- `await app.replyTicket(id, text)`
- `await app.ticketAction(id, action, body)` (e.g. `"reply"`, `"note"`)
- `await app.createDesk({ name, agentName? })`: Initialize a local help desk if none exists.

## Golden Pattern
```js
const res = await app.createTicket({
  subject: 'Enterprise SSO callback returns 403',
  body: 'Okta SAML callback fails with HTTP 403 after certificate rotation.',
  priority: 'high',
  requester: { name: 'Sam Taylor', email: 'sam@client.example' },
});
if (res?.ticket?.id) {
  await app.replyTicket(res.ticket.id, 'Thanks for reporting this. Our team is checking the SAML callback configuration and will update you within 30 minutes.');
}
return app.overview();
```
