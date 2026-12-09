# 团队聊天（teamchat）

多工作区、多频道与话题线程的团队实时沟通工具。通过 `desktop_app_run(app_id="teamchat", code)` 直接操控。

## `app` 上有什么
- `app.store`：底层 `Store` 实例（支持创建频道、发送消息、置顶、回复线程与查看工作区状态，可通过 `Object.getOwnPropertyNames(Object.getPrototypeOf(app.store))` 检查全部方法）。
- `app.workspaces` / `app.channels` / `app.profile`：当前工作区、频道列表与用户信息。
