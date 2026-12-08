# 音频工作室（audio-studio）

原生浏览器端多轨音频工作站（DAW），支持波形剪辑、效果器链、音频诊断修复与批量处理。通过 `desktop_app_run(app_id="audio-studio", code)` 直接操控。

## `app` 上有什么
- `app.app`：Audio Studio 核心实例。
- `app.commands`：命令注册表。
- `app.tool(name, args)`：调用状态查询、命令检索与执行工具（`app.tools`）。

## 常用写法
```js
const state = await app.tool('get_state');
const fx = await app.tool('list_commands', { query: 'fx.' });
return { state, fx };
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `get_state`: `{}` — 获取当前打开的音频工程状态（名称、时长、采样率）。
- `list_commands`: `{ query?: "关键词" }` — 检索音频编辑命令与效果器（如 `fx.`、`edit.`、`file.`）。
- `run_command`: `{ id: "命令ID", params?: { ... } }` — 执行指定音频命令或打开效果器/诊断面板。
