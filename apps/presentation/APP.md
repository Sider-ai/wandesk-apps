# Presentation (`presentation`) — APP.md

原生演示文稿（PPT）应用，支持在浏览器中实时创建与编辑 16:9 幻灯片，每一步修改均支持 `Ctrl+Z` 撤销，自动保存。

## 核心工作流
1. 查看当前演示文稿：调用 `get_presentation` 获取页数、配色主题与大纲。
2. 新建/补充幻灯片：调用 `add_slide`（支持 5 种内置专业版式：`title`、`content`、`columns`、`section`、`blank`）。
3. 局部精细编辑：先用 `read_slide` 读取某一页的对象 ID，再用 `set_text`、`add_table`、`add_shape`、`add_text`、`format_text`、`set_bounds`、`delete_objects` 修改。
4. 切换配色主题：调用 `apply_theme` 一键换色。
5. 若新建整套 PPT 时默认有第 1 页空白页，可在添加完新页后用 `delete_slides` 删除多余的空白页。

## 常用 Actions（通过 `desktop_app_call(app_id="presentation", action, args)` 调用）

### 读取与定位
- `get_presentation`: `{}` — 返回整套 PPT 的页数、主题、每页标题与文本大纲。
- `read_slide`: `{ slide: 1 }` — 读取指定页（1-based）的完整对象列表（含 `id`、坐标、文字、表格内容）。
- `find_text`: `{ query: "关键词", match_case?: false }` — 全局搜索文本。
- `select`: `{ slide: 1, ids?: ["id1"] }` — 切换并选中指定页/元素。

### 幻灯片管理
- `add_slide`:
  - `layout` (必填): `"title"` | `"content"` | `"columns"` | `"section"` | `"blank"`
  - `position` (可选, 1-based): 插入位置，默认在当前页之后
  - `title` (可选): 标题（可用 `\n` 换行）
  - `body` (可选): 正文或副标题（`\n` 分段，适合 `title` / `content` / `section`）
  - `kicker` (可选): 标题上方小标签，如 `"01 / OVERVIEW"`
  - `columns` (当 `layout: "columns"` 时必填): `[{ heading: "列标题", body: "列内容" }, ...]`（1~3 列）
  - `footer` (可选): 页脚文字
  - `notes` (可选): 演讲者备注
- `duplicate_slide`: `{ slide: 1, position?: 2 }`
- `move_slide`: `{ slide: 2, to: 1 }`
- `delete_slides`: `{ slides: [1] }`（至少保留 1 页）
- `set_notes`: `{ slide: 1, notes: "演讲稿..." }`
- `apply_theme`: `{ theme: "cobalt" | "slate" | "emerald" | "terracotta" | "midnight" | "plum" }`

### 元素级精细编辑
- `set_text`: `{ slide: 1, id: "obj_id", text: "新内容" }`
- `add_table`: `{ slide: 2, rows: [["指标", "Q1", "Q2"], ["营收", "120万", "185万"]], header_row?: true, x?: 0.8, y?: 1.8, w?: 11.7, h?: 3.6 }`
- `add_text`: `{ slide: 2, text: "说明文字", x: 1, y: 5.5, w: 6, h: 1 }`
- `add_shape`: `{ slide: 2, shape: "roundRect" | "rect" | "ellipse", text?: "节点", x: 1, y: 2, w: 3, h: 1.5 }`
- `format_text`: `{ slide: 1, ids: ["obj_id"], bold?: true, size?: 24, color?: "#1d4ed8", align?: "left" | "center" | "right" }`
- `replace_text`: `{ find: "旧词", replace: "新词" }`
- `delete_objects`: `{ slide: 1, ids: ["obj_id"] }`

## 示例：快速创建 3 页演示文稿
1. `add_slide` `{ layout: "title", position: 1, kicker: "WANDESK", title: "云桌面产品介绍", body: "浏览器即开即用 · 原生 AI 协同" }`
2. `add_slide` `{ layout: "columns", position: 2, kicker: "01 / CAPABILITIES", title: "核心能力", columns: [{ heading: "原生办公", body: "文档、表格、PPT、白板一站齐全" }, { heading: "AI 直连", body: "渐进披露 APP.md，实时操控引擎" }] }`
3. `add_slide` `{ layout: "content", position: 3, kicker: "02 / ROADMAP", title: "下一步计划", body: "开放更多应用能力\n支持多端无缝同步\n持续提升协作效率" }`
4. 如原有空白页被挤到第 4 页，调用 `delete_slides` `{ slides: [4] }`。
