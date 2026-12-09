# 项目管理（projects）

看板与任务项目工作台，支持多项目、自定义列状态、优先级、截止日期与拖拽排序。通过 `desktop_app_run(app_id="projects", code)` 直接操控。

## `app` 上有什么
- `app.listProjects()`：列出全部项目。
- `await app.createProject({ name, color? })`：新建项目，返回 `{ project, columns, tasks }`（可直接拿到每一列的 `id` 和 `name`）。
- `app.getProject(projectId)`：获取项目的列与任务列表。
- `app.addTask(projectId, columnIdOrName, patch)`：在指定列创建任务。
  - `patch` 常用字段：`{ title, description?, priority?: 'urgent'|'high'|'medium'|'low'|'none', dueDate?: 'YYYY-MM-DD', tags?: [] }`。
- `app.updateTask(projectId, taskId, patch)`：更新任务标题、优先级、截止日期或描述。
- `app.moveTask(projectId, taskId, toColumnIdOrName, toIndex?)`：跨列移动任务。
- `app.deleteTask(projectId, taskId)`：删除任务。
- `await app.flush()`：立即将内存改动落盘到云端（批量操作结束时务必调用一次）。

## 建项目并按列录入任务示例
```js
const { project, columns } = await app.createProject({ name: 'Q1 官网改版', color: '#2563eb' });
const todoCol = columns[0].id;
const doingCol = (columns[1] || columns[0]).id;
const t1 = app.addTask(project.id, todoCol, { title: '梳理首页信息架构', priority: 'high', dueDate: '2026-12-20' });
const t2 = app.addTask(project.id, doingCol, { title: '输出新版视觉稿', priority: 'urgent', dueDate: '2026-12-18' });
await app.flush();
return { projectId: project.id, columns: columns.map((c) => c.name), tasks: [t1.title, t2.title] };
```
