# Cap Table (`cap-table`)

## Unified Command Registry

Use `app_run(app_id="cap-table", code)`. L1 shortcuts remain available alongside L2 commands.
- `app.commands()` returns the total and IDs by group. Pass a group, comma-separated groups, a keyword, or `"*"` for schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` to inspect data and `view.open` to navigate. Read the current hash with `view.current`.

## L1 shortcuts

- `app.overview()`, `app.store`, `app.listStakeholders()`, `app.listShareClasses()`, `app.listSecurities()`.
- Await `app.addClass(input)`, `app.addValuation(input)` and `app.updateCompany(patch)` for writes.

## Constants & Direct-Build Reference (Zero-Probe)

- Commands target the active company. New companies default to C-Corp, Delaware, USD and zero authorized pool units. Use `company.update` with a metadata patch.
- Create a named class with kind common (default) or preferred. Create a named stakeholder with kind employee (default), founder, investor, advisor or entity.
- Pass `shareClass.id` and `stakeholder.id` into a share issuance. Security kinds are shares, option, rsu, warrant, safe and note. Use whole share quantities, YYYY-MM-DD dates and major currency units.
- `valuations.add` needs date and positive `fmvPerShare`. `equity.ownership` defaults to diluted with includePool true. Use base outstanding for issued shares.
- Use `equity.exerciseOption`, `equity.settleRSU` or `equity.transferShares` with the security ID, quantity and date. For transfers supply `to: {stakeholderId}` or `to: 'company'` for repurchase.

```js
const { shareClass } = await app.exec('classes.add', { name: 'Common', authorized: 1000000 });
const { stakeholder } = await app.exec('stakeholders.add', { name: 'Alex Example', kind: 'founder' });
await app.exec('securities.add', {
  kind: 'shares', classId: shareClass.id, stakeholderId: stakeholder.id,
  quantity: 100000, pricePerShare: 0.01, date: '2026-12-01'
});
return app.exec('equity.ownership', { base: 'outstanding' });
```

Read `help/database.md` before using `db_sql` with `database="cap-table"`. Check relationships and revisions before writing.
