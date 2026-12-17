# Contracts (`contracts`)

## Unified Command Registry

Use `app_run(app_id="contracts", code)`. L1 shortcuts remain available alongside L2 commands.
- `app.commands()` returns the total and IDs by group. Pass a group, comma-separated groups, a keyword, or `"*"` for schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` to inspect data and `view.open` to navigate. Read the current hash with `view.current`.

## L1 shortcuts

- `app.overview()`, `app.store`, `app.listContracts()`, `app.listContacts()`.
- `app.addContract(data)`, `app.updateContract(id, patch)`, `app.deleteContract(id)`, `app.addContact(data)`, `app.updateContact(id, patch)`.
- `app.addObligations(contractId, list)`, `app.setObligation(contractId, obligationId, patch)`, `app.recordDecision(contractId, data)`. Await all writes.

## Constants & Direct-Build Reference (Zero-Probe)

- Create a contact, pass its `contact.id` as `contactId`, then use `contract.id` for duties and decisions. Dates use YYYY-MM-DD.
- `type` defaults to `other`. Alternatives are service, vendor, nda, employment, lease and license. `status` defaults to active and also accepts draft or terminated.
- `billing` defaults to one-time and accepts monthly, quarterly or annual. Supply `value` in major units. Currency falls back to USD. Renewal defaults are autoRenew false, termMonths 12 and noticeDays 0.
- Each duty needs `text`. Use `due`, owner us (default), them or mutual, and optional `repeat: { every: 'monthly' }` with monthly, quarterly or annually. A bare `{done:true}` advances a repeating duty.
- `decisions.record` accepts notice-given, renewing, not-renewing or snoozed as `kind`. Use `until` for a snooze.

```js
const { contact } = await app.exec('contacts.add', { name: 'Example Co' });
const { contract } = await app.exec('contracts.add', {
  title: 'Hosting', contactId: contact.id, type: 'vendor', billing: 'annual', endDate: '2027-12-31'
});
return app.exec('obligations.add', { contractId: contract.id, list: [{ text: 'Review renewal', due: '2027-11-15' }] });
```

Read `help/database.md` before using `db_sql` with `database="contracts"`. Check relationships and revisions before writing.
