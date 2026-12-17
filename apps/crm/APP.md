# CRM (`crm`)

## Unified Command Registry

Use `app_run(app_id="crm", code)` in an open window. L2 groups include project, company, contact, deal, activity, task, pipeline, view.
- `app.commands()` returns the count and IDs by group. Pass a group or comma-separated groups for argument schemas, a keyword to search, or `"*"` for all schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` for a snapshot and `view.open` with `{ page: "home" }` to navigate.

For direct database access without a window, read [help/database.md](help/database.md) before using `db_sql` with `database="crm"`.

## L1 shortcuts

- `app.overview()` returns stages, counts and up to 50 companies, contacts and deals each.
- `listCompanies`, `listContacts`, `listDeals` return full lists. Each has matching `addCompany(data)`, `updateCompany(id, patch)`, `deleteCompany(id)` style methods.
- Await writes including `moveDeal(id, stage)`, `addActivity(data)` and `addTask(data)`. The live store remains at `app.store`.

## Constants & Direct-Build Reference (Zero-Probe)

- Supply a name for a company, contact or deal. Contact status defaults to `lead`. Other values are `active`, `customer` and `lost`.
- New deals default to value 0 and the first configured stage. The initial sequence is `new`, `qualified`, `proposal`, `negotiation`. Terminal IDs `won` and `lost` are fixed. Omit stage for a custom pipeline.
- Use major currency units. Billing defaults to `one-time`. For `monthly` or `annual`, specify `term` in months. Use YYYY-MM-DD for `expectedClose`.
- Activities require `summary` and default to a `note` today. Other types are `meeting`, `call` and `email`. Tasks require `title` and default to incomplete and due today.
- Create a company, link a new deal and schedule a follow-up in one run. Writes save automatically. Use `project.sync` to retry queued writes.

```js
const { company } = await app.exec('company.add', { name: 'Example Studio' });
const { deal } = await app.exec('deal.add', { name: 'Pilot', companyId: company.id, value: 2400 });
return await app.exec('task.add', { title: 'Schedule demo', dealId: deal.id });
```
