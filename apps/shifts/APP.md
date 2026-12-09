# 排班管理（shifts）

团队排班与工时成本管理应用，支持员工花名册、周/月排班表、班次冲突校验与工时统计。通过 `desktop_app_run(app_id="shifts", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回员工列表、班次列表与排班设置。
- `app.listEmployees()` / `await app.addEmployee({ name, role?, email?, phone?, hourlyRate?, color? })` / `await app.updateEmployee(id, patch)` / `await app.deleteEmployee(id)`
- `app.listShifts()` / `await app.addShift(data)` / `await app.updateShift(id, patch)` / `await app.deleteShift(id)`
- `app.store`：完整排班 Store 实例。
