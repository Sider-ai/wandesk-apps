# 视频会议（meetings）

云端即时视频会议与入会链接管理。通过 `desktop_app_run(app_id="meetings", code)` 直接操控。

## `app` 上有什么
- `await app.startInstantMeeting()`：立即发起一场新会议。
- `app.openPrejoin({ mode: 'join', code })`：进入指定会议号入会准备页。
- `app.goHome()`：返回会议首页。
