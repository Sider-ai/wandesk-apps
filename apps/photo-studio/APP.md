# 图像工作室（photo-studio）

原生专业图像编辑与 PSD 图层工作站，支持图层、蒙版、调色、滤镜、裁剪、缩放、文字图层与撤销。通过 `desktop_app_run(app_id="photo-studio", code)` 直接操控。

## `app` 上有什么
- `app.editor`：Photo Studio 活的 `Editor` 实例。
- `app.tool(name, args)`：调用文档描述、命令搜索与命令执行工具（`app.tools`）。

## 常用写法
```js
const doc = await app.tool('get_document');
const cmds = await app.tool('search_commands', { query: 'blur', limit: 10 });
return { doc, cmds };
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `get_document`: `{}` — 返回当前图像尺寸、色彩模式、选区与完整图层树。
- `search_commands`: `{ query: "关键词", limit?: 20 }` — 按关键词检索内置修图命令、滤镜与工具。
- `run_command`: `{ id: "命令ID", params?: { ... } }` — 在当前画布执行指定命令并返回最新图层状态。
