# 白板（whiteboard）

原生无限画布白板应用，适合绘制架构图、流程图、思维导图、看板与头脑风暴便利贴。所有修改实时渲染在画布上，支持 `Ctrl+Z` 撤销并自动云端保存。通过 `desktop_app_run(app_id="whiteboard", code)` 直接操控。

## `app` 上有什么
- `app.current`：当前打开的画板对象（`id`、`title`、`items`）。
- `app.boards`：全部画板数组。
- `app.mutate(() => { ... })`：无参回调，在回调内直接修改 `app.current.items`，自动记录撤销并重绘保存（**注意回调不接收参数**，不要写 `mutate(b => b.items...)`）。
- `app.draw()`、`app.fit()`、`app.save()`：手动重绘、适配缩放、本地保存。
- `app.saveToCloud(title?)`：重命名（可选）并立即同步当前画板到用户云盘（`create_board` / `add_items` / `update_items` / `delete_items` 在已登录状态下也会自动触发云端同步）。
- `app.tool(name, args)`：调用内置 8 个画板工具（推荐优先用 `create_board` / `add_items` / `update_items` 一次完成）。

## 常用写法
```js
// 一次创建包含矩形、原生菱形判断、水平/垂直/折线带标签箭头的标准流程图
return await app.tool('create_board', {
  title: '审批流程图',
  items: [
    { type: 'text', x: 80, y: 40, w: 500, h: 48, fontSize: 28, text: '审批流程图' },
    { type: 'rect', x: 80, y: 140, w: 180, h: 80, color: '#dbeafe', text: '发起申请' },
    { type: 'arrow', x: 260, y: 180, w: 90, h: 0 },
    { type: 'rect', shape: 'diamond', x: 350, y: 120, w: 180, h: 120, color: '#fef08a', text: '金额判断' },
    { type: 'arrow', x: 530, y: 180, w: 120, h: 0, text: '> 5万' },
    { type: 'rect', x: 650, y: 140, w: 180, h: 80, color: '#ede9fe', text: 'VP审批' },
    { type: 'arrow', x: 440, y: 240, w: 0, h: 100, text: '≤ 5万' },
    { type: 'rect', x: 350, y: 340, w: 180, h: 80, color: '#dcfce7', text: '财务打款' },
    { type: 'arrow', x: 740, y: 220, w: -210, h: 160, lineType: 'elbow', text: 'VP通过' },
  ],
});
```

## 元素规范（`items` 数组）
- **基础类型 `type`**：`"text"` | `"rect"` | `"ellipse"` | `"note"` | `"arrow"`。
- **流程图 / 架构图原生形状 `shape`**（`type: "rect"` 时指定，也支持直接写 `type: "diamond"` 简写）：
  - 流程图常用：`"diamond"`（菱形判断）、`"terminator"`（起止圆角胶囊）、`"parallelogram"`（输入输出）、`"cylinder"`（数据库）、`"hexagon"`（准备）、`"triangle"`、`"document"`。
  - 架构图常用：`"cloud"`、`"server"`、`"queue"`、`"api"`、`"container"`、`"browser"`、`"actor"`。
- **箭头 `type: "arrow"`**：
  - 起点 `(x, y)`，终点 `(x + w, y + h)`；`w` 和 `h` **支持 `0` 与负数**（水平向右 `{ w: 100, h: 0 }`、垂直向下 `{ w: 0, h: 90 }`、向左 `{ w: -160, h: 0 }`）。
  - `lineType`：`"straight"`（默认直线）| `"elbow"`（直角折线）| `"curved"`（曲线）。
  - `startCap` / `endCap`：`"none"` | `"arrow"`（例如无箭头连接线设 `endCap: "none"`）。
  - `text`：可选，直接显示在线段上的标签文字（无需再叠放独立文本框）。
- **坐标与配色**：推荐 `x: 80..1400`, `y: 60..900`，模块横向间距 `>= 80px`、纵向间距 `>= 70px`。
  - 推荐配色：淡蓝 `#dbeafe`、淡绿 `#dcfce7`、淡黄 `#fef08a`、淡紫 `#ede9fe`、淡粉 `#fce7f3`、深灰文字 `#0f172a`、箭头灰 `#475569`。
  - `fontSize`：`10..72`。

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `list_boards`: `{}` — 列出所有白板及当前打开的 `currentId`。
- `get_board`: `{}` — 读取当前打开画板的完整元素列表。
- `create_board`: `{ title: "架构图", items: [...] }` — 新建并直接打开该白板。
- `open_board`: `{ id: "<board-id>" }` — 切换到指定已有白板。
- `add_items`: `{ items: [...] }` — 向当前白板批量追加元素。
- `update_items`: `{ updates: [{ id, text?, color?, x?, y?, w?, h?, fontSize? }] }`
- `delete_items`: `{ ids: ["ai_xxx"] }`
- `save_cloud`: `{ title?: "审批流程图" }` — 重命名（可选）并强制同步当前白板到云盘。
