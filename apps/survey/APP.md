# 问卷调研（survey）

在线表单与问卷设计、分发及结果统计分析工具。通过 `desktop_app_run(app_id="survey", code)` 直接操控。

## `app` 上有什么
- `app.ui`：主应用实例（与 `window.__surveys` 相同，支持创建问卷、编辑题目与切换预览）。
- `app.backend`：底层存储与认证后端。
