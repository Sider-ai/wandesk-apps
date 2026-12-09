# API 调试器（api-client）

HTTP/REST API 接口调试与集合管理应用（类似 Postman / Bruno），支持多环境配置、请求集合、Headers/Body 调试与历史记录。通过 `desktop_app_run(app_id="api-client", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回请求集合、环境变量集、当前激活环境与历史记录数。
- `app.listCollections()` / `app.listEnvironments()` / `app.listHistory()`
- `app.ws` / `app.app`：工作区数据模型与主应用控制器实例。
