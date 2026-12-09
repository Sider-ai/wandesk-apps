# 外勤服务（field-service）

现场服务与派工单管理应用，管理客户地址、派工任务、技师调度与完工单据。通过 `desktop_app_run(app_id="field-service", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回设置、客户、工单（`jobs`）与技师列表。
- `app.getState()`：获取完整外勤状态对象。
- `app.store`：完整 Store 实例（支持增删改与云端同步）。
