# Legal (`legal`)

## Unified Command Registry

Use `app_run(app_id="legal", code)`. L1 shortcuts remain available alongside L2 commands.
- `app.commands()` returns the total and IDs by group. Pass a group, comma-separated groups, a keyword, or `"*"` for schemas.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. The outer ID identifies the command. Unknown IDs throw with nearby suggestions.
- Use `project.overview` to inspect data and `view.open` to navigate. Read the current hash with `view.current`.

## L1 shortcuts

`app.overview()` summarizes contacts, matters, tasks and time. `app.getState()` returns settings and sync state.
`app.store` remains available. `await app.saveToCloud()` flushes pending writes and returns a boolean.

## Constants & Direct-Build Reference (Zero-Probe)

- Create a contact of type person (default, firstName or lastName) or company (companyName). Pass `record.id` as the matter's `clientId`. Use `contacts.conflicts` with a name, phone or email query to check existing parties.
- Matters need a description. Numbering follows firm settings. Status defaults to open and accepts pending or closed. The opening date defaults to today. Use YYYY-MM-DD.
- Link tasks, notes and activities by `matterId`. Tasks need a name and default to normal priority and done false. Priorities are high, normal and low.
- Activity commands manage time entries. Use positive integer minutes and hourly rateCents. Omit the rate to use matter, user, client or firm rates in that order. Billed entries are locked.
- Writes queue automatically. Use `project.save` to flush. Read one result under `record` and lists under `records`.

```js
const { record: client } = await app.exec('contacts.add', { type: 'company', companyName: 'Example Co' });
const { record: matter } = await app.exec('matters.add', { clientId: client.id, description: 'Lease review' });
await app.exec('tasks.add', { matterId: matter.id, name: 'Review notice clause', priority: 'high' });
await app.exec('activities.add', { matterId: matter.id, minutes: 30, description: 'Initial review' });
return app.exec('project.save');
```

Read `help/database.md` before using `db_sql` with `database="legal"`. Check relationships and revisions before writing.
