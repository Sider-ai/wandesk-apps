// Where things go: turns "around the fire", "on the table", "against the back wall" into positions,
// turns and heights, keeping things apart. The viewer looks from the front (-Y); +X is right, +Y back.
// Directions are degrees counterclockwise seen from above: 0 front, 90 right, 180 back, 270 left.

import { Vector3 } from 'three';
import { buildMesh } from '../../mesh/mesh';
import { SurfaceQuery } from '../../eval/mods/spatial';
import type { EvalMesh } from '../../eval/types';
import { MeshBuilder, readParts, type Part, type V3 } from './parts';
import { THINGS, type Thing } from './things';
import { MATERIALS, readMaterial, tinted } from './materials';
import { fail, list, num, oneOf, only, vec, type Obj, same } from './args';

const RAD = Math.PI / 180;

/** What a thing looks like; kept with the object so it can be changed later. */
export interface Look {
  type?: string;
  parts?: Part[];
  size?: number | V3;
  color?: string;
  accent?: string;
  levels?: number;
}
export const LOOK_KEYS = ['type', 'parts', 'size', 'color', 'accent', 'levels'];
export const PLACE_KEYS = ['at', 'on', 'level', 'beside', 'side', 'around', 'radius', 'from', 'to', 'against', 'along', 'scatter', 'step', 'gap', 'lift'];
const TURN_KEYS = ['turn', 'face'];
export const ITEM_KEYS = ['name', ...LOOK_KEYS, 'count', 'scale', 'vary', 'exact', ...PLACE_KEYS, ...TURN_KEYS];

export type Shape = ReturnType<typeof buildMesh>;

export interface Item {
  name: string;
  /** name of the entry it came from: "Chairs" for "Chairs 1", "Chairs 2" */
  group: string;
  look: Look | null;
  thing?: Thing;
  shape: Shape;
  materials: string[];
  /** bounds of the unscaled shape */
  min: V3;
  max: V3;
  scale: number;
  x: number;
  y: number;
  z: number;
  /** radians */
  turn: number;
  clear: number;
  on?: Item;
  /** height above what it stands on */
  lift: number;
  level?: number;
  /** pairs placed next to each other on purpose, with the gap that is wanted */
  near?: { item: Item; gap: number };
  /** on a wall, hanging, or lifted: it does not stand on the ground */
  mounted?: boolean;
  /** shares the width of what it stands on with the others there */
  spread?: boolean;
  query?: SurfaceQuery;
}

export interface Room {
  w: number;
  d: number;
  h: number;
}

/** A small, repeatable random sequence. */
export const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const dirOf = (degrees: number): [number, number] => [Math.sin(degrees * RAD), -Math.cos(degrees * RAD)];
export const turnTo = (dx: number, dy: number) => Math.atan2(dx, -dy);

/** World rectangle of an item seen from above. */
export function rect(p: Item) {
  const c = Math.cos(p.turn),
    s = Math.sin(p.turn),
    cx = ((p.min[0] + p.max[0]) / 2) * p.scale,
    cy = ((p.min[1] + p.max[1]) / 2) * p.scale;
  return { x: p.x + c * cx - s * cy, y: p.y + s * cx + c * cy, w: ((p.max[0] - p.min[0]) / 2) * p.scale, d: ((p.max[1] - p.min[1]) / 2) * p.scale, c, s };
}
export const top = (p: Item) => p.z + p.max[2] * p.scale;
export const heightOf = (p: Item) => (p.max[2] - p.min[2]) * p.scale;
/** Half its size along a direction. */
const reach = (p: Item, [dx, dy]: [number, number]) => {
  const r = rect(p);
  return Math.abs(dx * r.c + dy * r.s) * r.w + Math.abs(-dx * r.s + dy * r.c) * r.d;
};

/** Free distance between two items seen from above; negative when they overlap. */
export function gapBetween(a: Item, b: Item): number {
  const A = rect(a),
    B = rect(b);
  const dx = B.x - A.x,
    dy = B.y - A.y;
  let gap = -Infinity;
  for (const axis of [[A.c, A.s], [-A.s, A.c], [B.c, B.s], [-B.s, B.c]] as [number, number][]) gap = Math.max(gap, Math.abs(dx * axis[0] + dy * axis[1]) - reach(a, axis) - reach(b, axis));
  return gap;
}

