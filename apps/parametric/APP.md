# Parametric CAD (`parametric`)

Build and inspect solid parts with `app_run(app_id="parametric", code)`.

## Unified Command Registry

- L1 shortcuts include `app.overview()` for units and feature IDs, `await app.saveToCloud()`, `await app.undo()` and `await app.redo()`. The original tool dispatcher and `app.app`, `app.host` and `app.ui` remain available.
- L2 discovery via `app.commands()` returns `{total, groups: {group: [ids]}}`.
- Pass a group, comma-separated groups such as `"sketch,feature"`, `"all"` or `"*"` for `{commands: [{id, group, summary, args}]}`. Keywords match IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ok: true, id, ...result}`. Modeling tools report details in `content`. Failed operations throw and unknown IDs suggest nearby commands.
- Use `model.get_model` for the tree, `inspect.find_geometry` for face and edge names and `inspect.mass_properties` for physical properties.

## Constants & Direct-Build Reference (Zero-Probe)

- New parts default to MMGS (mm, g, s). CGS, MKS and IPS use cm, m and inches respectively. Angles use degrees. Length parameters also accept strings like `"5mm"` and expressions like `"=Width/2"`.
- Use exact sketch coordinates `[x,y]` or projected world points `[x,y,z]`. Planes are `front` (XY, +Z), `top` (XZ, +Y) and `right` (YZ, +X). The origin reference is `O`.
- Shape types include `point`, `line`, `centerline`, `polyline`, `rectangle`, `center_rectangle`, `circle`, `arc`, `polygon`, `slot` and `spline`.
- Append one of these suffixes to `feature.add_` — `extrude`, `revolve`, `fillet`, `chamfer`, `shell`, `hole`, `linear_pattern`, `circular_pattern`, `mirror`, `plane`, `loft`, `sweep`, `draft`.
- Extrude defaults to a blind boss along the normal. End conditions are `blind`, `mid_plane` and `through_all`. Set `cut: true` to remove material.
- In a blank MMGS part, name the sketch and reuse its name to build a 20 mm diameter disk in one run.

```js
await app.exec('sketch.create_sketch', {
  plane: 'front', name: 'Base', shapes: [{ type: 'circle', center: [0, 0], radius: 10 }]
});
await app.exec('feature.add_extrude', { sketch: 'Base', depth: 5 });
return await app.exec('view.set_view', { orientation: 'isometric', fit: true });
```
