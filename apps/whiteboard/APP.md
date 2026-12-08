# 白板（whiteboard）

原生无限画布白板应用，适合绘制架构图、流程图、思维导图、看板与头脑风暴便利贴。所有修改实时渲染在画布上，支持 `Ctrl+Z` 撤销并自动云端保存。通过 `desktop_app_run(app_id="whiteboard", code)` 直接操控。

## `app` 上有什么
- `app.current`：当前打开的画板对象（`id`、`title`、`items`）。
- `app.boards`：全部画板数组。
- `app.mutate(fn)`、`app.draw()`、`app.fit()`、`app.save()`：直接操作画板并重绘、缩放、保存。
- `app.board(title)`、`app.adoptBoard(b)`、`app.openBoard(b)`、`app.sanitizeItem(raw, idx)`。
- `app.tool(name, args)`：调用内置 7 个画板工具（`app.tools`）。

## 常用写法
```js
// 新建一张架构图画板并一次性填入节点与箭头
return await app.tool('create_board', {
  title: '系统架构图',
  items: [
    { type: 'text', x: 80, y: 40, w: 500, h: 48, fontSize: 28, text: '系统架构图' },
    { type: 'rect', x: 80, y: 140, w: 220, h: 90, color: '#dbeafe', text: '前端云桌面' },
    { type: 'arrow', x: 300, y: 185, w: 100, h: 0 },
    { type: 'rect', x: 400, y: 140, w: 220, h: 90, color: '#dcfce7', text: 'Cloudflare Worker' },
  ],
});
```

## 元素规范（`items` 数组）
- `type`：`"text"` | `"rect"` | `"ellipse"` | `"note"` | `"arrow"`（箭头从 `(x, y)` 指向 `(x + w, y + h)`）。
- `x`, `y`, `w`, `h`：推荐画布范围 `x: 80..1400`, `y: 60..900`，模块间距横向 >= 80px、纵向 >= 70px。
- `color`：淡蓝 `#dbeafe`、淡绿 `#dcfce7`、淡黄 `#fef08a`、淡紫 `#ede9fe`、淡粉 `#fce7f3`、深灰文字 `#0f172a`、箭头灰 `#475569`。
- `fontSize`：`10..72`。

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `list_boards`: `{}` — 列出所有白板及当前打开的 `currentId`。
- `get_board`: `{}` — 读取当前打开画板的完整元素列表。
- `create_board`: `{ title: "架构图", items: [...] }` — 新建并直接打开该白板。
- `open_board`: `{ id: "<board-id>" }` — 切换到指定已有白板。
- `add_items`: `{ items: [...] }` — 向当前白板批量追加元素。
- `update_items`: `{ updates: [{ id, text?, color?, x?, y?, w?, h?, fontSize? }] }`
- `delete_items`: `{ ids: ["ai_xxx"] }`