/** The free distance two items need; null when they may touch or overlap. */
export function needed(a: Item, b: Item): number | null {
  if (a.thing?.flat || b.thing?.flat) return null;
  if (a.on || b.on) return a.on === b.on && a.level === b.level ? 0.005 : null;
  if (a.near?.item === b) return a.near.gap - 0.01;
  if (b.near?.item === a) return b.near.gap - 0.01;
  // only what is at the same height is in the way
  if (a.lift + heightOf(a) < b.lift + 0.02 || b.lift + heightOf(b) < a.lift + 0.02) return null;
  return Math.max(a.clear, b.clear, a.mounted && b.mounted ? 0.05 : 0.03);
}

const clash = (p: Item, others: Item[]) => others.find((o) => { if (o === p) return false; const n = needed(p, o); return n !== null && gapBetween(p, o) < n - 1e-3; });

// ---------------------------------------------------------------------------
// shapes

const shapes = new Map<string, { shape: Shape; materials: string[]; min: V3; max: V3 }>();

/** Builds the mesh of a look (the same look gives the same mesh). */
export function shapeOf(look: Look, name: string) {
  const key = JSON.stringify(look);
  let s = shapes.get(key);
  if (s) return s;
  const thing = look.type ? THINGS[look.type] : undefined;
  const b = new MeshBuilder();
  let size: V3 | undefined;
  if (Array.isArray(look.size)) size = look.size;
  if (thing) {
    const base = thing.size;
    const k = typeof look.size === 'number' ? look.size / base[2] : 1;
    const [w, d, h] = size ?? (base.map((x) => x * k) as V3);
    // a color recolors the thing's own material; a material replaces it
    const paint = (own: string, given?: string) => (given === 'white' || given === 'black' ? tinted(own, MATERIALS[given].color) : given && given.split(' ')[0] in MATERIALS ? given : tinted(own, given));
    for (const p of thing.parts({ w, d, h, main: paint(thing.main, look.color), accent: paint(thing.accent ?? thing.main, look.accent), levels: look.levels })) b.addPart(p, p.material!);
  } else {
    for (const p of look.parts!) b.addPart(p, p.material ? p.material : (look.color ?? 'plastic'));
  }
  const min: V3 = [Infinity, Infinity, Infinity],
    max: V3 = [-Infinity, -Infinity, -Infinity];
  const measure = () => {
    min.fill(Infinity), max.fill(-Infinity);
    b.positions.forEach((v, i) => ((min[i % 3] = Math.min(min[i % 3], v)), (max[i % 3] = Math.max(max[i % 3], v))));
  };
  measure();
  if (!thing) {
    // custom parts: scaled to the size asked for, standing on z = 0
    const k = typeof look.size === 'number' ? Array(3).fill(look.size / (max[2] - min[2])) : size ? size.map((x, i) => x / Math.max(1e-6, max[i] - min[i])) : [1, 1, 1];
    b.positions = b.positions.map((v, i) => (i % 3 === 2 ? v - min[2] : v) * k[i % 3]);
    measure();
  }
  if (b.positions.length > 150000) fail(`${name} has too many parts (${b.positions.length / 3} vertices). Use fewer repeats or fewer sides`);
  s = { shape: buildMesh(b.positions, b.faces), materials: b.materials, min, max };
  if (shapes.size > 200) shapes.clear();
  shapes.set(key, s);
  return s;
}

export function readLook(e: Obj, where: string): Look {
  if ((e.type === undefined) === (e.parts === undefined)) fail(`${where} needs "type" (one of: ${Object.keys(THINGS).join(', ')}) or "parts": [{ shape, size, at, material }]`);
  const look: Look = {};
  if (e.type !== undefined) look.type = oneOf(e.type, Object.keys(THINGS), `${where}.type`);
  else look.parts = readParts(e.parts, `${where}.parts`);
  if (typeof e.size === 'number') look.size = num(e.size, `${where}.size`, 0.005, 500);
  else if (e.size !== undefined) {
    if ((vec(e.size, 3, `${where}.size`) as V3).some((x) => x <= 0)) fail(`${where}.size needs three numbers above 0 (width, depth, height) or one number (height)`);
    look.size = e.size as V3;
  }
  if (e.color !== undefined) readMaterial(e.color, `${where}.color`), (look.color = String(e.color).toLowerCase());
  if (e.accent !== undefined) readMaterial(e.accent, `${where}.accent`), (look.accent = String(e.accent).toLowerCase());
  if (e.levels !== undefined) look.levels = Math.round(num(e.levels, `${where}.levels`, 1, 20));
  for (const [i, p] of (look.parts ?? []).entries()) if (p.material !== undefined) readMaterial(p.material, `${where}.parts[${i}].material`);
  return look;
}

// ---------------------------------------------------------------------------
// placing

