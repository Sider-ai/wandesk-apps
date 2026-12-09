# 3D Studio (`3d`)

Native browser 3D modeling & rendering engine (Blender `bpy`-style API) supporting meshes, modifiers, PBR shader nodes, lighting, cameras, automatic script rollback on error, and `Ctrl+Z` undo. Control via `desktop_app_run(app_id="3d", code)`.

## Exposed `app` API
- `app.app` / `app.ui`: Core 3D Studio and viewport instances.
- `app.tool(name, args)`: Invoke native 3D tools (`get_scene`, `get_object`, `get_material`, `api_help`, `run_script`, `set_view`).

## Golden Pattern
**Never hand-write `.obj` / `.mtl` files.** Run a single `bpy` JS script and frame the camera:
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
const r = await app.tool('run_script', { code: script, description: 'Create glazed torus', language: 'javascript' });
await app.tool('set_view', { view: 'ISOMETRIC', shading: 'MATERIAL', frame: 'ALL' });
return r;
```

## Tool Reference (`await app.tool(name, args)`)
- `get_scene`: `{}` — List objects, lights, and cameras.
- `get_object`: `{ name: "Cube" }` — Inspect object transform and data.
- `get_material`: `{ name: "Material" }` — Inspect material shader nodes.
- `api_help`: `{ topic: "bpy.ops.mesh" | "modifiers" | "node ShaderNodeBsdfPrincipled" | "data" | "mesh" | "topics" }`
- `run_script`: `{ code, description, language?: "javascript" | "python", dry_run?: false }` (prefer `javascript`).
- `set_view`: `{ view?: "ISOMETRIC" | "FRONT" | "TOP" | "CAMERA", shading?: "SOLID" | "MATERIAL" | "WIREFRAME" | "RENDERED", frame?: "ALL" | "SELECTED" }`
