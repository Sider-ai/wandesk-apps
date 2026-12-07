# Audio Studio (`audio-studio`) — APP.md

原生浏览器端多轨音频工作站（DAW），支持波形剪辑、效果器链、音频诊断修复与批量处理。

## 常用 Actions（通过 `desktop_app_call(app_id="audio-studio", action, args)` 调用）
- `get_state`: `{}` — 获取当前打开的音频工程状态（名称、时长、采样率）。
- `list_commands`: `{ query?: "关键词" }` — 检索音频编辑命令与效果器（如 `fx.`、`edit.`、`file.`）。
- `run_command`: `{ id: "命令ID", params?: { ... } }` — 执行指定音频命令或打开效果器/诊断面板。