interface Entry {
  e: Obj;
  where: string;
  group: string;
  items: Item[];
  /** the thing keeps its place unless the entry names one */
  keep?: Item;
  /** how it was before it was changed */
  was?: Item;
}

type Target = { x: number; y: number; item?: Item; reach: (dir: [number, number]) => number };

/** Tables with straight sides. */
const TABLES = new Set(['table', 'coffee-table', 'desk', 'counter']);

export class Layout {
  items: Item[] = [];
  /** what was moved to keep things apart */
  moved: string[] = [];
  problems: string[] = [];
  /** entries that have no place yet */
  private waiting: Entry[] = [];
  /** things that went along with what they stand on */
  followed = new Set<Item>();

  constructor(
    /** things already in the scene */
    readonly present: Item[],
    readonly room: Room | null,
    private seed = 7,
  ) {
    this.items = [...present];
  }

  /** `keep`: items that keep their place because the entry names none (changes to things in the scene). */
  place(entries: { e: Obj; where: string; keep?: Item }[]): Item[] {
    const taken = new Set(this.items.map((p) => p.name));
    const list = entries.map(({ e, where, keep }) => this.expand(e, where, taken, keep));
    const names = () => [...new Set([...this.items.flatMap((p) => [p.name, p.group])])];
    const refs = (en: Entry) => ['on', 'beside', 'around'].map((k) => en.e[k]).filter((r): r is string => typeof r === 'string' && r !== 'all');
    const later = (en: Entry) => en.e.around === 'all' || en.e.scatter !== undefined;
    this.waiting = list;
    const run = (pick: (en: Entry) => boolean) => {
      const now = this.waiting.filter(pick);
      for (const en of now) {
        en.was = { ...en.items[0] };
        this.placeEntry(en);
        this.waiting = this.waiting.filter((o) => o !== en);
        this.along(en);
      }
      return now.length;
    };
    const ready = (en: Entry) => refs(en).every((r) => this.find(r) && !this.waits(r, en));
    run((en) => en.e.at !== undefined && !refs(en).length);
    while (run((en) => !later(en) && ready(en)));
    while (run(ready));
    if (this.waiting.length) {
      const en = this.waiting[0];
      const bad = refs(en).find((r) => !this.find(r)) ?? refs(en)[0];
      fail(`${en.where} refers to "${bad}", which ${list.some((o) => same(o.group, bad)) ? 'is itself placed by something that waits for this one' : `is not there. Things so far: ${names().join(', ') || 'none'}`}`);
    }
    // everything has its place: turn toward things that were placed later
    for (const en of list)
      if (en.e.face !== undefined) {
        for (const p of en.items) p.turn = this.facing(en, p, p.turn);
        this.along(en);
      }
    return list.flatMap((en) => en.items);
  }

  /** What stands on a changed thing, or was placed around or beside it, goes along. */
  private along(en: Entry) {
    if (!en.keep) return;
    this.carry(en.items[0], en.was!);
    en.was = { ...en.items[0] };
  }


  private carry(p: Item, was: Item) {
    const still = this.waiting.filter((en) => en.keep && !PLACE_KEYS.some((k) => en.e[k] !== undefined)).flatMap((en) => en.items);
    const turn = p.turn - was.turn,
      c = Math.cos(turn),
      s = Math.sin(turn);
    for (const q of [...this.items, ...still]) {
      if (q.on !== p && q.near?.item !== p) continue;
      const before = { ...q };
      const dx = q.x - was.x,
        dy = q.y - was.y;
      (q.x = p.x + c * dx - s * dy), (q.y = p.y + s * dx + c * dy), (q.turn += turn);
      this.followed.add(q);
      this.carry(q, before);
    }
  }

