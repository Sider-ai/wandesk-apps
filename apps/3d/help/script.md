# Scripts and viewport

For what the scene commands cannot do: modifiers, bevels, animation, node materials, editing meshes. The API follows Blender's `bpy`; details differ, so look things up with `api_help` when an error names them.

```js
await app.exec("run_script", {
  description: "Add a rounded crate",
  code: `
    bpy.ops.mesh.primitive_cube_add({ size: 1, location: [2, -1, 0.5] });
    const crate = C.active_object;
    crate.name = "Crate";
    const bevel = crate.modifiers.new("Bevel", "BEVEL");
    bevel.width = 0.05; bevel.segments = 3;
    const m = D.materials.new("Oak");
    m.use_nodes = true;
    m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = [0.4, 0.22, 0.1, 1];
    m.diffuse_color = [0.4, 0.22, 0.1, 1];
    crate.data.materials.append(m);`,
});
return await app.exec("scene.camera");
```
- `run_script` takes `{ code, description, language, dry_run }`; `language` is `javascript` (default) or `python` (slow to load). An error undoes the whole script; `dry_run: true` undoes it always.
- z is up, sizes in meters, `rotation_euler` in radians, colors linear 0 to 1. A new object is `C.active_object`.
- Keep meshes light: 12 to 24 `vertices` for cylinders, under about 50,000 vertices in all.
- `scene.check`, `scene.camera` and `file.export` work on scripted objects too.

```js
return await app.exec("api_help", { topic: "modifier BEVEL" }); // or "bpy.ops.mesh", "materials", "animation", "topics"
```

## Read and look
- `get_scene` lists all objects; `get_object` and `get_material` take `{ name }`.
- `set_view` changes what the user sees, `capture_view` returns a picture of the viewport. Both take `view` (`CURRENT FRONT BACK LEFT RIGHT TOP BOTTOM ISOMETRIC CAMERA`), `frame` (`ALL SELECTED NONE` or names) and `shading` (`SOLID MATERIAL RENDERED WIREFRAME`; `RENDERED` = with the scene's light).

```js
return await app.exec("capture_view", { view: "TOP", shading: "SOLID", frame: "ALL" }); // a plan, to check positions
```
- `edit.undo`, `edit.redo`, and `app.commands("all")` for the list of every command.
