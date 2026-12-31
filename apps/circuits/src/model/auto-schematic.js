// Builds a sheet from parts and a netlist: chooses positions, then joins pins
// by name with routed wires, power ports, or net labels where a wire will not fit.

import { mil } from '../core/units.js';
import { placeSymbol, partTransform } from './place.js';
import { schBounds, symbolBox, textBox, SCH_TEXT } from './sch.js';
import { sheetExtents } from './project.js';

const G = mil(100);
const GROUND = /^(a|d|p|s)?gnd\d*$|^vss\w*$|^0v$/i;
const SUPPLY = /^[+-]?\d+(\.\d+)?v\d*(_\w+)?$|^v(cc|dd|in|bat|batt|bus|ee|out|sys|motor|led)\w*$|^avcc$|^avdd$|^\+\w+$/i;
const ANONYMOUS = /^(n|net)?[$_]?\d+$/i;
const isGround = (net) => GROUND.test(net);
const isPower = (net) => isGround(net) || SUPPLY.test(net);

const key = (x, y) => `${x},${y}`;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const outward = (pin) => (((pin.rot + 180) / 90) % 4 + 4) % 4;
const overlaps = (a, b, gap = 0) => a.minX < b.maxX + gap && a.maxX > b.minX - gap && a.minY < b.maxY + gap && a.maxY > b.minY - gap;

const pinLabel = (p) => (p.name && p.name !== p.num ? `${p.num} (${p.name})` : p.num);
const plain = (s) => String(s).replace(/^~/, '').toLowerCase();
const ALIASES = { anode: 'a', cathode: 'k', base: 'b', collector: 'c', emitter: 'e', gate: 'g', drain: 'd', source: 's', wiper: 'w', plus: '+', minus: '-', in: 'vin', out: 'vout' };

/** Pin numbers of a component for a number or a name; a shared name (GND) gives every such pin. */
export function findPins(def, wanted) {
  const pins = def.symbol.pins, name = plain(wanted);
  const byNum = pins.filter((p) => p.num === String(wanted));
  if (byNum.length) return byNum.map((p) => p.num);
  const names = (p) => [plain(p.name), ...plain(p.name).split('/').map(plain)];
  for (const n of [name, ALIASES[name]]) {
    const hits = n ? pins.filter((p) => names(p).includes(n)) : [];
    if (hits.length) return hits.map((p) => p.num);
  }
  return [];
}

export const describePins = (def) => def.symbol.pins.map(pinLabel).join(', ');

/** Turns "R1.2" or "D1.A" into [{ part, num }]; throws with the pins that exist. */
export function resolvePins(ref, parts, lib) {
  const at = String(ref).indexOf('.');
  const part = at > 0 && parts.find((p) => p.designator === ref.slice(0, at));
  if (!part) throw new Error(`Unknown pin "${ref}". Write it as "R1.2" or "D1.A". Parts: ${parts.map((p) => p.designator).join(', ') || 'none'}`);
  const def = lib[part.comp];
  const nums = findPins(def, ref.slice(at + 1));
  if (!nums.length) throw new Error(`${part.designator} (${part.comp}) has no pin "${ref.slice(at + 1)}". Pins: ${describePins(def)}`);
  return nums.map((num) => ({ part, num }));
}

// ---------------------------------------------------------------- placement

/** Ground down, supply up, otherwise lying along the signal. */
function naturalRotation(def, netOf) {
  const pins = def.symbol.pins;
  if (pins.length !== 2 || pins.some((p) => p.y !== 0)) return 0;
  const left = pins.find((p) => p.x < 0), right = pins.find((p) => p.x > 0);
  if (!left || !right) return 0;
  const a = netOf(left.num) || '', b = netOf(right.num) || '';
  if (isGround(a) || (isPower(b) && !isGround(b))) return 90;
  if (isGround(b) || isPower(a)) return 270;
  return 0;
}

/**
 * Positions the parts without x and y: columns follow the signal from the
 * connectors, and each part lines up with the pin that feeds it.
 * netOf(part, num) names the net of a pin. Mutates the parts; returns the sheet size needed.
 */
