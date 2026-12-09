# 法务管理（legal）

律所与企业法务案件台账应用，管理客户档案、案件/事项、法务任务与计费工时。通过 `desktop_app_run(app_id="legal", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回法务设置、客户、案件（`matters`）、任务与工时记录概览。
- `app.getState()`：获取完整法务状态对象。
- `app.store`：完整法务 Store 实例（支持增删改与云端同步）。
