# 电子签章（signatures）

电子合同签署与签章模板管理应用，支持待签文档台账、签署人追踪与模板复用。通过 `desktop_app_run(app_id="signatures", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回文档总数、模板总数、待签/已签文档列表与模板列表。
- `app.listDocuments()` / `app.listTemplates()`
- `app.store`：完整电子签章 Store 实例。
