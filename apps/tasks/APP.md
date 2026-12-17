# Tasks (`tasks`)

Organize lists, schedule recurring tasks, manage subtasks, publish shared lists, and review completed work.

Use `app` directly in asynchronous `app_run` code.

## Unified Command Registry (Discover Any Feature)

Tasks exposes a 2-layer Command Registry (`group.action`) across `task`, `list`, `view`, and `data`.

- `app.commands()` lists groups and command IDs.
- `app.commands(query)` returns parameter schemas for `"all"`, a group, comma-separated groups such as `"task,list"`, or a keyword such as `"priority"`.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Use `result.task.id` or `result.list.id` for subsequent edits. Invalid requests throw errors.

**Rule** — Call `app.commands("<keyword>")` before reporting that a capability is unsupported.

Use `YYYY-MM-DD` for due dates and `HH:mm` for times. Commands accept priorities from none to high or 0 to 3. Completing a repeating task logs the occurrence and advances its due date. Pass the returned `undoId` as `id` to `task.reopen` to undo that completion.

## Fast-Lane L1 Shortcuts

- `app.listLists()` and `app.listTasks()` return the current lists and tasks.
- `await app.addList({ name, icon?, slot? })` creates a list with color slot 1 through 8.
- `await app.addTask({ title, listId?, priority?, due?, notes? })` creates a task. Use numeric priorities for shortcuts.
- `await app.updateTask(id, patch)`, `await app.completeTask(id, opts?)` and `await app.deleteTask(id)` modify a task.
- `await app.flush()` retries queued writes and returns the remaining count. `app.store` exposes the live store.

## Example (Create a List and Complete a Task)

```js
const { list } = await app.exec("list.create", { name: "Quarterly review" });
const { task } = await app.exec("task.create", {
  title: "Verify budget", listId: list.id, priority: "high", due: "2026-12-15"
});
await app.exec("task.complete", { id: task.id });
return await app.exec("task.list", { listId: list.id, done: true });
```

## Deep-Dive Topics (`app_help("tasks", topic)`)

- [Database](help/database.md) (`database`) Read before using `db_sql` with `database="tasks"`. Check relationships and revisions before writing. No open window is required.
