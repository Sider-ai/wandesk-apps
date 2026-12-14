# Tasks (`tasks`)

Read `help/database.md` with `app_help(app_id="tasks", topic="database")` before using `db_sql` with `database="tasks"`. Check relationships and revision fields before writing. No open window is required.


Personal and collaborative to-do lists with custom lists, due dates, priorities, and completion tracking. Control via `desktop_app_run(app_id="tasks", code)`.

## Exposed `app` API
- `app.listLists()` / `app.listTasks()`: Read all lists and tasks.
- `await app.addList({ name, color? })`: Create a task list.
- `await app.addTask({ title, listId?, priority?: 'high'|'medium'|'low'|'none', due?: 'YYYY-MM-DD', notes? })`: Create a task.
- `await app.updateTask(id, patch)`: Update task fields.
- `await app.completeTask(id)`: Mark a task complete.
- `await app.flush()`: Persist changes to cloud storage.

## Golden Pattern
```js
const t1 = await app.addTask({ title: 'Prepare Q4 review deck', priority: 'high', due: '2026-12-12' });
const t2 = await app.addTask({ title: 'Verify budget sheet', priority: 'medium', due: '2026-12-15' });
await app.completeTask(t2.id);
await app.flush();
return { total: app.listTasks().length, created: [t1.id, t2.id] };
```