export function arrangeParts(parts, placed, lib, netOf, sheet) {
  for (const p of parts) if (p.rot === undefined) p.rot = naturalRotation(lib[p.comp], (num) => netOf(p, num));
  const todo = parts.filter((p) => p.x === undefined);
  if (!todo.length) return sheet;
  const members = new Map();
  const all = [...placed, ...parts];
  for (const p of all) for (const pin of lib[p.comp].symbol.pins) {
    const net = netOf(p, pin.num);
    if (!net || isPower(net)) continue;
    if (!members.has(net)) members.set(net, []);
    members.get(net).push({ p, num: pin.num });
  }
  const neighbours = (p) => lib[p.comp].symbol.pins.flatMap((pin) => (members.get(netOf(p, pin.num)) || []).filter((m) => m.p !== p).map((m) => ({ ...m, own: pin.num })));
  // Breadth first from connectors and batteries gives the column of each part.
  const column = new Map();
  const start = [...todo].sort((a, b) => Number(/^(J|BT)\d/.test(b.designator)) - Number(/^(J|BT)\d/.test(a.designator)));
  const visit = (seed) => {
    const queue = [seed];
    column.set(seed, column.get(seed) ?? 0);
    while (queue.length) {
      const p = queue.shift();
      for (const n of neighbours(p)) if (!column.has(n.p) && todo.includes(n.p)) { column.set(n.p, column.get(p) + 1); queue.push(n.p); }
    }
  };
  const linked = start.filter((p) => neighbours(p).length);
  for (const p of linked) if (!column.has(p)) visit(p);
  const loose = start.filter((p) => !neighbours(p).length);
  // A connector that starts the signal turns its pins towards the rest.
  for (const p of todo) if (column.get(p) === 0 && !p.rot && lib[p.comp].symbol.pins.every((v) => v.x < 0)) p.mirror = true;

  /** A part with the power ports that will stand on its pins. */
  const outline = (p) => {
    const b = schBounds(p, lib);
    for (const pin of placeSymbol(lib[p.comp], p).pins) {
      const net = netOf(p, pin.num);
      if (!net || !isPower(net)) continue;
      const [dx, dy] = DIRS[outward(pin)], up = isGround(net) ? -1 : 1;
      b.minY = Math.min(b.minY, pin.y + dy * 4 * G, pin.y + (dy ? 0 : up * 4 * G));
      b.maxY = Math.max(b.maxY, pin.y + dy * 4 * G, pin.y + (dy ? 0 : up * 4 * G));
      b.minX = Math.min(b.minX, pin.x + dx * 3 * G);
      b.maxX = Math.max(b.maxX, pin.x + dx * 3 * G);
    }
    return b;
  };
  const boxes = placed.map(outline);
  const left = placed.length ? Math.ceil(Math.max(...boxes.map((b) => b.maxX)) / G) * G + 6 * G : 10 * G;
  const mid = 45 * G;
  const put = (p, x, y) => {
    // Nearest free height to the wanted one.
    for (let i = 0; i < 400; i++) {
      const at = y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * G;
      const box = outline({ ...p, x, y: at });
      if (boxes.some((b) => overlaps(box, b, 2 * G))) continue;
      p.x = x; p.y = at;
      boxes.push(box);
      return;
    }
  };
  let x = left;
  const width = (p) => { const b = outline({ ...p, x: 0, y: 0 }); return [Math.ceil(-b.minX / G) * G, Math.ceil(b.maxX / G) * G]; };
  for (let c = 0; c <= Math.max(-1, ...column.values()); c++) {
    const col = todo.filter((p) => column.get(p) === c);
    if (!col.length) continue;
    const w = col.map(width), before = Math.max(...w.map((v) => v[0])), after = Math.max(...w.map((v) => v[1]));
    x += before;
    for (const p of col) {
      let y = mid;
      for (const n of neighbours(p)) {
        if (n.p.x === undefined) continue;
        const their = placeSymbol(lib[n.p.comp], n.p).pins.find((v) => v.num === n.num);
        const own = placeSymbol(lib[p.comp], { ...p, x: 0, y: 0 }).pins.find((v) => v.num === n.own);
        y = their.y - own.y;
        break;
      }
      put(p, x, y);
    }
    x += after + 6 * G;
  }
  // Parts that only touch the supply (decoupling, power input) go in a row underneath.
  if (loose.length) {
    let lx = left;
    const heights = loose.map((p) => outline({ ...p, x: 0, y: 0 }));
    const floor = boxes.length ? Math.min(...boxes.map((b) => b.minY)) : mid;
    const y = Math.floor((floor - 3 * G - Math.max(...heights.map((b) => b.maxY))) / G) * G;
    for (const p of loose) {
      const [before, after] = width(p);
      lx += before;
      p.x = lx; p.y = y;
      boxes.push(outline(p));
      lx += after + 4 * G;
    }
  }
  // Centre the new drawing on the smallest sheet that holds it, clear of the title block.
  const all4 = boxes.reduce((a, b) => ({ minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) }));
  const needW = all4.maxX - all4.minX + 16 * G, needH = all4.maxY - all4.minY + 26 * G;
  const fits = (e) => (placed.length ? e.maxX >= all4.maxX + 6 * G && e.maxY >= all4.maxY + 6 * G : e.maxX >= needW && e.maxY >= needH);
  const size = [sheet.size, 'A4', 'A3', 'A2', 'A1', 'A0'].find((s) => { return fits(sheetExtents({ ...sheet, size: s })); }) || 'A0';
  if (!placed.length && todo.length === parts.length) {
    const e = sheetExtents({ ...sheet, size });
    const dx = Math.round((e.maxX / 2 - (all4.minX + all4.maxX) / 2) / G) * G, dy = Math.round((e.maxY / 2 + 5 * G - (all4.minY + all4.maxY) / 2) / G) * G;
    for (const p of todo) { p.x += dx; p.y += dy; }
  }
  return { ...sheet, size };
}

