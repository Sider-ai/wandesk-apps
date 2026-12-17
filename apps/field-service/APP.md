# Field Service (`field-service`)

Use `app_run(app_id="field-service", code)` in the open app. Manage clients and jobs, inspect the team and invoices, and track visits.

## Unified Command Registry

**L1 shortcuts.** `app.overview()` previews settings and records. `app.getState()` returns live store state.
`app.store` exposes the original store. `await app.saveToCloud()` flushes pending writes to the active backend.

**L2 discovery and execution.** `app.commands()` returns the count and IDs by group.
Use `app.commands("jobs")` for schemas, comma-separated groups for several, a keyword for search, or `"*"` for all.
`await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.
Use `project.overview`, `project.state`, and `project.save` for the shortcut operations.
Use `view.current` to read the route or `view.open` with `{ path: "/jobs" }` to navigate.
Pass fields directly to `.create`. For `.update`, pass the record ID as `id` alongside changed fields.
Read `record.id` from a write result. The top-level `id` identifies the command. Lists return `records`.

## Constants & Direct-Build Reference (Zero-Probe)

- Create a client with a first name, last name, or company. Supply its ID and a title to create a numbered job.
- Without a schedule, the job has one undated visit. Set `schedule.start` to YYYY-MM-DD. Repeat defaults to `none` and also accepts `daily`, `weekly`, `monthly`, or `yearly`.
- Billing follows the job settings, initially `on_completion`. The other option is `per_visit`. Assignees are team IDs. Item unit prices are cents.
- Use `jobs.visit` with the job ID and `visitId` to mark completion. Pass `done: false` to undo it. Closing a job removes open, uninvoiced visits.
- In one run, create the client and job, then complete the placeholder visit.

```js
const { record: client } = await app.exec('clients.create', { company: 'Example Works' });
const { record: job } = await app.exec('jobs.create', { clientId: client.id, title: 'Inspect pump' });
await app.exec('jobs.visit', { id: job.id, visitId: job.visits[0].id });
await app.exec('project.save');
```

## Database

Before using `db_sql` with `database="field-service"`, read `help/database.md` via
`app_help(app_id="field-service", topic="database")`. Check relationships and revisions before writing.
Database access works without an open window.
