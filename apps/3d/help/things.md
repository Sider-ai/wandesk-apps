# Things: every option

Used in `things` of `scene.build` and in `add` and `set` of `scene.edit`. Meters and degrees.

| Option | Meaning |
|---|---|
| `type` or `parts` | a ready-made thing, or your own shape (below) |
| `name` | unique; default the type. With `count` they are "Name 1", "Name 2"… |
| `size` | `[width, depth, height]`, or one number: the height, in proportion |
| `color`, `accent` | main and second material: a color, a material or both (`"fabric #48708c"`) |
| `levels` | number of boards of a shelf |
| `scale`, `vary` | factor; `vary: 0.2` makes copies differ in size (plants and rocks do by themselves) |
| `at` | `[x, y]`; with `on`, measured from the middle of what it stands on |
| `step` | with `at` and `count`: `[dx, dy]` from one copy to the next |
| `on`, `level` | on top of a thing, or on a board of it (1 = lowest) |
| `beside`, `side` | next to a thing: `front right back left`; without `side` where there is room |
| `around`, `radius`, `from`, `to` | in a circle around a thing, `[x, y]` or `"all"`; `from`/`to` limit the circle in degrees |
| `against`, `along` | at a wall of the room; `along` = meters from the middle of that wall |
| `scatter` | random places: `radius` or `[from, to]`, in the middle of the scene or with `around` |
| `gap` | free space it keeps around it; it is moved when there is less |
| `lift` | height above what it stands on, for something held up or on a wall |
| `exact: true` | stays at `at` even when it touches something |
| `turn`, `face` | degrees counterclockwise from above, or what its front points to |

Pictures, mirrors, windows and doors belong to a wall (`against`); a `pendant` hangs from the ceiling at `at`.

## Parts
```js
return await app.exec("scene.build", {
  name: "Garden well", ground: "flat", light: "day",
  things: [
    { name: "Well", at: [0, 0], parts: [
      { shape: "cylinder", size: [1.4, 1.4, 0.7], material: "stone" },
      { shape: "cylinder", size: [1.1, 1.1, 0.02], at: [0, 0, 0.7], material: "water" },
      { shape: "box", size: [0.1, 0.1, 1.9], at: [-0.6, 0, 0], material: "darkwood", repeat: { count: 2, step: [1.2, 0, 0] } },
      { shape: "bar", from: [-0.6, 0, 1.5], to: [0.6, 0, 1.5], width: 0.08, material: "wood" },
      { shape: "roof", size: [1.8, 1.3, 0.6], at: [0, 0, 1.9], material: "wood #7a3b2a" },
    ] },
    { name: "Stepping stone", count: 5, at: [0, -1.4], step: [0.1, -0.6], parts: [{ shape: "cylinder", size: [0.45, 0.45, 0.05], material: "stone", sides: 9 }] },
    { name: "Ring of flowers", around: "Well", from: 300, parts: [
      { shape: "sphere", size: [0.12, 0.12, 0.12], at: [0, 0, 0.25], material: "plastic #d9577a", repeat: { count: 6, ring: 0.2 } },
      { shape: "cylinder", size: [0.5, 0.5, 0.25], material: "ceramic" },
    ] },
  ],
});
```
Every part: `shape`, `size` `[width, depth, height]`, `at` (middle of the underside), `turn`, `tilt: [around x, around y]`, `material`, `repeat: { count, step: [x, y, z] }` or `{ count, ring: radius }`.

- `cylinder`: `taper` = top width as a share of the bottom; `sides` (fewer look faceted). `cushion` is a soft box, `dome` half a sphere, `roof` a gable with its ridge along the width.
- `bar`: `from`, `to`, `width`: legs, poles, branches. `sheet`: `points`, the corners in order: cloth, sails, leaves. `turned`: `profile: [[radius, height], …]` spun around the middle: vases, bottles, lamps.
- Model the front toward -y, so that `face` and `turn` work.

## Room, ground, light, camera
- `room`: `{ size: [width, depth], height: 2.7, floor: "wood", wall: "plaster", walls: ["back", "left"] }`. Its middle is `[0, 0]`.
- `ground`: `{ type: "hills", material: "snow", bumps: 0.3, hills: 3 }`: `bumps` = height of the unevenness where things stand, `hills` = height of the hills behind.
- `light`: `{ time: "morning", from: 290, high: 20, strength: 1.2 }`: side and height of the sun in degrees. Lamps, lanterns, candles and campfires give light by themselves.
- `camera` in `scene.build` and `scene.edit` takes the options of `scene.camera`.
