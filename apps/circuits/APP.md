# 电路设计（circuits）

交互式原理图绘制与电路仿真应用，支持元器件放置、连线布线与实时电路仿真。通过 `desktop_app_run(app_id="circuits", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回当前电路工程标题、元器件数与连线数。
- `app.app`：电路设计主应用控制器实例（含原理图与仿真引擎）。
