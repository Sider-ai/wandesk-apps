# 物业管理（property-management）

房源、租户、租约与报修管理应用，支持租金账单与物业维保追踪。通过 `desktop_app_run(app_id="property-management", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回房源（`properties`）、租户（`tenants`）、租约（`leases`）与报修单（`maintenance`）。
- `app.getState()`：获取完整物业状态对象。
- `app.store`：完整 Store 实例（支持增删改与云端同步）。
