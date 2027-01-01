# 3D Studio (`3d`)

Build, check, picture and export 3D scenes. Everything runs through `app_run`, where `app` is ready to use. Describe the whole scene in one call: where things are, what they face, what they stand on. Coordinates, ground height, spacing, light and camera are worked out for you. Do not write modeling scripts for things these commands can make.

Units are meters. `[x, y]`: the viewer stands in front, so +x is right and +y is away from the viewer; z is up. Directions in degrees: 0 front (toward the viewer), 90 right, 180 back, 270 left.

## Build a scene in one call
```js
return await app.exec("scene.build", {
  name: "Cafe terrace", ground: "flat", light: "morning",
  things: [
    { type: "round-table", name: "Table", at: [0, 0] },
    { type: "chair", name: "Chair", count: 3, around: "Table" },          // seats turn to what they stand around
    { type: "mug", on: "Table" }, { type: "vase", on: "Table" },          // share the top without touching
    { type: "bench", name: "Bench", at: [-3, 1.5], face: "Table" },
    { type: "streetlamp", beside: "Bench", side: "left" },
    { type: "person", name: "Waiter", at: [1.9, 0.6], face: "Table", color: "#35556b" },
    { type: "tree", name: "Tree", count: 4, around: "all" },              // behind and beside everything, clear of it
  ],
});
```
It starts a new scene (the open one is saved first), saves it and returns `{ path, things, moved, problems }` with the picture. `things` says where each one ended up, what it faces and how much of it is visible; `moved` what was shifted to keep things apart. Look at the picture, fix `problems` with one `scene.edit`, and finish: the scene is already saved. A mistake throws, naming the field, and nothing is changed.

- **Place** each thing in one way: `at: [x, y]`; `on: "Table"` (`level: 2` = second board of a shelf from below); `beside: "Bench"` with `side`; `around: "Table"`, `"all"` or `[x, y]` (`radius`, `from`, `to` in degrees); `scatter: 6` (within 6 m) or `[3, 6]` (between); in a room `against: "back" | "left" | "right"`.
- **Turn**: `face: "Table"`, `"viewer"` or `[x, y]`; or `turn: 90`. Without it seats face what they stand around or beside, everything else faces the viewer.
- **Look**: `size: [width, depth, height]` or one number (height); `color: "#b5573c"`, a material (`"marble"`) or both (`"wood #5b3a22"`); `count`; `gap` (free space to keep, in meters).
- `ground`: `"flat"`, `"hills"`, `"studio"` (plain backdrop), or `{ type, material, bumps, hills }`. Things always stand on it. `light`: `morning day dusk night indoor studio`.
- Ready-made `type`s: tent campfire pine tree palm bush grass flower rock log firewood fence bench streetlamp house car chair folding-chair stool armchair sofa table coffee-table round-table desk bed shelf cabinet wardrobe nightstand counter pedestal podium lantern table-lamp floor-lamp pendant plant vase picture mirror window door rug books tv laptop mug plate bowl bottle jar box bag candle backpack person. Sizes and materials: `scene.catalog`.
- Anything else: give `parts` instead of `type` (below). All options: `app_help("3d", "things")` (help/things.md).

## Rooms, displays, your own shapes
A room shows its floor, back and left wall; the camera looks in from the front right.

```js
return await app.exec("scene.build", {
  name: "Study", room: { size: [4, 3.2], floor: "wood", wall: "plaster #c9d3cf" },
  things: [
    { type: "desk", name: "Desk", against: "back", along: 0.3 },           // along = meters from the wall's middle
    { type: "chair", beside: "Desk", side: "front" },
    { type: "laptop", on: "Desk" }, { type: "table-lamp", on: "Desk" },
    { type: "shelf", name: "Shelf", against: "left", levels: 5 },
    { type: "books", count: 2, on: "Shelf", level: 3 },
    { type: "rug", size: [2, 1.3, 0.02], at: [0.3, -0.5], color: "#a8583f" },
    { type: "plant", at: [1.6, -0.9] },
  ],
});
```

```js
return await app.exec("scene.build", {
  name: "Perfume display", ground: "studio", light: "studio", camera: { look: "front", ratio: "4:5" },
  things: [
    { type: "podium", name: "Stand", size: [1.6, 0.7, 0.3], at: [0, 0] },
    { name: "Perfume", count: 3, on: "Stand", parts: [                     // one thing made of parts, standing on z = 0
      { shape: "box", size: [0.16, 0.08, 0.2], material: "glass #d99a5b" },
      { shape: "cylinder", size: [0.06, 0.06, 0.08], at: [0, 0, 0.2], material: "gold" },
    ] },
  ],
});
```
`at` of a part is the middle of its underside. Shapes: box cylinder cone sphere cushion dome torus roof bar sheet turned; `repeat` copies a part in a row or a ring.

## Change the open scene
```js
return await app.exec("scene.edit", {
  add: [{ type: "candle", on: "Stand" }],
  set: [{ name: "Perfume 2", scale: 1.3 }, { name: "Stand", color: "marble" }], // only what changes; what stands on or around a thing moves along
  remove: ["Perfume 3"],
  light: "dusk",
});
```
Names are the ones in `things`; `count: 3` makes "Perfume 1" to "Perfume 3". The camera is fitted again, unless the user moved it. It is one undo step (`await app.undo()`).

## Check and frame
```js
return await app.exec("scene.check");
```
Returns `things`, `problems` and the picture. It finds what is out of the picture or cut off, hidden, floating, sunk, running into something, too close, a seat with its back to the table, or without a material. It also works on scenes that were opened or scripted.

```js
return await app.exec("scene.camera", { look: "front-left", high: 20, ratio: "9:16" });
```
Everything, or only the names in `include`, ends up wholly in the picture with a margin, in any format. `look`: `auto` or a side; also `margin` (0.05), `lens` (35), `size: [width, height]`.

## Files
```js
const saved = await app.exec("file.save", { name: "Perfume display final" });   // renames the scene's file; or { path: "/Documents/display.blend" }
const shot = await app.exec("file.export", { path: "/Pictures/display.png", size: [1200, 1500] });
const model = await app.exec("file.export", { path: "/Documents/display.glb" });
const opened = await app.exec("file.open", { path: "/Documents/display.glb" });  // .blend .glb .obj .stl .fbx …; add: true keeps the open scene
return { saved, shot, model, opened };
```
- Export by ending: `.png .jpg .webp` (what the camera sees), `.glb .gltf .obj .stl .fbx .ply .usdz`, `.blend` (a copy).
- An existing file is an error unless you pass `overwrite: true`; do that only if the user wants it replaced.
- Opening never changes the file: later changes go to a copy in this app's folder until `file.save` with a `path`.

## Anything else
Detailed modeling, modifiers, animation and materials by script, and views of the viewport: `app_help("3d", "script")` (help/script.md).