  private expand(e: Obj, where: string, taken: Set<string>, keep?: Item): Entry {
    only(e, ITEM_KEYS, where);
    const look = keep && e.type === undefined && e.parts === undefined ? keep.look : readLook(e, where);
    const thing = look?.type ? THINGS[look.type] : undefined;
    const group = String(keep?.name ?? e.name ?? (look?.type ? look.type[0].toUpperCase() + look.type.slice(1).replace(/-/g, ' ') : 'Thing')).trim();
    if (!group) fail(`${where}.name is empty`);
    const count = e.count === undefined ? 1 : Math.round(num(e.count, `${where}.count`, 1, 200));
    const scale = e.scale === undefined ? (keep?.scale ?? 1) : num(e.scale, `${where}.scale`, 0.01, 100);
    const vary = e.vary === undefined ? (thing?.natural && count > 1 ? 0.15 : 0) : num(e.vary, `${where}.vary`, 0, 0.9);
    const modes = ['at', 'on', 'beside', 'around', 'against', 'scatter'].filter((k) => e[k] !== undefined);
    if (modes.length > 1 && !(modes.length === 2 && modes.includes('on') && modes.includes('at')) && !(modes.length === 2 && modes.includes('scatter') && modes.includes('around')))
      fail(`${where}: say where it goes in one way, not ${modes.join(' and ')}`);
    const shape = look ? shapeOf(look, group) : null;
    const rnd = random(this.seed + group.length * 131 + taken.size);
    const single = count === 1;
    if (single && taken.has(group) && !keep) {
      if (e.name !== undefined) fail(`${where}: there is already something named "${group}". Names must differ; use "count" for several`);
    }
    const items: Item[] = [];
    for (let i = 0; i < count; i++) {
      let name = single ? group : `${group} ${i + 1}`;
      for (let n = i + 2; !keep && taken.has(name); n++) name = `${group} ${n}`;
      taken.add(name);
      const base = shape ?? keep!;
      const item: Item = {
        name,
        group,
        look,
        thing,
        shape: base.shape,
        materials: base.materials,
        min: base.min,
        max: base.max,
        scale: scale * (vary ? 1 - vary + rnd() * vary * 1.6 : 1),
        x: keep?.x ?? 0,
        y: keep?.y ?? 0,
        z: keep?.z ?? 0,
        turn: keep?.turn ?? (vary && thing?.natural ? rnd() * 6.28 : 0),
        clear: e.gap !== undefined ? num(e.gap, `${where}.gap`, 0, 100) : (thing?.clear ?? 0),
        lift: e.lift !== undefined ? num(e.lift, `${where}.lift`, -100, 1000) : (thing?.wall ?? 0),
        mounted: thing?.wall !== undefined || thing?.hang || (e.lift as number) > 0,
        ...(keep && !modes.length ? { on: keep.on, level: keep.level, lift: e.lift === undefined ? keep.lift : (e.lift as number) } : { on: undefined, near: undefined }),
      };
      // a changed thing stays the same one for what stands on it or beside it
      items.push(keep ? Object.assign(keep, item) : item);
    }
    if (thing?.hang && e.lift === undefined) for (const p of items) p.lift = (this.room?.h ?? 2.7) - heightOf(p);
    return { e, where, group, items, keep };
  }

  private waits = (ref: unknown, but: Entry) => this.waiting.some((o) => o !== but && (same(o.group, ref) || o.items.some((i) => same(i.name, ref))));

  find(ref: string): Item[] | null {
    const one = this.items.filter((p) => same(p.name, ref));
    if (one.length) return one;
    const many = this.items.filter((p) => same(p.group, ref));
    return many.length ? many : null;
  }

  private target(ref: unknown, where: string): Target {
    if (Array.isArray(ref)) {
      const [x, y] = vec(ref, 2, where);
      return { x, y, reach: () => 0 };
    }
    const found = ref === 'all' ? this.items.filter((p) => !p.thing?.flat && !p.on) : this.find(String(ref));
    if (!found?.length) {
      if (ref === 'all') return { x: 0, y: 0, reach: () => 0 };
      fail(`${where}: there is nothing named ${JSON.stringify(ref)}. Things: ${[...new Set(this.items.map((p) => p.name))].join(', ') || 'none'}`);
    }
    if (found.length === 1) {
      const r = rect(found[0]);
      return { x: r.x, y: r.y, item: found[0], reach: (d) => reach(found[0], d) };
    }
    const along = (d: [number, number], sign: number) => Math.max(...found.map((p) => { const r = rect(p); return sign * (r.x * d[0] + r.y * d[1]) + reach(p, d); }));
    const x = (along([1, 0], 1) - along([1, 0], -1)) / 2,
      y = (along([0, 1], 1) - along([0, 1], -1)) / 2;
    return { x, y, reach: (d) => along(d, 1) - (x * d[0] + y * d[1]) };
  }

  private facing(en: Entry, p: Item, otherwise: number): number {
    const { turn, face } = en.e;
    if (face !== undefined) {
      const r = rect(p);
      if (face === 'viewer') return 0;
      // it gets its place later; everything is turned once more at the end
      if (typeof face === 'string' && !this.find(face) && this.waits(face, en)) return otherwise;
      const t = this.target(face, `${en.where}.face`);
      return Math.hypot(t.x - r.x, t.y - r.y) < 1e-3 ? otherwise : turnTo(t.x - p.x, t.y - p.y) + (turn === undefined ? 0 : num(turn, `${en.where}.turn`) * RAD);
    }
    return turn === undefined ? otherwise : num(turn, `${en.where}.turn`) * RAD;
  }

