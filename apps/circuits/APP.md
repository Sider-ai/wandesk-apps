# Circuits (`circuits`)

Design schematics and check printed circuit boards with `app_run(app_id="circuits", code)`.

## Unified Command Registry

- L1 shortcuts include `app.overview()` for project-wide counts and document IDs, `await app.saveToCloud()`, `app.undo()` and `app.redo()`. History follows the active document. The controller remains available as `app.app`.
- L2 discovery via `app.commands()` returns `{total, groups: {group: [ids]}}`.
- Pass a group, comma-separated groups such as `"schematic,check"`, `"all"` or `"*"` for `{commands: [{id, group, summary, args}]}`. Keywords match IDs, groups, summaries and argument names.
- `await app.exec(id, args)` returns `{ok: true, id, ...result}`. Unknown IDs suggest nearby commands.
- Use `project.openDoc` with `{docId}` to switch documents. Run `check.erc` across sheets or `check.drc` on the active PCB.

## Constants & Direct-Build Reference (Zero-Probe)

- `project.create` requires no open project. It starts with Sheet1.sch (A4 landscape) and Board1.pcb (80 × 60 mm, two copper layers, 1.6 mm thick).
- Sheet coordinates start at bottom left, +X right and +Y up. Commands take mils (1 mil = 25,400 internal nm). Default grids are 100 mil for schematics and 0.25 mm for PCBs.
- Built-in resistor IDs are `res-0201`, `res-0402`, `res-0603`, `res-0805`, `res-1206`, `res-2512` and `res-axial` (10k). Capacitors include `cap-0603` (100nF) and `cap-0805` (1uF). Use `library.search` for more IDs.
- `schematic.place` assigns the next designator and returns pins in mils. Rotation is 0 (default), 90, 180 or 270 degrees. An unrotated res-0603 has pins at x ± 200 mil.
- In one run, create a project, place two resistors and join their facing pins.

```js
await app.exec('project.create', { name: 'Series pair' });
for (const x of [2000, 3000]) {
  await app.exec('schematic.place', { component: 'res-0603', x, y: 2000 });
}
await app.exec('schematic.wire', { points: [[2200, 2000], [2800, 2000]] });
return app.overview();
```
