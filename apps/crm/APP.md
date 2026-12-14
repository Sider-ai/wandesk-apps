# CRM (`crm`)

Read `help/database.md` with `app_help(app_id="crm", topic="database")` before using `db_sql` with `database="crm"`. Check relationships and revision fields before writing. No open window is required.


Customer relationship manager for companies, contacts, sales pipeline deals, activities, and tasks. Control via `desktop_app_run(app_id="crm", code)`.

## Exposed `app` API
- `app.overview()`: Returns pipeline `stages`, record counts, companies, contacts, and deals.
- **Companies**: `app.listCompanies()`, `await app.addCompany({ name, industry?, website?, size?, notes?, tags? })`, `await app.updateCompany(id, patch)`, `await app.deleteCompany(id)`
- **Contacts**: `app.listContacts()`, `await app.addContact({ name, title?, email?, phone?, companyId?, status?: "lead"|"active"|"customer"|"lost", notes?, tags? })`, `await app.updateContact(id, patch)`, `await app.deleteContact(id)`
- **Deals**: `app.listDeals()`, `await app.addDeal({ name, value, stage?, companyId?, contactId?, expectedClose?, billing?: "one-time"|"monthly"|"annual", notes?, tags? })`, `await app.updateDeal(id, patch)`, `await app.moveDeal(id, stageId)`, `await app.deleteDeal(id)`
- **Activities & Tasks**: `await app.addActivity({ type: "meeting"|"call"|"email"|"note", date?, summary, notes?, contactId?, companyId?, dealId? })`, `await app.addTask({ title, due?, contactId?, dealId? })`

## Golden Pattern
```js
const ov = app.overview();
const co = await app.addCompany({ name: 'Star Tech', industry: 'SaaS', size: '200-500' });
const ct = await app.addContact({ name: 'Lin Chen', title: 'VP Procurement', email: 'lin@star.io', companyId: co.id, status: 'active' });
const stageId = ov.stages[1]?.id || ov.stages[0]?.id;
const deal = await app.addDeal({ name: 'Star Tech Annual Enterprise', value: 180000, stage: stageId, companyId: co.id, contactId: ct.id, expectedClose: '2026-12-31' });
await app.addActivity({ type: 'meeting', summary: 'Completed product demo and pricing review', companyId: co.id, dealId: deal.id });
return app.overview();
```
