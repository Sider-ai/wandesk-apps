# 2D 工程制图（cad）

专业级浏览器 2D CAD 工程绘图应用，支持图层、精确尺寸标注、几何实体绘制与 DXF/SVG 导出。通过 `desktop_app_run(app_id="cad", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回当前图纸名称、图层数与几何实体数量。
- `app.app`：CAD 主应用控制器实例（含当前图纸 `doc`、命令系统与画布视图）。
