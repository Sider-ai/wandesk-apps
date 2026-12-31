# Circuits (`circuits`)

Draw schematics and lay out printed circuit boards with `app_run(app_id="circuits", code)`. You give parts and a netlist; the app chooses positions, draws the wires, places and routes the board, and runs the checks. Do not work out coordinates or read the app's code.
There is **no simulation**: the app checks connections (ERC) and board rules (DRC), it does not compute voltages or waveforms. Calculate values with formulas and say so.

## The whole job in one script
```js
await app.exec('project.create', { path: '/Documents/Desk supply.circuits' });
const sch = await app.exec('schematic.build', {
  title: '5 V to 3.3 V supply',
  parts: [
    { ref: 'J1', component: 'tb-5.08-1x02', value: '5V IN' }, { ref: 'C1', component: 'cap-0805', value: '10uF' },
    { ref: 'U1', component: 'reg-ldo-1117-sot223', value: 'AMS1117-3.3' }, { ref: 'C2', component: 'cap-0805', value: '22uF' },
    { ref: 'R1', component: 'res-0603', value: '1k' }, { ref: 'D1', component: 'led-0603-green', value: 'Green' },
    { ref: 'J2', component: 'hdr-1x02', value: '3V3 OUT' },
  ],
  nets: {
    '+5V': ['J1.1', 'C1.1', 'U1.VIN'], '+3V3': ['U1.VOUT', 'C2.1', 'R1.1', 'J2.1'],
    LED: ['R1.2', 'D1.A'], GND: ['J1.2', 'C1.2', 'U1.GND', 'C2.2', 'D1.K', 'J2.2'],
  },
});
const pcb = await app.exec('board.build', { width: 40, height: 30, wide: { '+5V': 0.8, '+3V3': 0.8 } });
const { path } = await app.exec('project.save');
return { erc: sch.erc, size: pcb.size, unrouted: pcb.unrouted, drc: pcb.drc, path };
// { erc: { errors: 0, warnings: 0, messages: [] }, size: [40, 30], unrouted: {}, drc: { errors: 0, ... }, path: '/Documents/Desk supply.circuits' }
```

Finished when ERC and DRC show 0 errors and `unrouted` is `{}`. Look once with `app_screenshot` (the last built document is in front; `project.openDoc` with an id from `app.overview()` switches). Skip `board.build` when only a schematic is wanted.

## Schematic
- `schematic.build { parts, nets, noConnect?, title?, replace? }` returns `{ parts: { R1: [x, y, rot] }, erc }`.
  - `nets` maps each net name to its pins, `"REF.pin"`, by number (`J1.2`) or name (`U1.VCC`, `D1.A`, `Q1.B`, `U1.+`). A name several pins share, such as `U1.GND`, takes all of them. List every pin of a net in one entry; a pin can be in only one net.
  - Names such as GND, VCC, +5V, 3V3, VIN, VBAT become power symbols. Other nets get wires and a label.
  - Leave out `x`, `y` and `rot`: parts are arranged from the first connector, left to right. To place one yourself use mils on a 100 grid (A4 is 11700 x 8300, origin bottom left, y up), at least 1000 between parts.
  - `noConnect: ['U1.5', 'U2.*']` marks pins left open on purpose; `U2.*` means every pin of U2 in no net. An open input or power pin is an ERC error, any other open pin a warning.
  - Without `replace: true` it adds to the sheet, and `nets` may name parts already there.
- `schematic.set { ref: 'R1', value: '470' }` changes a value, `newRef` the designator.
- `schematic.connect { net: 'LED', pins: ['R1.2', 'D1.A'] }` joins pins later.
- To remove or rewire parts, edit what `schematic.read` returns and build it again. Positions and the board stay.

```js
const s = await app.exec('schematic.read');            // { parts, nets, noConnect }
s.parts.find((p) => p.ref === 'R1').value = '470';
s.parts = s.parts.filter((p) => p.ref !== 'C2');
for (const net in s.nets) s.nets[net] = s.nets[net].filter((pin) => !pin.startsWith('C2.'));
const r = await app.exec('schematic.build', { ...s, replace: true });
return [r.erc, await app.exec('board.build', {})];
```

## Board
`board.build` updates the board from the schematic, places, routes on two layers, pours ground on both sides and runs DRC. Everything is optional, in mm from the bottom left corner of the board:

- `width`, `height`: leave out for a size that fits the parts.
- `parts: { J1: [5, 12, 90], H1: [4, 4], U2: [20, 10, 0, 'bottom'] }`: centre, rotation, side. Give only the positions that matter (connectors at an edge, holes in corners).
- Parts already on the board stay where they are; `rearrange: true` places all others again.
- `wide: { VIN: 1 }` track width per net; `rules: { trackWidth: 0.25, clearance: 0.2 }`; `ground: false` for no pours.
- It returns `{ size, parts, unrouted, tracks, vias, drc }`. If a net is unrouted, use a larger board, `rearrange: true`, or a smaller `trackWidth` and `clearance` (0.2 and 0.15). Call it again after every schematic change.

## Common parts
| Component | Pins | Component | Pins |
|---|---|---|---|
| `res-0603`, `res-0805`, `res-axial` | 1, 2 | `hdr-1x02` ... `hdr-1x10`, `hdr-2x03` | 1, 2, 3 ... |
| `cap-0603`, `cap-0805`, `cap-1206` | 1, 2 | `tb-5.08-1x02`, `tb-5.08-1x03` | 1, 2, 3 |
| `cap-elec-rad-6.3x11` | +, - | `sw-tact-6x6-tht`, `sw-spst-hdr` | 1, 2 |
| `led-0603-red`, `led-5mm-red` | A, K | `pot-trimmer` | 1, 3, W |
| `diode-signal-sod123`, `diode-rect-axial` | A, K | `reg-7805-to220` | VIN, GND, VOUT |
| `npn-sot23`, `npn-to92` | B, C, E | `opamp-single-sot23-5` | +, -, OUT, V+, V- |
| `nmos-sot23`, `nmos-to220` | G, D, S | `opamp-dual-dip8` | +INA, -INA, OUTA, +INB, -INB, OUTB, V+, V- |

`library.search { query: 'regulator' }` returns `{ id, value, pins, sizeMm }`. A chip that is not built in: use a header with the same number of pins and name it in `value`, and tell the user.

## Files
- `project.create { path }` saves and closes the open project first. `project.open { path }`, `project.save { path? }` (a new path saves there from now on; `app.saveToCloud(path?)` is the same). Projects end in `.circuits`. Changes are also saved automatically.
- `project.export { path, type? }` writes a file: `.png` or `.svg` with `type: 'schematic'` (default) or `'board'`; `.csv` with `'bom'` (default) or `'pick-place'`; `.net`; `.zip` with `'fabrication'` (default: Gerber, drill, BOM) or `'gerber'`.
- Errors name the fix, for example `U1 (npn-sot23) has no pin "X". Pins: 1 (B), 3 (C), 2 (E)`.
- `check.erc` (positions in mils) and `check.drc` (mm) run the checks again. `app.undo()` works per document. `app.commands('all')` lists every command.

## Topics (`app_help("circuits", topic)`)
- [Worked circuits](help/examples.md) (`examples`) Transistor switch, amplifier and microcontroller boards to adapt, with value formulas.
- [Component list](help/parts.md) (`parts`) Every built-in component with pins and size.