// ---------------------------------------------------------------- wiring

/** Orthogonal wire router on the 100 mil grid that knows what is already drawn. */
export class Wirer {
  /** objects: the sheet's content. netOfPin(partId, num) and netOfWire(id) name existing nets. */
  constructor(objects, lib, { netOfPin, netOfWire, sheet }) {
    this.lib = lib;
    this.pins = new Map();    // cell -> net of the pin there ('' when unconnected)
    this.body = new Set();    // cells covered by symbols
    this.nodes = new Map();   // cell -> net of a wire corner, end, label or port there
    this.runs = [new Map(), new Map()]; // cells crossed by horizontal / vertical wires -> net
    this.boxes = [];          // text and port outlines
    this.exits = new Map();   // first cell outside each pin -> pin cell
    this.out = [];
    const e = sheetExtents(sheet);
    this.limit = [Math.floor(e.maxX / G) - 3, Math.floor(e.maxY / G) - 3];
    for (const o of objects) {
      if (o.t === 'part') this._part(o, netOfPin);
      else if (o.t === 'wire') this._occupy(o.pts, netOfWire(o.id) || `?${o.id}`);
      else if (o.t === 'label' || o.t === 'power' || o.t === 'port') { this.nodes.set(key(o.x / G, o.y / G), `?${o.id}`); this.boxes.push(schBounds(o, lib)); }
    }
  }

  _part(part, netOfPin) {
    const def = this.lib[part.comp];
    const sb = symbolBox(def), t = partTransform(part);
    const c = [[sb.minX, sb.minY], [sb.maxX, sb.maxY]].map(([x, y]) => [t.a * x + t.c * y + t.e, t.b * x + t.d * y + t.f]);
    const [x0, x1] = [Math.min(c[0][0], c[1][0]), Math.max(c[0][0], c[1][0])], [y0, y1] = [Math.min(c[0][1], c[1][1]), Math.max(c[0][1], c[1][1])];
    for (let x = Math.ceil(x0 / G); x * G <= x1; x++) for (let y = Math.ceil(y0 / G); y * G <= y1; y++) this.body.add(key(x, y));
    this.boxes.push(schBounds(part, this.lib));
    for (const p of placeSymbol(def, part).pins) {
      if (p.hidden) continue;
      const [dx, dy] = DIRS[outward(p)], x = p.x / G, y = p.y / G;
      this.pins.set(key(x, y), netOfPin(part.id, p.num) || '');
      this.exits.set(key(x + dx, y + dy), key(x, y));
    }
  }

