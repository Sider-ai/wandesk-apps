# 演示文稿（presentation）

原生演示文稿（PPT）应用，支持在浏览器中实时创建与编辑 16:9 幻灯片，每一步修改均支持 `Ctrl+Z` 撤销，自动保存。通过 `desktop_app_run(app_id="presentation", code)` 直接操控。

## `app` 上有什么
- `app.pres`：当前活的演示文稿模型（幻灯片列表请通过 `app.slides` 或 `app.P.getSlides(app.pres)` 获取，**不要**访问 `app.pres.slides`）。
- `app.slides`：当前所有幻灯片数组（等同 `app.P.getSlides(app.pres)`）。
- `app.env`：编辑器运行时上下文。
- `app.P` / `app.THEMES`：模型辅助函数与内置主题定义。
- `app.overview()`：返回文件名、云盘路径、保存状态、页数、当前页索引、主题与大纲快照。
- `app.saveToCloud(nameOrPath?)`（别名 `app.save`）：静默命名并直接保存 `.pptx` 到用户云盘（不弹保存框；传文件名如 `"Q1复盘汇报"` 会存到默认演示文稿目录，也可传完整路径）。**新建或改完 PPT 后务必调用一次，防止关窗丢稿。**
- `app.tool(name, args)`：调用全部 23 个原生幻灯片工具（支持 `save_cloud`）。

## 常用写法
```js
// 一次创建整套 3 页幻灯片并切换主题
await app.tool('apply_theme', { theme: 'cobalt' });
await app.tool('add_slide', { layout: 'title', position: 1, kicker: 'WANDESK', title: '产品介绍', body: '浏览器即开即用' });
await app.tool('add_slide', { layout: 'columns', position: 2, title: '核心能力', columns: [{ heading: '原生办公', body: '文档/表格/PPT/白板' }, { heading: 'AI 代码直连', body: '一段代码完成整件事' }] });
await app.tool('add_slide', { layout: 'content', position: 3, title: '下一步', body: '持续迭代\n开放生态' });
if (app.slides.length > 3) await app.tool('delete_slides', { slides: [4] });
await app.saveToCloud('产品介绍');
return app.overview();
```

## 工具清单（通过 `await app.tool(name, args)` 调用）

### 读取与定位
- `get_presentation`: `{}` — 返回整套 PPT 的页数、主题、每页标题与文本大纲。
- `read_slide`: `{ slide: 1 }` — 读取指定页（1-based）的完整对象列表（含 `id`、坐标、文字、表格内容）。
- `find_text`: `{ query: "关键词", match_case?: false }`
- `select`: `{ slide: 1, ids?: ["id1"] }`

### 幻灯片管理
- `add_slide`: `{ layout: "title" | "content" | "columns" | "section" | "blank", position?, title?, body?, kicker?, columns?, footer?, notes? }`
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