  private inRoom(p: Item) {
    if (!this.room) return true;
    const r = rect(p);
    return Math.abs(r.x) + reach(p, [1, 0]) <= this.room.w / 2 + 0.001 && Math.abs(r.y) + reach(p, [0, 1]) <= this.room.d / 2 + 0.001;
  }
  private free = (p: Item) => this.inRoom(p) && !clash(p, this.items);

  private placeEntry(en: Entry) {
    const { e, where, items } = en;
    const n = items.length;
    const settle = (p: Item) => this.items.push(p);
    if (e.on !== undefined) this.placeOn(en);
    else if (e.against !== undefined) this.placeAgainst(en);
    else if (e.beside !== undefined) this.placeBeside(en);
    else if (e.scatter !== undefined) this.placeScattered(en);
    else if (e.around !== undefined) this.placeAround(en);
    else {
      if (e.at !== undefined) {
        const at = list(e.at, `${where}.at`);
        vec(at, at.length === 3 ? 3 : 2, `${where}.at`);
        if (at.length === 3 && e.lift === undefined) for (const p of items) (p.lift = at[2] as number), (p.mounted ||= p.lift > 0);
      }
      const at = (e.at as number[]) ?? null;
      const step = e.step === undefined ? [items[0].scale * (items[0].max[0] - items[0].min[0]) + Math.max(0.3, items[0].clear), 0] : vec(e.step, 2, `${where}.step`);
      items.forEach((p, i) => {
        if (at) (p.x = at[0] + step[0] * (i - (e.step ? 0 : (n - 1) / 2))), (p.y = at[1] + step[1] * i);
        p.turn = this.facing(en, p, p.turn);
        this.along(en);
        if ((at || !en.keep) && e.exact !== true) this.nudge(p);
        settle(p);
      });
    }
  }

  /** Moves an item to the nearest place where it is clear of the others. */
  private nudge(p: Item) {
    const hit = clash(p, this.items);
    if (!hit && this.inRoom(p)) return;
    const { x, y } = p;
    for (let r = 0.05; r < 6; r += 0.05)
      for (let i = 0; i < 24; i++) {
        const [dx, dy] = dirOf(i * 15);
        (p.x = x + dx * r), (p.y = y + dy * r);
        if (this.free(p)) {
          this.moved.push(`${p.name}: moved ${r.toFixed(2)} m to [${p.x.toFixed(2)}, ${p.y.toFixed(2)}] to ${hit ? `clear ${hit.name}` : 'stay inside the room'}`);
          return;
        }
      }
    (p.x = x), (p.y = y);
  }

