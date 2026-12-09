# 任务清单（tasks）

个人与协作待办清单，支持多清单分组、截止日期、优先级与完成打卡。通过 `desktop_app_run(app_id="tasks", code)` 直接操控。

## `app` 上有什么
- `app.listLists()` / `app.listTasks()`：获取全部清单与任务。
- `await app.addList({ name, color? })`：新建清单。
- `await app.addTask({ title, listId?, priority?: 'high'|'medium'|'low'|'none', due?: 'YYYY-MM-DD', notes? })`：新建任务。
- `await app.updateTask(id, patch)`：修改任务标题、优先级或截止日期。
- `await app.completeTask(id)`：勾选完成任务。
- `await app.flush()`：立即同步落盘。

## 批量录入与勾选完成示例
```js
const t1 = await app.addTask({ title: '准备 Q4 复盘材料', priority: 'high', due: '2026-12-12' });
const t2 = await app.addTask({ title: '核对预算表', priority: 'medium', due: '2026-12-15' });
await app.completeTask(t2.id);
await app.flush();
return { total: app.listTasks().length, created: [t1.id, t2.id] };
```
