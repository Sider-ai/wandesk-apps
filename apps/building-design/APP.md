# 建筑设计（building-design）

原生建筑信息模型（BIM）与平面建筑设计工具，支持楼层、墙体、房间面积统计、构件参数修改、视图切换与明细表。通过 `desktop_app_run(app_id="building-design", code)` 直接操控。

## `app` 上有什么
- `app.app`：Building Design 核心实例。
- `app.doc` / `app.activeView`：当前建筑模型与活动视图。
- `app.tool(name, args)`：调用全部 BIM 建模与统计工具。

## 常用写法
```js
const summary = await app.tool('project_summary');
const areas = await app.tool('room_areas');
return { summary, areas };
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `project_summary`: `{}` — 获取建筑项目概况、楼层列表、构件统计与视图。
- `find_elements`: `{ category?: "Walls" | "Doors" | "Windows" | "Rooms", level?: "..." }` — 检索建筑构件。
- `room_areas`: `{}` — 统计所有房间面积与汇总。
- `get_element`: `{ id: "..." }` — 查看指定构件详细参数。
- `create_level`: `{ name: "Level 2", elevation: 3.6 }` — 新增楼层标高。
- `create_walls`: `{ walls: [{ start: [0, 0], end: [6, 0], height?: 3.0, thickness?: 0.2 }] }` — 批量创建墙体。
- `set_parameters`: `{ id: "...", parameters: { ... } }` — 修改构件参数。
- `open_view`: `{ view: "..." }` — 切换平面/立面/三维视图。
- `create_schedule`: `{ category: "..." }` — 生成构件明细表。
- `model_warnings`: `{}` — 检查模型冲突与警告。