  private placeAround(en: Entry) {
    const { e, where, items } = en;
    const n = items.length;
    const all = e.around === 'all';
    const c = this.target(e.around, `${where}.around`);
    const given = e.radius === undefined ? null : num(e.radius, `${where}.radius`, 0, 1000);
    // near the viewer things would stand in the picture's way
    let from = e.from === undefined ? null : num(e.from, `${where}.from`, -720, 720);
    let to = e.to === undefined ? null : num(e.to, `${where}.to`, -720, 720);
    let closed = false;
    // seats at a table stand square to its sides
    if (from === null && to === null && given === null && c.item && TABLES.has(c.item.look?.type ?? '') && items[0].thing?.seat) {
      const turn = c.item.turn;
      const wide = reach({ ...c.item, turn: 0 }, [1, 0]) * 2;
      const pitch = reach({ ...items[0], turn: 0 }, [1, 0]) * 2 + 0.12;
      const fits = Math.max(1, Math.floor(wide / pitch));
      const ends = Math.max(0, Math.min(2, n - fits * 2));
      const long = n - ends;
      const gap = e.gap === undefined ? 0.06 : items[0].clear;
      items.forEach((p, i) => {
        p.near = { item: c.item!, gap };
        const back = i % 2 === 0;
        const onSide = back ? Math.ceil(long / 2) : Math.floor(long / 2);
        const slide = i < long ? (Math.floor(i / 2) - (onSide - 1) / 2) * Math.min(Math.max(pitch, wide / onSide), pitch * 1.6) : 0;
        const side = turn + (i < long ? (back ? Math.PI : 0) : i === long ? Math.PI / 2 : -Math.PI / 2);
        for (let more = 0; more < 1; more += 0.1) {
          this.putBeside(en, p, c, [Math.sin(side), -Math.cos(side)], slide, gap + more);
          if (this.free(p)) break;
        }
        this.items.push(p);
      });
      return;
    }
    if (from === null && to === null) {
      if (all) (from = 75), (to = 285);
      else if (n === 1) from = to = 90;
      else if (n <= 3) (from = 100), (to = 260);
      else (from = 45), (to = 405), (closed = true);
    }
    from ??= to!;
    to ??= from;
    if (Math.abs(to - from) >= 359.9) closed = true;
    const step = n > 1 ? (to - from) / (closed ? n : n - 1) : 0;
    const rnd = random(this.seed + n);
    items.forEach((p, i) => {
      const angle = from + step * i + (p.thing?.natural && n > 2 ? (rnd() - 0.5) * Math.abs(step) * 0.35 : 0);
      const gap = e.gap === undefined ? Math.max(p.clear, c.item?.clear ?? 0, all ? 0.4 : p.thing?.seat ? 0.12 : 0.2) : p.clear;
      if (c.item) p.near = { item: c.item, gap };
      const put = (a: number, r: number | null, more: number) => {
        const d = dirOf(a);
        for (let k = 0; k < 2; k++) {
          const R = r ?? c.reach(d) + reach(p, d) + gap + more;
          (p.x = c.x + d[0] * R), (p.y = c.y + d[1] * R);
          p.turn = this.facing(en, p, p.thing?.natural ? p.turn : all || !p.thing?.seat ? (all ? turnTo(-d[0], -d[1]) : 0) : turnTo(-d[0], -d[1]));
        }
      };
      const extra = p.thing?.natural && all ? rnd() * 0.8 : 0;
      // a full circle around one thing: any free side is better than further away
      const slack = !all && e.from === undefined && e.to === undefined ? 180 : n > 1 ? Math.min(30, Math.abs(step) * 0.45) : 60;
      for (let more = extra; more < extra + (given === null ? 6 : 0.01); more += 0.15)
        for (let a = 0; a <= slack; a += 5)
          for (const s of a ? [1, -1] : [1]) {
            put(angle + a * s, given, more);
            if (this.free(p)) return void this.items.push(p);
          }
      put(angle, given, extra);
      this.items.push(p);
    });
  }

  /** Puts an item `gap` away from a target, on the side that `d` points to. */
  private putBeside(en: Entry, p: Item, c: Target, d: [number, number], slide: number, gap: number) {
    p.turn = this.facing(en, p, p.thing?.seat ? turnTo(-d[0], -d[1]) : c.item && !c.item.thing?.natural ? c.item.turn : 0);
    const r = c.reach(d) + reach(p, d) + gap;
    const own = rect({ ...p, x: 0, y: 0 });
    (p.x = c.x + d[0] * r - d[1] * slide - own.x), (p.y = c.y + d[1] * r + d[0] * slide - own.y);
    p.turn = this.facing(en, p, p.turn);
  }

  private placeBeside(en: Entry) {
    const { e, where, items } = en;
    const c = this.target(e.beside, `${where}.beside`);
    const sides = { front: 0, right: 90, back: 180, left: 270 };
    const order = e.side === undefined ? (['right', 'left', 'back', 'front'] as const) : [oneOf(e.side, ['front', 'right', 'back', 'left'] as const, `${where}.side`)];
    items.forEach((p, i) => {
      const gap = e.gap === undefined ? Math.max(p.clear, c.item?.clear ?? 0, p.thing?.seat ? 0.08 : 0.15) : p.clear;
      if (c.item) p.near = { item: c.item, gap };
      const tryAt = (side: number, slide: number, more: number) => this.putBeside(en, p, c, dirOf(side), slide, gap + more);
      const width = reach(p, [1, 0]) * 2 + Math.max(0.15, p.clear);
      const start = items.length > 1 && e.side !== undefined ? (i - (items.length - 1) / 2) * width : 0;
      for (const more of [0, 0.3, 0.6, 1, 1.5, 2, 3, 4, 6, 8])
        for (const side of order)
          for (const s of start ? [start] : [0, 0.3, -0.3, 0.6, -0.6, 1, -1]) {
            tryAt(sides[side], s, more);
            if (this.free(p)) return void this.items.push(p);
          }
      tryAt(sides[order[0]], start, 0);
      this.items.push(p);
    });
  }

