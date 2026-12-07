# Photo Studio (`photo-studio`) — APP.md

原生专业图像编辑与 PSD 图层工作站，支持图层、蒙版、调色、滤镜、裁剪、缩放、文字图层与撤销。

## 核心工作流
1. 查看当前画布与图层树：调用 `get_document`。
2. 查找可用命令：调用 `search_commands`（例如 `query: "blur"`、`query: "brightness"`、`query: "resize"`、`query: "new"`、`query: "text"`）。
3. 执行编辑命令：调用 `run_command`，传入查到的 `id` 与可选参数 `params`。

## 常用 Actions（通过 `desktop_app_call(app_id="photo-studio", action, args)` 调用）
- `get_document`: `{}` — 返回当前图像尺寸、色彩模式、选区与完整图层树。
- `search_commands`: `{ query: "关键词", limit?: 20 }` — 按关键词检索内置修图命令、滤镜与工具。
- `run_command`: `{ id: "命令ID", params?: { ... } }` — 直接在当前画布上执行指定命令并返回最新图层状态。
