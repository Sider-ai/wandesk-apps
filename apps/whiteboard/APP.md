# Whiteboard (`whiteboard`) — APP.md

原生无限画布白板应用，适合绘制架构图、流程图、思维导图、看板与头脑风暴便利贴。所有修改实时渲染在画布上，支持 `Ctrl+Z` 撤销并自动云端保存。

## 核心工作流
1. 查看状态：调用 `get_board` 看当前是否已打开画板及已有元素（含每个元素的 `id`、坐标和文案）；或调用 `list_boards` 查看所有画板。
2. 新建整张画板：调用 `create_board` 一次性传入标题 `title` 和初始元素数组 `items`，会自动打开、自适应缩放居中并云端保存。
3. 局部增量修改：
   - 批量追加新节点/便签/箭头：`add_items`
   - 精准修改特定元素的文字、颜色或位置：`update_items`
   - 删除不需要的元素：`delete_items`

## 元素规范（`items` 数组中的每一项）
- `type` (必填):
  - `"text"`: 标题/副标题/说明文字（无边框）
  - `"rect"`: 矩形模块框（适合架构节点、流程步骤）
  - `"ellipse"`: 椭圆节点（适合起止点、核心主题）
  - `"note"`: 彩色便利贴（适合要点、补充说明）
  - `"arrow"`: 连接箭头（从 `(x, y)` 指向 `(x + w, y + h)`，不需要 `text`）
- `x`, `y`, `w`, `h` (必填, 像素坐标):
  - 推荐画布坐标系：`x` 在 `80..1400`，`y` 在 `60..900`
  - 模块框建议尺寸：`w: 220, h: 90`；便利贴建议：`w: 200, h: 120`；大标题建议：`w: 500, h: 48, fontSize: 28`
  - 注意模块之间留足间距（横向间隔 >= 80px，纵向间隔 >= 70px），避免文字重叠
- `text` (非 arrow 必填): 展示文字，可用 `\n` 换行
- `color` (可选, 6位 Hex):
  - 淡蓝 `#dbeafe`、淡绿 `#dcfce7`、淡黄 `#fef08a`、淡紫 `#ede9fe`、淡粉 `#fce7f3`、深灰文字 `#0f172a`、箭头灰 `#475569`
- `fontSize` (可选, 10~72): 字号

## 常用 Actions（通过 `desktop_app_call(app_id="whiteboard", action, args)` 调用）
- `list_boards`: `{}` — 列出所有白板（含 `id`、`title`、`itemCount`）及当前打开的 `currentId`。
- `get_board`: `{}` — 读取当前打开画板的完整元素列表（用于局部修改前定位 `id`）。
- `create_board`: `{ title: "架构图", items: [...] }` — 新建并直接打开该白板（一次传入所有元素）。
- `open_board`: `{ id: "<board-id>" }` — 切换到指定已有白板。
- `add_items`: `{ items: [...] }` — 向当前白板批量追加元素（若未打开画板会自动新建）。
- `update_items`: `{ updates: [{ id: "ai_xxx", text?: "新文案", color?: "#dbeafe", x?: 300, y?: 200 }] }` — 局部更新指定元素。
- `delete_items`: `{ ids: ["ai_xxx"] }` — 删除指定元素。