  private placeScattered(en: Entry) {
    const { e, where, items } = en;
    const c = e.around === undefined ? { x: 0, y: 0 } : this.target(e.around, `${where}.around`);
    const [inner, outer] = typeof e.scatter === 'number' ? [0, num(e.scatter, `${where}.scatter`, 0.1, 500)] : (vec(e.scatter, 2, `${where}.scatter`).sort((a, b) => a - b) as [number, number]);
    const from = e.from === undefined ? 0 : num(e.from, `${where}.from`, -720, 720),
      to = e.to === undefined ? 360 : num(e.to, `${where}.to`, -720, 720);
    const rnd = random(this.seed + items.length * 17 + en.group.length);
    for (const p of items) {
      let best = { x: c.x, y: c.y, gap: -Infinity };
      for (let k = 0; k < 60; k++) {
        const d = dirOf(from + rnd() * (to - from)),
          r = Math.sqrt(inner ** 2 + rnd() * (outer ** 2 - inner ** 2));
        (p.x = c.x + d[0] * r), (p.y = c.y + d[1] * r);
        const gap = Math.min(9, ...this.items.filter((o) => needed(p, o) !== null).map((o) => gapBetween(p, o)));
        if (this.free(p)) {
          best = { x: p.x, y: p.y, gap };
          break;
        }
        if (gap > best.gap && this.inRoom(p)) best = { x: p.x, y: p.y, gap };
      }
      (p.x = best.x), (p.y = best.y);
      p.turn = this.facing(en, p, p.turn || rnd() * 6.28);
      this.items.push(p);
    }
  }

  private placeAgainst(en: Entry) {
    const { e, where, items } = en;
    const room = this.room ?? fail(`${where}.against needs a room: give scene.build "room": { "size": [width, depth] }`);
    const wall = oneOf(e.against, ['back', 'left', 'right', 'front'] as const, `${where}.against`);
    const across = wall === 'back' || wall === 'front';
    const span = across ? room.w : room.d;
    const width = (p: Item) => (p.max[0] - p.min[0]) * p.scale;
    const total = items.reduce((s, p) => s + width(p), 0) + 0.25 * (items.length - 1);
    let next = -total / 2;
    for (const p of items) {
      p.turn = this.facing(en, p, { back: 0, left: 90, front: 180, right: 270 }[wall] * RAD);
      const own = rect({ ...p, x: 0, y: 0 });
      const off = across ? reach(p, [0, 1]) : reach(p, [1, 0]);
      // things on the wall touch it; furniture keeps a finger's width
      const inset = off + (p.thing?.wall === undefined ? 0.03 : 0);
      const put = (along: number) => {
        if (across) (p.x = along - own.x), (p.y = (wall === 'back' ? 1 : -1) * (room.d / 2 - inset) - own.y);
        else (p.y = along - own.y), (p.x = (wall === 'right' ? 1 : -1) * (room.w / 2 - inset) - own.x);
      };
      if (e.along !== undefined) put(num(e.along, `${where}.along`, -span / 2, span / 2) + (items.length > 1 ? next + width(p) / 2 : 0));
      else {
        const start = items.length > 1 ? next + width(p) / 2 : 0;
        for (let s = 0; s <= span; s += 0.05) {
          put(start + s);
          if (this.free(p)) break;
          put(start - s);
          if (this.free(p)) break;
        }
        if (!this.free(p)) put(start), this.problems.push(`${p.name}: no free place left against the ${wall} wall`);
      }
      next += width(p) + 0.25;
      if (e.along !== undefined && e.exact !== true) this.nudge(p);
      this.items.push(p);
    }
  }

