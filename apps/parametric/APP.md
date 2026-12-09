# Parametric CAD (`parametric`)

Native parametric 3D solid CAD engine (SolidWorks / FreeCAD style) with sketches, geometric constraints, extrude/cut/fillet/pattern features, measurement, and mass properties. Control via `desktop_app_run(app_id="parametric", code)`.

## Exposed `app` API
- `app.app` / `app.host` / `app.ui`: CAD core, feature host, and viewport controller.
- `app.tool(name, args)`: Invoke parametric modeling tools.

## Golden Pattern
```js
const model = await app.tool('get_model');
await app.tool('set_view', { orientation: 'isometric', fit: true });
return model;
```

## Tool Reference (`await app.tool(name, args)`)
- `get_model`: `{}` — Inspect feature tree, variables, sketches, and bodies.
- `get_sketch`: `{ id: "..." }` — Inspect sketch entities and constraints.
- `create_sketch`: `{ plane: "front" | "top" | "right", ... }`
- `edit_sketch`: `{ id: "...", ... }`
- `edit_feature`: `{ ... }` — Create or edit extrude, cut, fillet, or pattern features.
- `delete_features`: `{ ids: [...] }`
- `set_variables`: `{ ... }` — Set global parametric variables.
- `measure`: `{ ... }` — Measure distance or angle between faces/edges/points.
- `mass_properties`: `{}` — Compute volume, surface area, and center of mass.
- `set_view`: `{ orientation?: "isometric" | "front" | "top" | "right", fit?: true }`
- `run_command`: `{ command: "..." }`
