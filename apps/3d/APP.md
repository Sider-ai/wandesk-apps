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
- Build the whole model in one script for a single undo step, then frame it. This example leaves the original objects in place.

```js
const result = await app.exec("run_script", {
  description: "Place a two-meter cube on the ground",
  code: "bpy.ops.mesh.primitive_cube_add({ size: 2, location: [3, 0, 1] });"
});
await app.exec("set_view", { view: "ISOMETRIC", shading: "SOLID", frame: "ALL" });
return result;
```
