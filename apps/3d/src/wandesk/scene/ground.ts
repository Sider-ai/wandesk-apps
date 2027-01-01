// What a scene stands on (rolling ground, a flat floor, a studio backdrop, a room) and its light.
import { Color } from 'three';
import type { DocumentData, LightData, WorldData } from '../../data/types';
import { buildMesh, type PolyFace } from '../../mesh/mesh';
import { newLight, newWorld, uid } from '../../data/defaults';
import { MeshBuilder } from './parts';
import { random, dirOf, rect, type Item, type Room, type Shape } from './layout';
import { readMaterial } from './materials';
import { num, oneOf, only, vec, type Obj } from './args';

const RAD = Math.PI / 180;
export type Height = (x: number, y: number) => number;
export interface Piece {
  name: string;
  shape: Shape;
  materials: string[];
}

const ease = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Smooth noise from -1 to 1 with features about `size` meters wide. */
function noise(seed: number, size: number): Height {
  const at = (i: number, j: number) => random(seed + i * 374761 + j * 668265)() * 2 - 1;
  return (x, y) => {
    const u = x / size,
      v = y / size;
    const i = Math.floor(u),
      j = Math.floor(v);
    const a = ease(0, 1, u - i),
      b = ease(0, 1, v - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

export interface GroundSpec {
  type: 'hills' | 'flat' | 'studio';
  material: string;
  size?: number;
  bumps: number;
  hills: number;
}

export function readGround(value: unknown): GroundSpec | null {
  if (value === undefined || value === false || value === 'none') return null;
  const g = typeof value === 'string' ? { type: value } : only(value, ['type', 'material', 'size', 'bumps', 'hills'], 'ground');
  const type = oneOf(g.type ?? 'flat', ['hills', 'flat', 'studio'] as const, 'ground.type');
  const material = String(g.material ?? { hills: 'grass', flat: 'grass', studio: 'plaster' }[type]).toLowerCase();
  readMaterial(material, 'ground.material');
  return {
    type,
    material,
    size: g.size === undefined ? undefined : num(g.size, 'ground.size', 1, 5000),
    bumps: g.bumps === undefined ? 0.3 : num(g.bumps, 'ground.bumps', 0, 20),
    hills: g.hills === undefined ? 3 : num(g.hills, 'ground.hills', 0, 200),
  };
}

/** The area the items take: its middle and radius. */
function area(items: Item[]) {
  const r = items.map(rect);
  if (!r.length) return { x: 0, y: 0, r: 4 };
  const x0 = Math.min(...r.map((q) => q.x)),
    x1 = Math.max(...r.map((q) => q.x)),
    y0 = Math.min(...r.map((q) => q.y)),
    y1 = Math.max(...r.map((q) => q.y));
  const x = (x0 + x1) / 2,
    y = (y0 + y1) / 2;
  return { x, y, r: Math.max(2, ...r.map((q) => Math.hypot(q.x - x, q.y - y) + Math.hypot(q.w, q.d))) };
}

/** Ground that rolls between the things, lies level under each of them and rises to hills behind. */
export function makeGround(g: GroundSpec, items: Item[]): { height: Height; piece: Piece } {
  const c = area(items);
  if (g.type === 'studio') {
    const w = (g.size ?? c.r * 9) / 2,
      back = c.y + c.r * 1.15,
      bend = Math.max(0.4, c.r * 0.8);
    const line: [number, number][] = [[c.y - w * 1.3, 0], [back, 0]];
    for (let i = 1; i <= 10; i++) line.push([back + Math.sin(i * 9 * RAD) * bend, (1 - Math.cos(i * 9 * RAD)) * bend]);
    line.push([back + bend, w * 1.4]);
    const pos = line.flatMap(([y, z]) => [c.x - w, y, z, c.x + w, y, z]);
    const faces: PolyFace[] = line.slice(1).map((_, i) => ({ verts: [i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], smooth: true }));
    return { height: () => 0, piece: { name: 'Backdrop', shape: buildMesh(pos, faces), materials: [g.material] } };
  }
  const outer = (g.size ?? Math.max(60, c.r * 8)) / 2;
  let height: Height = () => 0;
  if (g.type === 'hills') {
    const wide = noise(11, 4.5),
      fine = noise(23, 1.7),
      far = noise(5, Math.max(9, c.r * 1.6));
    const raw: Height = (x, y) => {
      const dx = x - c.x,
        dy = y - c.y,
        r = Math.hypot(dx, dy);
      const behind = ease(-0.1, 0.7, dy / (r || 1));
      return g.bumps * (wide(x, y) * 0.8 + fine(x, y) * 0.25) + g.hills * ease(c.r * 1.1, c.r * 3, r) * behind * (0.65 + 0.55 * far(x, y));
    };
    const pads = items
      .filter((p) => !p.on && !p.mounted)
      .map((p) => {
        const q = rect(p);
        const r = Math.min(Math.hypot(q.w, q.d), p.thing?.natural ? 0.5 : 9) + 0.05;
        return { x: q.x, y: q.y, r, h: raw(q.x, q.y) };
      });
    height = (x, y) => {
      let sum = 0,
        level = 0,
        most = 0;
      for (const p of pads) {
        const w = 1 - ease(p.r, p.r * 1.35 + 0.7, Math.hypot(x - p.x, y - p.y));
        if (w > 0) (sum += w), (level += w * p.h), (most = Math.max(most, w));
      }
      return sum ? raw(x, y) * (1 - most) + (level / sum) * most : raw(x, y);
    };
  }
  // rings around the middle: fine where the things are, coarse far away
  const sides = g.type === 'flat' ? 48 : 96;
  const rings: number[] = [];
  for (let r = 0; r < outer; ) rings.push((r = Math.min(outer, r + (g.type === 'flat' ? outer / 4 : Math.max(0.28, c.r / 24) * (r > c.r ? (r / c.r) ** 1.6 : 1)))));
  const pos: number[] = [c.x, c.y, height(c.x, c.y)];
  const faces: PolyFace[] = [];
  rings.forEach((r, k) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * 2 * Math.PI,
        x = c.x + Math.cos(a) * r,
        y = c.y + Math.sin(a) * r;
      pos.push(x, y, height(x, y));
      const j = (i + 1) % sides,
        o = 1 + k * sides,
        n = o - sides;
      faces.push({ verts: k ? [n + i, o + i, o + j, n + j] : [0, 1 + i, 1 + j], smooth: true });
    }
  });
  return { height, piece: { name: 'Ground', shape: buildMesh(pos, faces), materials: [g.material] } };
}

export interface RoomSpec extends Room {
  floor: string;
  wall: string;
  walls: string[];
}

export function readRoom(value: unknown): RoomSpec | null {
  if (value === undefined || value === false) return null;
  const r = only(value, ['size', 'height', 'floor', 'wall', 'walls'], 'room');
  const [w, d] = vec(r.size, 2, 'room.size');
  num(w, 'room.size[0]', 0.5, 500), num(d, 'room.size[1]', 0.5, 500);
  const floor = String(r.floor ?? 'wood').toLowerCase(),
    wall = String(r.wall ?? 'plaster').toLowerCase();
  readMaterial(floor, 'room.floor'), readMaterial(wall, 'room.wall');
  const walls = (r.walls ?? ['back', 'left']) as string[];
  if (!Array.isArray(walls)) vec(walls, 2, 'room.walls');
  walls.forEach((x) => oneOf(x, ['back', 'left', 'right', 'front'], 'room.walls'));
  return { w, d, h: r.height === undefined ? 2.7 : num(r.height, 'room.height', 1, 100), floor, wall, walls };
}

export function makeRoom(r: RoomSpec): Piece[] {
  const t = 0.12;
  const out: Piece[] = [];
  const add = (name: string, size: [number, number, number], at: [number, number, number], material: string) => {
    const b = new MeshBuilder();
    b.addPart({ shape: 'box', size, at }, material);
    out.push({ name, shape: buildMesh(b.positions, b.faces), materials: b.materials });
  };
  const has = (w: string) => r.walls.includes(w);
  const l = has('left') ? t : 0,
    ri = has('right') ? t : 0;
  add('Floor', [r.w + l + ri, r.d + (has('back') ? t : 0) + (has('front') ? t : 0), 0.1], [(ri - l) / 2, ((has('back') ? t : 0) - (has('front') ? t : 0)) / 2, -0.1], r.floor);
  if (has('back')) add('Back wall', [r.w + l + ri, t, r.h], [(ri - l) / 2, (r.d + t) / 2, 0], r.wall);
  if (has('front')) add('Front wall', [r.w + l + ri, t, r.h], [(ri - l) / 2, -(r.d + t) / 2, 0], r.wall);
  if (has('left')) add('Left wall', [t, r.d, r.h], [-(r.w + t) / 2, 0, 0], r.wall);
  if (has('right')) add('Right wall', [t, r.d, r.h], [(r.w + t) / 2, 0, 0], r.wall);
  return out;
}

// ---------------------------------------------------------------------------
// light

interface Time {
  sun: string;
  power: number;
  /** degrees above the horizon, and the direction it comes from (0 front, 90 right…) */
  high: number;
  from: number;
  sky: [string, string, string];
  strength: number;
}

export const TIMES: Record<string, Time> = {
  morning: { sun: '#ffd7a3', power: 3, high: 24, from: 65, sky: ['#6f9fd0', '#f3d9bd', '#f3d9bd'], strength: 0.85 },
  day: { sun: '#fff3df', power: 3.6, high: 52, from: 40, sky: ['#4f8bd0', '#cfe2f0', '#cfe2f0'], strength: 0.95 },
  dusk: { sun: '#ffb27c', power: 3, high: 17, from: 290, sky: ['#47558c', '#f2a06c', '#f2a06c'], strength: 0.95 },
  night: { sun: '#8fb0ff', power: 0.9, high: 42, from: 300, sky: ['#0a1030', '#2c3f6b', '#2c3f6b'], strength: 1.5 },
  indoor: { sun: '#fff0db', power: 2.4, high: 46, from: 55, sky: ['#dfe6ee', '#efe9e0', '#a89f94'], strength: 0.7 },
  studio: { sun: '#ffffff', power: 2.6, high: 48, from: 320, sky: ['#ffffff', '#e4e6ea', '#b9b6b2'], strength: 0.75 },
};
const LIGHT_ALIAS: Record<string, string> = { sunset: 'dusk', evening: 'dusk', sunrise: 'morning', noon: 'day', afternoon: 'day' };

export interface LightSpec extends Time {
  time: string;
}

export function readLight(value: unknown, otherwise: string): LightSpec {
  const v = value === undefined ? { time: otherwise } : typeof value === 'string' ? { time: value } : only(value, ['time', 'from', 'high', 'strength'], 'light');
  const names = [...Object.keys(TIMES), ...Object.keys(LIGHT_ALIAS)];
  const time = oneOf(v.time ?? otherwise, names, 'light.time');
  const t = TIMES[LIGHT_ALIAS[time] ?? time];
  const k = (v as Obj).strength === undefined ? 1 : num((v as Obj).strength, 'light.strength', 0, 20);
  return { ...t, time: LIGHT_ALIAS[time] ?? time, from: (v as Obj).from === undefined ? t.from : num((v as Obj).from, 'light.from', -720, 720), high: (v as Obj).high === undefined ? t.high : num((v as Obj).high, 'light.high', 1, 90), power: t.power * k, strength: t.strength * k };
}

const linear = (hex: string): [number, number, number] => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

/** The sun lamp and the turn (radians, XYZ) that points it. */
export function makeSun(l: LightSpec): { data: LightData; rotation: [number, number, number]; location: [number, number, number] } {
  const data = newLight('SUN', 'Sun');
  data.color = linear(l.sun);
  data.energy = l.power;
  data.angle = 2 * RAD;
  const [dx, dy] = dirOf(l.from);
  const up = Math.sin(l.high * RAD),
    out = Math.cos(l.high * RAD);
  // a lamp shines along its -Z: tip it by the angle from straight up, then turn it to the side it comes from
  return { data, rotation: [(90 - l.high) * RAD, 0, l.from * RAD], location: [dx * out * 12, dy * out * 12, up * 12] };
}

/** A sky that goes from the horizon color to the top color. */
export function setSky(doc: DocumentData, l: LightSpec) {
  const w: WorldData = newWorld('Sky');
  const [bg] = w.tree.nodes;
  const [topC, horizon, groundC] = l.sky.map(linear);
  const node = (type: string, name: string, x: number, props: Obj = {}) => ({ id: uid('node'), type, name, location: [x, 300] as [number, number], inputs: {}, props: props as never });
  const coords = node('ShaderNodeTexCoord', 'Texture Coordinate', -800);
  const split = node('ShaderNodeSeparateXYZ', 'Separate XYZ', -600);
  const mix = horizon.map((v, i) => v * 0.45 + topC[i] * 0.55);
  // the ramp reads the direction's height, which goes from 0 at the horizon to 1 straight up
  const ramp = node('ShaderNodeValToRGB', 'Color Ramp', -350, { color_ramp: [0, ...groundC, 1, 0.012, ...horizon, 1, 0.22, ...mix, 1, 0.65, ...topC, 1], ramp_interpolation: 'LINEAR', ramp_color_mode: 'RGB' });
  w.tree.nodes.push(coords, split, ramp);
  const link = (a: { id: string }, from: string, b: { id: string }, to: string) => w.tree.links.push({ id: uid('link'), from_node: a.id, from_socket: from, to_node: b.id, to_socket: to } as never);
  link(coords, 'Generated', split, 'Vector');
  link(split, 'Z', ramp, 'Fac');
  link(ramp, 'Color', bg, 'Color');
  (bg.inputs as Obj).Strength = l.strength;
  w.color = horizon.map((v) => v * l.strength) as [number, number, number];
  const old = doc.scene.world;
  doc.worlds[w.id] = w;
  doc.scene.world = w.id;
  if (old && doc.worlds[old]?.name === 'Sky') delete doc.worlds[old];
  w.name = 'Sky';
}
