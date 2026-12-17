# Calendar (`calendar`)

Schedule events and tasks, manage recurring meetings, import or export iCalendar data, and navigate the calendar.

Use `app` directly in asynchronous `app_run` code.

## Unified Command Registry (Discover Any Feature)

Calendar exposes a 2-layer Command Registry (`group.action`) across `event`, `task`, and `view`.

- `app.commands()` lists groups and command IDs.
- `app.commands(query)` returns parameter schemas for `"all"`, a group, comma-separated groups such as `"event,view"`, or a keyword such as `"reminders"`.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Use `result.event.id` or `result.task.id` for subsequent edits. Invalid requests throw errors.

**Rule** — Call `app.commands("<keyword>")` before reporting that a capability is unsupported.

Use ISO dates, ISO date-times or epoch milliseconds in commands. Date-only values start at local midnight. Without dates, `event.list` returns series masters. With both `from` and `to`, it expands occurrences up to the exclusive end. Use an occurrence ID for one instance or add `future: true` to change the remaining series.

## Fast-Lane L1 Shortcuts

- `app.listEvents(from?, to?)` reads events. Use Date objects or ISO strings for ranges.
- `await app.saveEvent({ id?, title, start, end, allDay?, location?, description?, color? })` saves an event. Pass epoch milliseconds to this shortcut.
- `await app.deleteEvent(id)` deletes a stored event.
- `app.listTasks()` and `await app.saveTask({ id?, title, due?, done?, notes? })` read and save calendar tasks. Pass milliseconds for due dates.
- `app.showDate(date, view?)` displays a day, 4day, week, month, year or agenda view. The default is week.
- `app.store` and `app.ui` expose the live store and controller.

## Example (Schedule a Meeting and Show Its Week)

```js
const { event } = await app.exec("event.create", {
  title: "Product sync", start: "2026-12-14T10:00:00",
  end: "2026-12-14T11:00:00", reminders: [15]
});
await app.exec("view.show", { date: event.start, view: "week" });
return event.id;
```

## Deep-Dive Topics (`app_help("calendar", topic)`)

- [Database](help/database.md) (`database`) Read before using `db_sql` with `database="calendar"`. Check relationships and revisions before writing. No open window is required.
