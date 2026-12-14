# Projects (`projects`)

Read `help/database.md` with `app_help(app_id="projects", topic="database")` before using `db_sql` with `database="projects"`. Check relationships and revision fields before writing. No open window is required.


Kanban & task project workspace supporting multiple projects, custom status columns, priorities, due dates, and ordering. Control via `desktop_app_run(app_id="projects", code)`.

## Exposed `app` API
- `app.listProjects()`: List all projects.
- `await app.createProject({ name, color? })`: Create a project; returns `{ project, columns, tasks }`.
- `app.getProject(projectId)`: Read columns and tasks of a project.
- `app.addTask(projectId, columnIdOrName, patch)`: Add a task (`{ title, description?, priority?: 'urgent'|'high'|'medium'|'low'|'none', dueDate?: 'YYYY-MM-DD', tags?: [] }`).
- `app.updateTask(projectId, taskId, patch)`: Update task fields.
- `app.moveTask(projectId, taskId, toColumnIdOrName, toIndex?)`: Move task across columns.
- `app.deleteTask(projectId, taskId)`: Delete a task.
- `await app.flush()`: Persist pending changes to cloud storage (always call after batch mutations).

## Golden Pattern
```js
const { project, columns } = await app.createProject({ name: 'Q1 Website Redesign', color: '#2563eb' });
const todoCol = columns[0].id;
const doingCol = (columns[1] || columns[0]).id;
app.addTask(project.id, todoCol, { title: 'Define homepage IA', priority: 'high', dueDate: '2026-12-20' });
app.addTask(project.id, doingCol, { title: 'Finalize visual system', priority: 'urgent', dueDate: '2026-12-18' });
await app.flush();
return { projectId: project.id, columns: columns.map((c) => c.name) };
```
