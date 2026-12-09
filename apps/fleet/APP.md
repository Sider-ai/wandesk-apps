# 车队管理（fleet）

企业车队与车辆维保台账应用，管理车辆档案、司机信息、保养维修与油耗记录。通过 `desktop_app_run(app_id="fleet", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回车辆（`vehicles`）、司机（`drivers`）、维保（`maintenance`）与加油记录（`fuel`）。
- `app.getState()`：获取完整车队状态对象。
- `app.store`：完整 Store 实例（支持增删改与云端同步）。
