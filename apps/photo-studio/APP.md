# 图像工作室（photo-studio）

原生专业图像编辑与 PSD 图层工作站，支持新建画布、渐变背景、矢量/像素形状、文字图层、图层样式、调色滤镜与 PNG/PSD 导出。通过 `desktop_app_run(app_id="photo-studio", code)` 直接操控。

> **重要**：画布内容渲染在 Canvas 上，**不在 `document.body.innerText` 中**；请勿通过点击菜单弹窗新建文档或编辑文字，务必使用下方 `app.tool(...)` 原子接口一步到位。

## `app` 上有什么
- `app.editor`：Photo Studio 活的 `Editor` 实例。
- `app.tool(name, args)`：调用原子化画布/图层/命令工具（`app.tools`）。
- `app.script(method, ...args)`：直调内置 `ScriptHost` API（如 `documents.list`、`layers.list`、`layers.setStyle`、`layers.setText`、`documents.export`）。

## 一步生成海报 / 横幅示例
```js
await app.tool('new_document', { name: 'Launch Banner', width: 1200, height: 630, background: '#0b1b3a' });
await app.tool('fill_gradient', {
  name: 'Deep Blue Gradient',
  angle: 135,
  stops: [
    { offset: 0, color: '#07142b' },
    { offset: 0.55, color: '#0f2d5e' },
    { offset: 1, color: '#1e4fa3' },
  ],
});
await app.tool('add_text_layer', {
  name: 'Title',
  text: 'Wandesk 2.0 发布会',
  size: 72,
  color: '#ffffff',
  bold: true,
  align: 'center',
  y: 210,
});
await app.tool('add_text_layer', {
  name: 'Subtitle',
  text: '云端 AI 原生桌面操作系统',
  size: 30,
  color: '#cbd5e1',
  align: 'center',
  y: 315,
});
await app.tool('add_rect', { name: 'Bottom Accent', x: 0, y: 612, width: 1200, height: 18, fill: '#38bdf8' });
return await app.tool('get_document');
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `new_document`: `{ name?, width, height, background?: "white"|"black"|"transparent"|"#hex", resolution? }` — 无弹窗直接新建指定尺寸画布。
- `fill_gradient`: `{ name?, angle?: 135, from?: "#hex", to?: "#hex", stops?: [{ offset: 0..1, color: "#hex" }], opacity?: 100 }` — 新建线性渐变背景图层。
- `add_rect`: `{ name?, x, y, width, height, fill: "#hex", radius?: 0, opacity?: 100 }` — 新建矩形/圆角矩形/装饰条图层。
- `add_text_layer`: `{ name?, text, size?: 64, color?: "#ffffff", font?, bold?, italic?, align?: "left"|"center"|"right", x?, y?, opacity?: 100 }` — 新建文字图层（省略 `x` 自动水平居中，省略 `y` 自动垂直居中）。
- `set_layer`: `{ id, name?, visible?, opacity?, blendMode?, dx?, dy? }` — 修改图层属性或平移位置。
- `remove_layer`: `{ id }` — 删除指定图层。
- `get_document`: `{}` — 返回当前文档尺寸、色彩模式、选区与完整图层树。
- `script`: `{ method, args?: [...] }` — 调用底层 `ScriptHost` 方法（如 `layers.setStyle`、`layers.setText`、`documents.export`）。
- `search_commands` / `run_command`: 搜索并执行内置修图滤镜命令（**不要用 `file.new` 弹新建对话框**，新建请用 `new_document`）。