  private placeOn(en: Entry) {
    const { e, where, items } = en;
    const base = this.target(e.on, `${where}.on`).item ?? fail(`${where}.on: "${String(e.on)}" is several things. Name one of: ${this.find(String(e.on))!.map((p) => p.name).join(', ')}`);
    const level = e.level === undefined ? undefined : Math.round(num(e.level, `${where}.level`, 1, 20));
    const w = (base.max[0] - base.min[0]) * base.scale;
    const at = e.at === undefined ? null : vec(e.at, 2, `${where}.at`);
    const step = e.step === undefined ? null : vec(e.step, 2, `${where}.step`);
    const own = (p: Item) => (p.max[0] - p.min[0]) * p.scale;
    for (const p of items) (p.on = base), (p.level = level), p.mounted = false, (p.lift = (e.lift as number) ?? 0);
    const put = (p: Item, x: number, y: number) => {
      const c = Math.cos(base.turn),
        s = Math.sin(base.turn);
      const mx = ((base.min[0] + base.max[0]) / 2) * base.scale + x,
        my = ((base.min[1] + base.max[1]) / 2) * base.scale + y;
      (p.x = base.x + c * mx - s * my), (p.y = base.y + s * mx + c * my);
      p.turn = this.facing(en, p, base.turn);
    };
    // things on the same board without a place of their own share its width
    const mates = this.items.filter((o) => o.on === base && o.level === level);
    if (at) items.forEach((p, i) => put(p, at[0] + (step ? step[0] * i : (i - (items.length - 1) / 2) * (own(p) + 0.05)), at[1] + (step ? step[1] * i : 0)));
    else {
      const row = [...mates.filter((o) => o.spread), ...items];
      const used = row.reduce((s, p) => s + own(p), 0);
      const space = Math.max(0, (w * 0.94 - used) / (row.length + (row.length > 1 ? 0 : 1)));
      let x = -(used + space * (row.length - 1)) / 2;
      for (const p of row) {
        const lx = x + own(p) / 2;
        const c = Math.cos(base.turn),
          s = Math.sin(base.turn);
        if (items.includes(p)) put(p, lx, 0);
        else {
          const mx = ((base.min[0] + base.max[0]) / 2) * base.scale + lx,
            my = ((base.min[1] + base.max[1]) / 2) * base.scale;
          (p.x = base.x + c * mx - s * my), (p.y = base.y + s * mx + c * my);
        }
        p.spread = true;
        x += own(p) + space;
      }
      if (used > w) this.problems.push(`${base.name}: ${row.map((p) => p.name).join(', ')} need ${used.toFixed(2)} m side by side, but it is ${w.toFixed(2)} m wide. Make them smaller, fewer, or use another level`);
    }
    this.items.push(...items);
  }
}

// ---------------------------------------------------------------------------
// heights

const DOWN = new Vector3(0, 0, -1);

export const queryOf = (p: Item) => (p.query ??= new SurfaceQuery({ positions: p.shape.positions, offsets: p.shape.offsets, indices: p.shape.indices } as unknown as EvalMesh));

/** Heights of the surfaces of `base` under a world point that something can stand on, lowest first. */
export function surfaces(base: Item, x: number, y: number): number[] {
  const c = Math.cos(-base.turn),
    s = Math.sin(-base.turn);
  const dx = x - base.x,
    dy = y - base.y;
  const from = new Vector3((c * dx - s * dy) / base.scale, (s * dx + c * dy) / base.scale, base.max[2] + 1);
  const out: number[] = [];
  const q = queryOf(base);
  for (let i = 0; i < 40; i++) {
    const hit = q.raycast(from, DOWN);
    if (!hit) break;
    const z = hit.point.z;
    // the top of a board, not its underside
    const above = out[out.length - 1];
    if (above === undefined || above - z > 0.08 / base.scale) out.push(z);
    from.z = z - 1e-3;
  }
  return out.reverse().map((z) => z * base.scale);
}

/** Sets the height of every item from the ground, or from what it stands on. */
export function setHeights(items: Item[], ground: (x: number, y: number) => number, problems: string[]) {
  const waiting = new Set(items);
  const settle = (p: Item) => {
    if (!waiting.delete(p)) return;
    if (!p.on) {
      const r = rect(p);
      const xs = [[0, 0], ...(p.mounted ? [] : [[1, 1], [1, -1], [-1, 1], [-1, -1]])];
      p.z = Math.min(...xs.map(([a, b]) => ground(r.x + (r.c * a * r.w - r.s * b * r.d) * 0.7, r.y + (r.s * a * r.w + r.c * b * r.d) * 0.7))) + p.lift;
      return;
    }
    settle(p.on);
    const r = rect(p);
    const all = surfaces(p.on, r.x, r.y);
    if (!all.length) {
      problems.push(`${p.name}: hangs over the edge of ${p.on.name}; give "at": [right, back] closer to [0, 0]`);
      p.z = top(p.on);
      return;
    }
    const usable = p.level === undefined ? all : all.filter((z) => z > 0.01);
    if (p.level !== undefined && p.level > usable.length) problems.push(`${p.name}: ${p.on.name} has ${usable.length} levels, not ${p.level}`);
    const i = p.level === undefined ? usable.length - 1 : Math.min(p.level, usable.length) - 1;
    p.z = p.on.z + usable[i] + p.lift;
    const room = usable[i + 1] === undefined ? Infinity : usable[i + 1] - usable[i] - 0.03;
    if (heightOf(p) > room) problems.push(`${p.name} is ${heightOf(p).toFixed(2)} m high, but level ${i + 1} of ${p.on.name} has only ${room.toFixed(2)} m of space. Give it a smaller size or use the top level (${usable.length})`);
  };
  for (const p of items) settle(p);
}
