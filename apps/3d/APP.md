# 3D Studio (`3d`) — APP.md

原生浏览器端 3D 建模与渲染引擎（Blender `bpy` 风格 API），支持直接在实时 3D 视口中建模、加修改器、配 PBR 材质与着色器节点、布灯光、调视角，脚本出错自动事务回滚，每步支持 `Ctrl+Z` 撤销。

## 核心工作流
1. **不要手写 `.obj` / `.mtl` 文件！** 直接通过 `desktop_app_call(app_id="3d", ...)` 操控 3D 引擎实时构建场景。
2. 先用 `get_scene` 查看当前场景已有什么物体（默认通常有一个 `Cube`、`Light`、`Camera`）。
3. 建模/改材质/布光统一用 `run_script`（默认 `language: "javascript"`，毫秒级执行，**不要用 python** 除非用户明确要求）。
4. 不确定某个 `bpy` 算子或节点参数时，先调 `api_help` 查询，不要瞎猜。
5. 建模完成后调用 `set_view`（如 `{ view: "ISOMETRIC", shading: "MATERIAL", frame: "ALL" }`）把用户的 3D 视口切到最佳材质展示视角。

## 常用 Actions（通过 `desktop_app_call(app_id="3d", action, args)` 调用）

- `get_scene`: `{}` — 查看当前场景所有物体、位置、尺寸、灯光与相机。
- `get_object`: `{ name: "Cube" }` — 查看指定物体的详细属性（网格、变换、修改器、材质）。
- `get_material`: `{ name: "Material" }` — 查看指定材质和着色器节点参数。
- `api_help`: `{ topic: "bpy.ops.mesh" | "modifiers" | "node ShaderNodeBsdfPrincipled" | "data" | "mesh" | "topics" }` — 查询内置 `bpy` 脚本 API 文档。
- `run_script`:
  - `code` (必填): JavaScript 脚本（全局自带 `bpy`、`D = bpy.data`、`C = bpy.context`、`print()`）。
  - `description` (必填): 简短中文说明，如 `"创建甜甜圈与橙色材质"`。
  - `language` (可选): `"javascript"`（默认，推荐）| `"python"`。
  - `dry_run` (可选): `true` 仅试运行并回滚。
- `set_view`:
  - `view`: `"ISOMETRIC"` | `"FRONT"` | `"BACK"` | `"LEFT"` | `"RIGHT"` | `"TOP"` | `"BOTTOM"` | `"CAMERA"` | `"CURRENT"`
  - `shading`: `"SOLID"` | `"MATERIAL"` | `"WIREFRAME"` | `"RENDERED"`
  - `frame`: `"ALL"` | `"SELECTED"` | `"NONE"` | `["ObjName1", "ObjName2"]`

## JavaScript `bpy` 常用示例
```js
// 清理默认立方体
const oldCube = D.objects['Cube'];
if (oldCube) D.objects.remove(oldCube, { do_unlink: true });

// 创建圆环（甜甜圈）
bpy.ops.mesh.primitive_torus_add({ location: [0, 0, 1], major_radius: 1.0, minor_radius: 0.35 });
const donut = C.active_object;
donut.name = 'Donut';

// 创建橙色 PBR 材质并赋给模型
const mat = D.materials.new({ name: 'OrangeMat' });
mat.use_nodes = true;
const bsdf = mat.node_tree.nodes.get('Principled BSDF');
if (bsdf) {
  bsdf.inputs['Base Color'].default_value = [1.0, 0.45, 0.1, 1.0];
  bsdf.inputs['Roughness'].default_value = 0.25;
}
donut.data.materials.append(mat);
print('Created Donut with OrangeMat');
```
