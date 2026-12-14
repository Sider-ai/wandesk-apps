# Calendar (`calendar`)

Read `help/database.md` with `app_help(app_id="calendar", topic="database")` before using `db_sql` with `database="calendar"`. Check relationships and revision fields before writing. No open window is required.


Cloud calendar and task scheduler supporting batch event CRUD and day/week/month/agenda view switching. Control via `desktop_app_run(app_id="calendar", code)`.

## Exposed `app` API
- `app.listEvents(from?, to?)`: List all events or events within a date range (ISO string or `Date`).
- `await app.saveEvent(input)`: Create or update an event and refresh the UI.
  - Fields: `{ title, start, end, allDay?: false, location?, description?, color?, id? }` (`start`/`end` accept ISO strings like `'2026-12-14T10:00:00'` or ms timestamps).
- `await app.deleteEvent(id)`: Delete an event.
- `app.listTasks()` / `await app.saveTask(input)`: Read or create calendar tasks.
- `app.showDate(date, view = 'week')`: Navigate to a date (`'2026-12-14'`) and view (`'day' | 'week' | 'month' | 'agenda'`).

## Golden Pattern
```js
const meetings = [
  { title: 'Product Sync', start: '2026-12-14T10:00:00', end: '2026-12-14T11:00:00', location: 'Room A' },
  { title: 'Design Review', start: '2026-12-15T14:00:00', end: '2026-12-15T15:30:00' },
];
const saved = [];
for (const m of meetings) saved.push(await app.saveEvent(m));
app.showDate('2026-12-14', 'week');
return { count: saved.length, ids: saved.map((e) => e.id) };
```
