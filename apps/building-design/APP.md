# Building Design (`building-design`) — APP.md

原生建筑信息模型（BIM）与平面建筑设计工具，支持楼层、墙体、房间面积统计、构件参数修改、视图切换与明细表。

## 常用 Actions（通过 `desktop_app_call(app_id="building-design", action, args)` 调用）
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
