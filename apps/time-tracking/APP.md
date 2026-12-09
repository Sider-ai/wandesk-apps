# 工时追踪（time-tracking）

项目工时记录、计时器与计费汇总工具。通过 `desktop_app_run(app_id="time-tracking", code)` 直接操控。

## `app` 上有什么
- `app.store`：底层 `Store` 实例（支持新增客户、项目、工时条目、启停计时器与查询汇总）。
- `app.projects` / `app.entries` / `app.clients`：当前项目、工时记录与客户列表。
