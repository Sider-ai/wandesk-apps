# 3D 工作室（3d）

原生浏览器端 3D 建模与渲染引擎（Blender `bpy` 风格 API），支持在实时 3D 视口中建模、加修改器、配 PBR 材质与着色器节点、布灯光、调视角，脚本出错自动回滚，支持 `Ctrl+Z` 撤销。通过 `desktop_app_run(app_id="3d", code)` 直接操控。

## `app` 上有什么
- `app.app`：3D 工作室核心实例。
- `app.ui`：视口控制对象。
- `app.tool(name, args)`：调用 3D 原生建模工具（`get_scene`、`get_object`、`get_material`、`api_help`、`run_script`、`set_view`）。

## 常用写法
**不要手写 `.obj` / `.mtl` 文件！** 直接在一次 `desktop_app_run` 中查看场景、执行 `bpy` JS 脚本并调整视角：
```js
const script = `
const oldCube = D.objects['Cube'];
if (oldCube) D.objects.remove(oldCube, { do_unlink: true });
bpy.ops.mesh.primitive_torus_add({ location: [0, 0, 1], major_radius: 1.0, minor_radius: 0.35 });
const donut = C.active_object;
donut.name = 'Donut';
const mat = D.materials.new({ name: 'OrangeMat' });
mat.use_nodes = true;
const bsdf = mat.node_tree.nodes.get('Principled BSDF');
if (bsdf) {
  bsdf.inputs['Base Color'].default_value = [1.0, 0.45, 0.1, 1.0];
  bsdf.inputs['Roughness'].default_value = 0.25;
}
donut.data.materials.append(mat);
print('Created Donut');
`;
const r = await app.tool('run_script', { code: script, description: '创建甜甜圈与橙色材质', language: 'javascript' });
await app.tool('set_view', { view: 'ISOMETRIC', shading: 'MATERIAL', frame: 'ALL' });
return r;
```

## 工具清单（通过 `await app.tool(name, args)` 调用）
- `get_scene`: `{}` — 查看当前场景所有物体、灯光与相机。
- `get_object`: `{ name: "Cube" }` — 查看指定物体详细属性。
- `get_material`: `{ name: "Material" }` — 查看指定材质与节点参数。
- `api_help`: `{ topic: "bpy.ops.mesh" | "modifiers" | "node ShaderNodeBsdfPrincipled" | "data" | "mesh" | "topics" }`
- `run_script`: `{ code, description, language?: "javascript" | "python", dry_run?: false }`（优先用 `javascript`）。
- `set_view`: `{ view?: "ISOMETRIC" | "FRONT" | "TOP" | "CAMERA" | ..., shading?: "SOLID" | "MATERIAL" | "WIREFRAME" | "RENDERED", frame?: "ALL" | "SELECTED" | [...] }`
