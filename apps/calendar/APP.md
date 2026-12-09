# 日历（calendar）

云端日程与待办管理，支持批量创建/修改/删除日程、任务及切换日/周/月视图。通过 `desktop_app_run(app_id="calendar", code)` 直接操控。

## `app` 上有什么
- `app.listEvents(from?, to?)`：获取全部或指定时间段（ISO 字符串或 Date）的日程。
- `await app.saveEvent(input)`：新建或更新日程并自动刷新界面。
  - 常用字段：`{ title, start, end, allDay?: false, location?, description?, color?, id? }`（`start` / `end` 支持 ISO 字符串如 `'2026-12-14T10:00:00'` 或时间戳毫秒数）。
- `await app.deleteEvent(id)`：删除日程。
- `app.listTasks()` / `await app.saveTask(input)`：读取或创建日历待办。
- `app.showDate(date, view = 'week')`：跳转到指定日期（如 `'2026-12-14'`）并切换视图（`'day' | 'week' | 'month' | 'agenda'`）。

## 批量排会并切换视图示例
```js
const meetings = [
  { title: '产品周会', start: '2026-12-14T10:00:00', end: '2026-12-14T11:00:00', location: '会议室 A' },
  { title: '设计评审', start: '2026-12-15T14:00:00', end: '2026-12-15T15:30:00' },
];
const saved = [];
for (const m of meetings) saved.push(await app.saveEvent(m));
app.showDate('2026-12-14', 'week');
return { count: saved.length, ids: saved.map((e) => e.id) };
```