  _occupy(pts, net) {
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i] / G, y = pts[i + 1] / G;
      this.nodes.set(key(x, y), net);
      if (!i) continue;
      const px = pts[i - 2] / G, py = pts[i - 1] / G, dir = y === py ? 0 : 1;
      const n = Math.max(Math.abs(x - px), Math.abs(y - py));
      for (let k = 0; k <= n; k++) this.runs[dir].set(key(px + (x - px) * k / n, py + (y - py) * k / n), net);
    }
  }

  _free(x, y, net) {
    const k = key(x, y);
    if (x < 3 || y < 3 || x > this.limit[0] || y > this.limit[1] || this.body.has(k)) return false;
    return (!this.nodes.has(k) || this.nodes.get(k) === net) && !this.pins.has(k);
  }

  /** Cheapest path from the pin cell to any cell of the tree; null when there is none within reach. */
  _path(from, tree, net) {
    const goal = [...tree].map((k) => k.split(',').map(Number));
    const box = [from, ...goal];
    const minX = Math.min(...box.map((p) => p[0])) - 12, maxX = Math.max(...box.map((p) => p[0])) + 12;
    const minY = Math.min(...box.map((p) => p[1])) - 12, maxY = Math.max(...box.map((p) => p[1])) + 12;
    const buckets = [[]];
    const best = new Map(), back = new Map();
    const push = (cost, state, prev) => {
      const k = state.join();
      if ((best.get(k) ?? Infinity) <= cost) return;
      best.set(k, cost); back.set(k, prev);
      (buckets[cost] ||= []).push(state);
    };
    push(0, [from[0], from[1], -1], null);
    for (let cost = 0; cost < buckets.length && cost < 160; cost++) {
      for (const state of buckets[cost] || []) {
        const [x, y, dir] = state, here = key(x, y);
        if (best.get(state.join()) !== cost) continue;
        if (dir >= 0 && tree.has(here)) {
          const path = [];
          for (let s = state; s; s = back.get(s.join())) path.push([s[0], s[1]]);
          return path;
        }
        const crossing = dir >= 0 && [0, 1].some((d) => this.runs[d].has(here) && this.runs[d].get(here) !== net);
        for (let d = 0; d < 4; d++) {
          if (dir >= 0 && (d === (dir + 2) % 4 || (crossing && d !== dir))) continue;
          const nx = x + DIRS[d][0], ny = y + DIRS[d][1], k = key(nx, ny);
          if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
          const target = tree.has(k);
          if (!target && !this._free(nx, ny, net)) continue;
          const along = this.runs[d % 2].get(k);
          if (along && along !== net) continue;
          const over = this.runs[1 - d % 2].get(k);
          if (over && over !== net && target) continue;
          const exit = this.exits.get(k);
          const px = nx * G, py = ny * G;
          const crowded = this.boxes.some((b) => px > b.minX && px < b.maxX && py > b.minY && py < b.maxY);
          push(cost + 1 + (dir >= 0 && d !== dir ? 3 : 0) + (over && over !== net ? 5 : 0) + (crowded ? 6 : 0) + (exit && exit !== here && this.pins.get(exit) !== net ? 5 : 0), [nx, ny, d], state);
        }
      }
    }
    return null;
  }

  _add(o) { this.out.push(o); }

  _wire(cells, net) {
    const pts = [];
    cells.forEach(([x, y], i) => {
      const a = cells[i - 1], b = cells[i + 1];
      if (a && b && (a[0] === x) === (x === b[0]) && (a[1] === y) === (y === b[1])) return;
      pts.push(x * G, y * G);
    });
    this._occupy(pts, net);
    this._add({ t: 'wire', pts });
    return pts;
  }

  _boxFree(box) { return !this.boxes.some((b) => overlaps(box, b)) && !this._wiresIn(box); }

  _wiresIn(box) {
    for (let x = Math.ceil((box.minX + 1) / G); x * G < box.maxX; x++) for (let y = Math.ceil((box.minY + 1) / G); y * G < box.maxY; y++) {
      const k = key(x, y);
      if (this.runs[0].has(k) || this.runs[1].has(k) || this.pins.has(k) || this.exits.has(k)) return true;
    }
    return false;
  }

  /** A short stub from a pin that ends in a power port, or in a label when no port fits. */
  _stub(pin, net, power) {
    const d = outward(pin), [dx, dy] = DIRS[d], x = pin.x / G, y = pin.y / G;
    const upright = isGround(net) ? 3 : 1;
    const clear = (n) => { for (let i = 1; i <= n; i++) if (!this._free(x + dx * i, y + dy * i, net) || this.runs.some((r) => r.has(key(x + dx * i, y + dy * i)))) return false; return true; };
    if (power) {
      const style = isGround(net) ? 'gnd' : 'bar';
      for (const n of d === upright ? [1, 2, 3] : [1, 2, 3, 4]) {
        if (!clear(n)) break;
        const ex = (x + dx * n) * G, ey = (y + dy * n) * G;
        // The symbol stands upright at the end of the stub unless the pin points the other way.
        const rot = d === (upright + 2) % 4 ? 180 : 0;
        const port = { t: 'power', x: ex, y: ey, rot, net, style };
        if (!this._boxFree(shrink(schBounds(port, this.lib)))) continue;
        this._wire([[x, y], [x + dx * n, y + dy * n]], net);
        this.boxes.push(schBounds(port, this.lib));
        this._add(port);
        return;
      }
    }
    const at = (n) => ({ t: 'label', x: (x + dx * n) * G, y: (y + dy * n) * G, rot: d * 90, text: net });
    const n = [2, 1, 3, 4, 5, 6, 7, 8].find((v) => clear(v) && !this.boxes.some((b) => overlaps(shrink(schBounds(at(v), this.lib)), b))) ?? (clear(2) ? 2 : clear(1) ? 1 : 0);
    const label = at(n);
    if (n) this._wire([[x, y], [x + dx * n, y + dy * n]], net);
    this.boxes.push(schBounds(label, this.lib));
    this._add(label);
  }

  /** Names a routed net once, on a free stretch of its wires. */
  _name(net, segments) {
    const spots = [];
    for (const pts of segments) for (let i = 2; i < pts.length; i += 2) {
      const horizontal = pts[i - 1] === pts[i + 1], length = Math.abs(pts[i] - pts[i - 2]) + Math.abs(pts[i + 1] - pts[i - 1]);
      const x0 = Math.min(pts[i - 2], pts[i]), y0 = Math.min(pts[i - 1], pts[i + 1]);
      for (let s = G; s < length; s += G) spots.push({ length, horizontal, x: horizontal ? x0 + s : x0, y: horizontal ? y0 : y0 + s });
    }
    // On a crossing the label would name both wires.
    const alone = (s) => { const k = key(s.x / G, s.y / G); return this.runs.every((r) => !r.has(k) || r.get(k) === net) && !this.pins.has(k); };
    const usable = spots.filter(alone);
    usable.sort((a, b) => Number(b.horizontal) - Number(a.horizontal) || b.length - a.length);
    const asLabel = (s) => ({ t: 'label', x: s.x, y: s.y, rot: s.horizontal ? 0 : 90, text: net });
    const box = (s) => { const b = textBox(net, s.x, s.y + mil(25), SCH_TEXT, s.horizontal ? 0 : 90); return b; };
    const spot = usable.find((s) => s.horizontal && this._boxFree(box(s))) || usable.find((s) => this._boxFree(box(s))) || usable[0]
      || { horizontal: true, x: segments[0][0], y: segments[0][1] };
    const label = asLabel(spot);
    this.nodes.set(key(spot.x / G, spot.y / G), net);
    this.boxes.push(schBounds(label, this.lib));
    this._add(label);
  }

  /** Power pins first: their short stubs must find room before wires fill it. */
  power(net, pins) { for (const p of pins) this._stub(p, net, true); }

  signal(net, pins) {
    if (pins.length < 2) { for (const p of pins) this._stub(p, net, false); return; }
    const cell = (p) => [p.x / G, p.y / G];
    const left = pins.slice(1);
    const tree = new Set([key(...cell(pins[0]))]);
    const segments = [], apart = [];
    while (left.length) {
      const near = (p) => Math.min(...[...tree].map((k) => { const [x, y] = k.split(',').map(Number); return Math.abs(x - p.x / G) + Math.abs(y - p.y / G); }));
      left.sort((a, b) => near(a) - near(b));
      const p = left.shift();
      const path = this._path(cell(p), tree, net);
      if (!path) { apart.push(p); continue; }
      segments.push(this._wire(path, net));
      for (const c of path) tree.add(key(...c));
    }
    if (!segments.length) apart.unshift(pins[0]);
    for (const p of apart) this._stub(p, net, false);
    if (segments.length && (apart.length || !ANONYMOUS.test(net))) this._name(net, segments);
  }
}

const shrink = (b) => ({ minX: b.minX + mil(20), minY: b.minY + mil(20), maxX: b.maxX - mil(20), maxY: b.maxY - mil(20) });

/** Objects that join the pins of each net. nets: Map name -> [placed pin]. */
export function wireNets(objects, lib, nets, context) {
  const wirer = new Wirer(objects, lib, context);
  const entries = [...nets].filter(([, pins]) => pins.length);
  for (const [net, pins] of entries) if (isPower(net)) wirer.power(net, pins);
  const span = (pins) => Math.max(...pins.map((p) => p.x)) - Math.min(...pins.map((p) => p.x)) + Math.max(...pins.map((p) => p.y)) - Math.min(...pins.map((p) => p.y));
  for (const [net, pins] of entries.filter(([n]) => !isPower(n)).sort((a, b) => span(a[1]) - span(b[1]))) wirer.signal(net, pins);
  return wirer.out;
}
