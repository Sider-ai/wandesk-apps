# 音乐编曲（music-studio）

浏览器多轨 MIDI 与合成器编曲工作站，支持节奏编排、钢琴卷帘、多轨混音与实时回放。通过 `desktop_app_run(app_id="music-studio", code)` 直接操控。

## `app` 上有什么
- `app.overview()`：返回当前曲目名称、BPM 速度与音轨数。
- `app.app`：音乐编曲主应用控制器实例（含工程 `project` 与音频走带引擎 `transport`）。
