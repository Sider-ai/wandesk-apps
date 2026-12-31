# Worked circuits

Each script builds a complete project. Change the parts, values and nets to suit; keep the shape.

## Values

- LED resistor: `R = (supply - Vf) / I`, with Vf 2.0 V red, 2.1 V green or yellow, 3.0 V blue or white, and I 2 to 10 mA.
- Transistor base: `R = (Vin - 0.7) / (10 * Ic / gain)`, about 1k for loads under 100 mA from 5 V.
- Divider: `Vout = Vin * R2 / (R1 + R2)`. RC corner: `f = 1 / (2 * pi * R * C)`.
- Non-inverting amplifier: `gain = 1 + Rf / Rg`. Inverting: `-Rf / Rin`.
- Crystal load capacitors: `C = 2 * (CL - 5 pF)`. Put 100nF at every supply pin of a chip.

## Transistor switch with a flyback diode

```js
await app.exec('project.create', { path: '/Documents/Buzzer switch.circuits' });
const sch = await app.exec('schematic.build', {
  parts: [
    { ref: 'J1', component: 'hdr-1x03', value: 'CTRL' },
    { ref: 'R1', component: 'res-0805', value: '1k' },
    { ref: 'R2', component: 'res-0805', value: '10k' },
    { ref: 'Q1', component: 'npn-to92' },
    { ref: 'BZ1', component: 'buzzer-12mm' },
    { ref: 'D1', component: 'diode-signal-sod123' },
    { ref: 'H1', component: 'mh-m3' }, { ref: 'H2', component: 'mh-m3' },
  ],
  nets: {
    '+5V': ['J1.1', 'BZ1.+', 'D1.K'],
    CTRL: ['J1.2', 'R1.1'],
    BASE: ['R1.2', 'R2.1', 'Q1.B'],
    COLL: ['Q1.C', 'BZ1.-', 'D1.A'],
    GND: ['J1.3', 'R2.2', 'Q1.E'],
  },
});
const pcb = await app.exec('board.build', { width: 45, height: 30, parts: { H1: [4, 4], H2: [41, 25], J1: [4, 16] } });
return { erc: sch.erc, unrouted: pcb.unrouted, drc: pcb.drc, ...(await app.exec('project.save')) };
```

## Single-supply amplifier

Gain 11: `1 + 100k / 10k`. R1 and R2 bias the input at half the supply.

```js
await app.exec('project.create', { path: '/Documents/Preamp.circuits' });
const sch = await app.exec('schematic.build', {
  parts: [
    { ref: 'J1', component: 'hdr-1x02', value: 'IN' },
    { ref: 'C1', component: 'cap-0603', value: '1uF' },
    { ref: 'R1', component: 'res-0603', value: '100k' },
    { ref: 'R2', component: 'res-0603', value: '100k' },
    { ref: 'U1', component: 'opamp-single-sot23-5', value: 'MCP6001' },
    { ref: 'R3', component: 'res-0603', value: '100k' },
    { ref: 'R4', component: 'res-0603', value: '10k' },
    { ref: 'C2', component: 'cap-0603', value: '10uF' },
    { ref: 'C3', component: 'cap-0603', value: '100nF' },
    { ref: 'J2', component: 'hdr-1x03', value: 'VCC GND OUT' },
  ],
  nets: {
    IN: ['J1.1', 'C1.1'],
    BIAS: ['C1.2', 'R1.2', 'R2.1', 'U1.+'],
    FB: ['U1.-', 'R3.1', 'R4.1'],
    ACGND: ['R4.2', 'C2.1'],
    OUT: ['U1.OUT', 'R3.2', 'J2.3'],
    VCC: ['R1.1', 'U1.V+', 'C3.1', 'J2.1'],
    GND: ['J1.2', 'R2.2', 'C2.2', 'U1.V-', 'C3.2', 'J2.2'],
  },
});
const pcb = await app.exec('board.build', {});
return { erc: sch.erc, unrouted: pcb.unrouted, drc: pcb.drc, ...(await app.exec('project.save')) };
```

Unused half of a dual op-amp: join `+INB` to GND and `-INB` to `OUTB`.

## Microcontroller board

```js
await app.exec('project.create', { path: '/Documents/Controller.circuits' });
const sch = await app.exec('schematic.build', {
  title: 'Controller',
  parts: [
    { ref: 'U1', component: 'mcu-atmega328p-tqfp32' },
    { ref: 'J1', component: 'hdr-2x03', value: 'ISP' },
    { ref: 'J2', component: 'tb-5.08-1x02', value: '5V' },
    { ref: 'J3', component: 'hdr-1x04', value: 'I2C' },
    { ref: 'Y1', component: 'xtal-hc49', value: '16MHz' },
    ...['C1', 'C2', 'C3'].map((ref) => ({ ref, component: 'cap-0603', value: '100nF' })),
    ...['C4', 'C5'].map((ref) => ({ ref, component: 'cap-0603', value: '22pF' })),
    { ref: 'R1', component: 'res-0603', value: '10k' },
    { ref: 'R2', component: 'res-0603', value: '1k' },
    { ref: 'D1', component: 'led-0603-red' },
    { ref: 'SW1', component: 'sw-tact-6x6-smd', value: 'RESET' },
  ],
  nets: {
    VCC: ['U1.VCC', 'U1.AVCC', 'C1.1', 'C2.1', 'R1.1', 'J1.2', 'J2.1', 'J3.1'],
    GND: ['U1.GND', 'C1.2', 'C2.2', 'C3.2', 'C4.2', 'C5.2', 'SW1.2', 'J1.6', 'J2.2', 'J3.2', 'D1.K'],
    AREF: ['U1.AREF', 'C3.1'],
    XT1: ['U1.XTAL1', 'Y1.1', 'C4.1'],
    XT2: ['U1.XTAL2', 'Y1.2', 'C5.1'],
    RESET: ['U1.RESET', 'R1.2', 'SW1.1', 'J1.5'],
    MISO: ['U1.MISO', 'J1.1'], MOSI: ['U1.MOSI', 'J1.4'], SCK: ['U1.SCK', 'J1.3', 'R2.1'],
    LED: ['R2.2', 'D1.A'],
    SDA: ['U1.SDA', 'J3.3'], SCL: ['U1.SCL', 'J3.4'],
  },
  noConnect: ['U1.*'],
});
const pcb = await app.exec('board.build', {});
return { erc: sch.erc, size: pcb.size, unrouted: pcb.unrouted, drc: pcb.drc, ...(await app.exec('project.save')) };
```

## Export

```js
const out = [];
for (const [path, type] of [['/Documents/Schematic.png', 'schematic'], ['/Documents/Board.png', 'board'], ['/Documents/Parts.csv', 'bom'], ['/Documents/Fabrication.zip', 'fabrication']]) {
  out.push((await app.exec('project.export', { path, type })).path);
}
return out;
```
