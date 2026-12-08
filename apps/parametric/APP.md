# 参数化 CAD（parametric）

原生参数化 3D CAD 实体建模引擎（SolidWorks / FreeCAD 风格），支持草图绘制、几何约束、拉伸/旋转/倒角特征、尺寸测量、质量属性计算与工程图。通过 `desktop_app_run(app_id="parametric", code)` 直接操控。

## `app` 上有什么
- `app.app` / `app.host` / `app.ui`：CAD 应用核心、特征宿主与视图控制。
- `app.tool(name, args)`：调用全部参数化建模工具。

## 常用写法
```js
const model = await app.tool('get_model');
await app.tool('set_view', { orientation: 'isometric', fit: true });
return model;
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `get_model`: `{}` — 获取当前零件特征树、变量、草图与实体概况。
- `get_sketch`: `{ id: "..." }` — 查看指定草图中的几何图元与约束。
- `create_sketch`: `{ plane: "front" | "top" | "right", ... }` — 在指定基准面上创建草图。
- `edit_sketch`: `{ id: "...", ... }` — 编辑草图几何与尺寸约束。
- `edit_feature`: `{ ... }` — 创建或修改拉伸/切除/圆角/阵列等 3D 特征。
- `delete_features`: `{ ids: [...] }` — 删除指定特征。
- `set_variables`: `{ ... }` — 设置全局参数变量。
- `measure`: `{ ... }` — 测量面/边/点之间的距离或角度。
- `mass_properties`: `{}` — 计算体积、表面积与质心。
- `set_view`: `{ orientation?: "isometric" | "front" | "top" | "right", fit?: true }` — 调整 3D 视角。
- `run_command`: `{ command: "..." }` — 执行保存/导出等应用命令。
