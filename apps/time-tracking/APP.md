# Time Tracking (time-tracking)

Log project hours, run a timer, and report billable work by currency.

Before using `db_sql` with `database="time-tracking"`, read `help/database.md` for relationships and revision checks.

## Unified Command Registry

Use the open window through `app_run`.

- L1 shortcuts — `app.overview()` shows counts and timer state. `await app.saveToCloud()` retries queued writes and reports flushed and pending counts.
  Existing `app.store`, `app.clients`, `app.projects`, and `app.entries` remain available. Use `entry.list` to load dated entries.
- L2 discovery — `app.commands()` returns `{ total, groups }` with IDs by group.
  Pass one group, comma-separated groups, `all`, or `*` for `{ commands: [{ id, group, summary, args }] }`.
  Other keywords match IDs, groups, summaries, and argument names.
- L2 execution — `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with suggestions.
- Groups — `tracking`, `client`, `project`, `entry`, `timer`, `report`, `view`.

## Constants & Direct-Build Reference (Zero-Probe)

- New settings default to USD and an hourly rate of 0. A null rate inherits the applicable rate. Projects default to billable. Entries and timers inherit project billability unless overridden.
- Use local YYYY-MM-DD dates and positive whole seconds. `entry.add` defaults to today. List and summary ranges include both endpoints. `from` defaults to today and `to` defaults to `from`.
- Edit or delete with `id` and the original `date`. Use `newDate` to move an entry. Invoiced entries are locked. Archiving a client also archives its projects.
- `timer.start` takes a projectId and optional task, notes, and billable flag. Only one timer can run. Stop records at least 60 seconds. Discard creates no entry.
- `view.show` accepts timer, timesheet, reports, projects, or settings. The default route is timer.
- Create a client and project, then log half an hour in one run using the returned IDs.

```js
const { client } = await app.exec('client.add', { name: 'Studio', rate: 80 });
const { project } = await app.exec('project.add', { clientId: client.id, name: 'Design' });
return await app.exec('entry.add', { projectId: project.id, task: 'Sketch', seconds: 1800 });
```
