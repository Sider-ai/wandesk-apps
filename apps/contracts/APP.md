# Contracts (`contracts`)

Read `help/database.md` with `app_help(app_id="contracts", topic="database")` before using `db_sql` with `database="contracts"`. Check relationships and revision fields before writing. No open window is required.


Contract lifecycle manager for service agreements, vendor contracts, NDAs, renewal notices, and obligations. Control via `desktop_app_run(app_id="contracts", code)`.

## Exposed `app` API
- `app.overview()`: Returns currency, counts, contracts, and counterparty contacts.
- **Contracts**: `app.listContracts()`, `await app.addContract({ title, counterparty, type?: "service"|"vendor"|"nda"|"employment"|"lease"|"license"|"other", status?: "active"|"draft"|"terminated", startDate?, endDate?, value?, currency?, billingPeriod?: "one-time"|"monthly"|"quarterly"|"annual", autoRenew?, noticeDays?, summary?, notes? })`, `await app.updateContract(id, patch)`, `await app.deleteContract(id)`
- **Obligations & Decisions**: `await app.addObligations(contractId, [{ title, dueDate, owner?: "us"|"them"|"mutual", repeat?: "none"|"monthly"|"quarterly"|"annually" }])`, `await app.setObligation(contractId, obligationId, patch)`, `await app.recordDecision(contractId, { kind, note?, until? })`
- **Contacts**: `app.listContacts()`, `await app.addContact({ name, company?, role?, email?, phone? })`

## Golden Pattern
```js
const c = await app.addContract({
  title: '2027 Cloud Infrastructure Agreement',
  counterparty: 'CloudSail Inc.',
  type: 'vendor',
  status: 'active',
  startDate: '2026-12-09',
  endDate: '2027-12-08',
  value: 120000,
  billingPeriod: 'annual',
  autoRenew: true,
  noticeDays: 30,
  summary: 'Includes 99.95% SLA and 24x7 enterprise support',
});
await app.addObligations(c.id, [
  { title: 'Initial annual invoice payment', dueDate: '2026-12-20', owner: 'us' },
  { title: 'Quarterly SLA compliance report', dueDate: '2027-03-31', owner: 'them', repeat: 'quarterly' },
]);
return app.overview();
```
