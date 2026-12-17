# Childcare (`childcare`)

Use `app_run(app_id="childcare", code)` in the open app. Manage rooms, children and attendance, and inspect staff. Registry execution requires manager access outside kiosk mode.

## Unified Command Registry

**L1 shortcuts.** `app.overview()` previews settings and records. `app.getState()` returns live store state.
`app.store` exposes the original store. `await app.saveToCloud()` flushes pending writes to the active backend.

**L2 discovery and execution.** `app.commands()` returns the count and IDs by group.
Use `app.commands("children")` for schemas, comma-separated groups for several, a keyword for search, or `"*"` for all.
`await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs throw with nearby suggestions.
Use `project.overview`, `project.state`, and `project.save` for the shortcut operations.
Use `view.current` to read the route or `view.open` with `{ path: "/children" }` to navigate.
Pass fields directly to `.create`. For `.update`, pass the record ID as `id` alongside changed fields.
Read `record.id` from a write result. The top-level `id` identifies the command. Lists return `records`.

## Constants & Direct-Build Reference (Zero-Probe)

- Rooms require a name. Capacity and ratio default to zero. Order starts at the current room count.
- Children require first and last names. Status defaults to `active`. Other values are `waitlist`, `inquiry`, `inactive`, and `graduated`.
- The first sorted room is selected when available, otherwise null. Schedule defaults to Monday through Friday (`[1,2,3,4,5]`, Sunday is 0).
- Use the child ID as `studentId` for `attendance.checkIn`, `attendance.checkOut`, or `attendance.absent`. The day and time default to local today and now (YYYY-MM-DD and HH:mm).
- `attendance.list` loads the requested day. The overview shows only today's loaded attendance.
- In one run, add a room, enroll a child and check them in.

```js
const { record: room } = await app.exec('rooms.create', { name: 'Oak' });
const { record: child } = await app.exec('children.create', { firstName: 'Alex', lastName: 'Example', roomId: room.id });
await app.exec('attendance.checkIn', { studentId: child.id });
await app.exec('project.save');
```

## Database

Before using `db_sql` with `database="childcare"`, read `help/database.md` via
`app_help(app_id="childcare", topic="database")`. Check relationships and revisions before writing.
Database access works without an open window.
