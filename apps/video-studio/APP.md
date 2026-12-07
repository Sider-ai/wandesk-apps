# Video Studio (`video-studio`) — APP.md

原生时间线视频剪辑工作站，支持多轨剪辑、素材管理、字幕、转场、画外音与工程导出。

## 常用 Actions（通过 `desktop_app_call(app_id="video-studio", action, args)` 调用）
- `get_project`: `{}` — 查看当前视频工程时间线、轨道与片段列表。
- `list_media`: `{}` — 列出当前媒体库中的所有音视频/图片素材。
- `get_clip`: `{ id: "..." }` — 读取指定时间线片段的属性。
- `add_media_to_timeline`: `{ mediaId: "...", track?: 0, start?: 0 }` — 将素材添加到时间线。
- `generate_transition`: `{ ... }` — 在片段之间生成转场。
- `add_voiceover`: `{ ... }` — 添加画外音。
