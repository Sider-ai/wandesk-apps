# 3D Studio (`3d`)

Use `app_run` with app ID `3d` to build and inspect a scene with the Blender-style bpy API.

## Unified Command Registry

- L1 shortcuts are `await app.overview()`, `await app.saveToCloud()`, `await app.undo()` and `await app.redo()`.
- L2 discovery via `app.commands()` returns `{ total, groups: { scene: [ids], ... } }`.
- Pass a group, comma-separated groups such as `"scene,view"`, `"all"` or `"*"` for `{ commands: [{ id, group, summary, args }] }`. Keywords match IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ ok: true, id, ...result }`. Unknown IDs raise an error with nearby IDs.
- Native access remains available through `app.app`, `app.ui`, `app.tools` and the legacy tool dispatcher.

## Constants & Direct-Build Reference (Zero-Probe)

- Coordinates are right-handed XYZ with Z up. One scene unit defaults to one meter. Use radians for bpy rotations. The UI displays degrees.
- The default render is 1920 x 1080 at 100%, 24 fps, frames 1 through 250.
- `get_scene` takes no arguments. `get_object` and `get_material` take `{ name }`. `api_help` takes `{ topic }`, for example `"bpy.ops.mesh"`.
- `run_script` takes `{ code, description, language, dry_run }`. Languages are `javascript` (default) and `python`. Set `dry_run: true` to roll back a test. Errors roll back the script.
- `set_view` and `capture_view` accept `CURRENT` (default), `FRONT`, `BACK`, `LEFT`, `RIGHT`, `TOP`, `BOTTOM`, `ISOMETRIC` or `CAMERA` for `view`. Use `ALL`, `SELECTED`, `NONE` or an array of names for `frame`.
- Shading options are `SOLID`, `MATERIAL` and `WIREFRAME`. Only `set_view` also advertises `RENDERED`.
- After `bpy.ops.mesh.primitive_*_add({...})` the new object is `C.active_object`. A cube with `size: 1` and `scale = [x, y, z]` is a box of exactly that size, centered on `location`.
- `capture_view` returns the picture itself. Return its result directly to see it: `return await app.exec("capture_view", { view: "ISOMETRIC", shading: "MATERIAL", frame: "ALL" })`. ISOMETRIC looks from the front right (+X, -Y), slightly above.
- Material: `const m = D.materials.new("Oak"); m.use_nodes = true; m.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = [r, g, b, 1]; m.diffuse_color = [r, g, b, 1]; ob.data.materials.append(m);`. Colors are linear 0..1; SOLID shading shows `diffuse_color`. Meshes, curves and text all take materials this way.

## Making a scene

1. Delete the default cube. Fix the overall size first (for a room: width x depth = the requested area), then place the large parts, then furniture, then a few details. Work out positions from those dimensions so nothing overlaps, floats or sticks through a wall, and leave walking space.
2. The user sees the scene from ISOMETRIC. For a room, build the floor, the back wall (+Y) and the left wall (-X) only. Leave out the ceiling and the front and right walls, unless asked for, because they hide everything inside. Do not add ground or streets around the model: they make it small in the frame.
3. Define small helpers (`box`, `cylinder`, `sphere`, `material`) and one function per repeated item (`chair(x, y, angle)`, `plant(x, y, size)`), then call them. Clear shapes with 5 to 10 matching materials look better than many tiny parts; 100 to 250 objects are plenty. Keep meshes light so the viewport stays fluid: 12 to 24 `vertices` for cylinders, `segments: 16, ring_count: 8` for spheres, few leaves per plant, under about 50,000 vertices in all. Use JavaScript; Python loads slowly and is much slower on many objects. `rotation_euler` always takes three radians, e.g. `[0, 0, angle]`.
4. Build in two or three scripts (shell, furniture, details), so the user sees it grow. The API is close to Blender: write the script first and look up `api_help` only for what an error names.
5. Finish with `set_view` (ISOMETRIC, MATERIAL, frame ALL), look once with `capture_view`, fix what is wrong, then `return await app.exec("file.save", { name: "Lakeside cafe" })`. It returns the saved path, which is all you need to report: no copies, exports or checks in the shell.

This example leaves the original objects in place.

```js
const result = await app.exec("run_script", {
  description: "Place a two-meter cube on the ground",
  code: "bpy.ops.mesh.primitive_cube_add({ size: 2, location: [3, 0, 1] });"
});
await app.exec("set_view", { view: "ISOMETRIC", shading: "SOLID", frame: "ALL" });
return result;
```
