// Shapes: a thing is a list of parts (box, cylinder, bar between two points…) merged into one mesh.
// Things are described in meters, stand on z = 0 and face the viewer (-Y); angles are degrees.

import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { PolyFace } from '../../mesh/mesh';
import { fail, list, num, only, vec } from './args';

export type V3 = [number, number, number];
export type Repeat = { count: number; step: V3 } | { count: number; ring: number };

export interface Part {
  shape: 'box' | 'cylinder' | 'cone' | 'sphere' | 'cushion' | 'dome' | 'torus' | 'roof' | 'bar' | 'sheet' | 'turned';
  /** width (X), depth (Y), height (Z) */
  size?: V3;
  /** center of the underside */
  at?: V3;
  /** degrees counterclockwise seen from above */
  turn?: number;
  /** degrees around X, then Y, about the part's middle */
  tilt?: [number, number];
  material?: string;
  /** cylinder: radius at the top as a share of the bottom one */
  taper?: number;
  sides?: number;
  /** bar: end points and thickness */
  from?: V3;
  to?: V3;
  width?: number;
  /** sheet: corners in order */
  points?: V3[];
  /** turned: [radius, height] from bottom to top, spun around Z */
  profile?: [number, number][];
  repeat?: Repeat;
}

const SHAPES = ['box', 'cylinder', 'cone', 'sphere', 'cushion', 'dome', 'torus', 'roof', 'bar', 'sheet', 'turned'] as const;
const PART_KEYS = ['shape', 'size', 'at', 'turn', 'tilt', 'material', 'taper', 'sides', 'from', 'to', 'width', 'points', 'profile', 'repeat'];
const RAD = Math.PI / 180;

/** Checks parts written by the caller. */
export function readParts(value: unknown, where: string): Part[] {
  const parts = list(value, where);
  if (!parts.length || parts.length > 400) fail(`${where} needs 1 to 400 parts`);
  return parts.map((raw, i) => {
    const w = `${where}[${i}]`;
    const p = only(raw, PART_KEYS, w) as unknown as Part;
    if (!SHAPES.includes(p.shape)) fail(`${w}.shape: ${JSON.stringify(p.shape)} is not known. Use one of: ${SHAPES.join(', ')}`);
    if (p.shape === 'bar') vec(p.from, 3, `${w}.from`), vec(p.to, 3, `${w}.to`), p.width !== undefined && num(p.width, `${w}.width`, 0.001);
    else if (p.shape === 'sheet') {
      if (list(p.points, `${w}.points`).length < 3) fail(`${w}.points needs at least 3 corners [x, y, z]`);
      p.points!.forEach((q, k) => vec(q, 3, `${w}.points[${k}]`));
    } else if (p.shape === 'turned') {
      if (list(p.profile, `${w}.profile`).length < 2) fail(`${w}.profile needs at least 2 pairs [radius, height]`);
      p.profile!.forEach((q, k) => vec(q, 2, `${w}.profile[${k}]`));
    } else vec(p.size, 3, `${w}.size`).forEach((x) => x > 0 || fail(`${w}.size needs three numbers above 0`));
    if (p.at !== undefined) vec(p.at, 3, `${w}.at`);
    if (p.tilt !== undefined) vec(p.tilt, 2, `${w}.tilt`);
    if (p.turn !== undefined) num(p.turn, `${w}.turn`);
    if (p.taper !== undefined) num(p.taper, `${w}.taper`, 0, 10);
    if (p.sides !== undefined) num(p.sides, `${w}.sides`, 3, 64);
    if (p.repeat !== undefined) {
      const r = only(p.repeat, ['count', 'step', 'ring'], `${w}.repeat`) as { count: number; step?: V3; ring?: number };
      num(r.count, `${w}.repeat.count`, 1, 200);
      if (r.step === undefined && r.ring === undefined) fail(`${w}.repeat needs "step": [x, y, z] or "ring": radius`);
      if (r.step !== undefined) vec(r.step, 3, `${w}.repeat.step`);
    }
    return p;
  });
}

/** Growing polygon mesh with one material slot per material name. */
export class MeshBuilder {
  positions: number[] = [];
  faces: PolyFace[] = [];
  materials: string[] = [];

  slot(name: string) {
    const i = this.materials.indexOf(name);
    return i >= 0 ? i : this.materials.push(name) - 1;
  }

  add(points: number[][], faces: number[][], m: Matrix4, material: string, smooth: boolean) {
    const base = this.positions.length / 3;
    const v = new Vector3();
    for (const p of points) v.set(p[0], p[1], p[2]).applyMatrix4(m), this.positions.push(v.x, v.y, v.z);
    const slot = this.slot(material);
    for (const f of faces) this.faces.push({ verts: f.map((i) => i + base), material: slot, smooth });
  }

  /** `profile` spun around Z; hard corners get their own ring so flat and round parts shade cleanly. */
  spin(profile: [number, number][], sides: number, m: Matrix4, material: string) {
    const rings = (a: [number, number], b: [number, number], smooth: boolean) => {
      const pts: number[][] = [];
      const faces: number[][] = [];
      for (const [r, z] of [a, b]) {
        if (r < 1e-6) pts.push([0, 0, z]);
        else for (let i = 0; i < sides; i++) pts.push([r * Math.cos((i / sides) * 2 * Math.PI), r * Math.sin((i / sides) * 2 * Math.PI), z]);
      }
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        faces.push(a[0] < 1e-6 ? [0, 1 + j, 1 + i] : b[0] < 1e-6 ? [i, j, sides] : [i, j, sides + j, sides + i]);
      }
      this.add(pts, faces, m, material, smooth);
    };
    for (let i = 0; i + 1 < profile.length; i++) rings(profile[i], profile[i + 1], sides > 8);
  }

  addPart(p: Part, material: string) {
    const r = p.repeat;
    const n = r ? Math.round(r.count) : 1;
    for (let i = 0; i < n; i++) {
      const place = new Matrix4();
      if (r && 'ring' in r && r.ring !== undefined) place.makeRotationZ((i / n) * 2 * Math.PI).multiply(new Matrix4().makeTranslation(0, -r.ring, 0));
      else if (r && 'step' in r) place.makeTranslation(r.step[0] * i, r.step[1] * i, r.step[2] * i);
      this.one(p, material, place);
    }
  }

  private one(p: Part, material: string, place: Matrix4) {
    if (p.shape === 'sheet') {
      const pts = p.points!;
      this.add(pts, [pts.map((_, i) => i)], place, material, false);
      return;
    }
    if (p.shape === 'bar') {
      const a = new Vector3(...p.from!),
        b = new Vector3(...p.to!);
      const dir = b.clone().sub(a);
      const len = dir.length();
      if (len < 1e-6) return;
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir.normalize());
      const w = (p.width ?? 0.04) / 2;
      const sides = p.sides ?? 8;
      this.spin([[0, 0], [w, 0], [w * (p.taper ?? 1), len], [0, len]], sides, place.clone().multiply(new Matrix4().compose(a, q, new Vector3(1, 1, 1))), material);
      return;
    }
    const height = p.shape === 'turned' ? Math.max(...p.profile!.map((x) => x[1])) : p.size![2];
    const [w, d, h] = p.shape === 'turned' ? [1, 1, 1] : p.size!;
    const at = new Vector3(...(p.at ?? [0, 0, 0]));
    // rotations are about the middle of the part
    const m = place
      .clone()
      .multiply(new Matrix4().makeTranslation(at.x, at.y, at.z + height / 2))
      .multiply(new Matrix4().makeRotationFromEuler(new Euler((p.tilt?.[0] ?? 0) * RAD, (p.tilt?.[1] ?? 0) * RAD, (p.turn ?? 0) * RAD, 'ZXY')))
      .multiply(new Matrix4().makeTranslation(0, 0, -height / 2))
      .multiply(new Matrix4().makeScale(w, d, h));
    const s = p.sides;
    const arc = (steps: number, a0: number, a1: number): [number, number][] =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const a = (a0 + ((a1 - a0) * i) / steps) * RAD;
        return [Math.max(0, Math.cos(a)), Math.sin(a)];
      });
    switch (p.shape) {
      case 'box':
        this.add([[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], [-0.5, -0.5, 1], [0.5, -0.5, 1], [0.5, 0.5, 1], [-0.5, 0.5, 1]], [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], m, material, false);
        break;
      case 'roof': // gable, ridge along Y
        this.add([[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], [0, -0.5, 1], [0, 0.5, 1]], [[3, 2, 1, 0], [0, 1, 4], [2, 3, 5], [1, 2, 5, 4], [3, 0, 4, 5]], m, material, false);
        break;
      case 'cylinder':
        this.spin([[0, 0], [0.5, 0], [0.5 * (p.taper ?? 1), 1], [0, 1]], s ?? 20, m, material);
        break;
      case 'cone':
        this.spin([[0, 0], [0.5, 0], [0, 1]], s ?? 16, m, material);
        break;
      case 'sphere':
        this.ball(arc(8, -90, 90).map(([r, z]) => [r / 2, (z + 1) / 2]), s ?? 16, m, material);
        break;
      case 'dome':
        this.ball([[0, 0], ...arc(6, 0, 90).map(([r, z]): [number, number] => [r / 2, z])], s ?? 16, m, material);
        break;
      case 'cushion':
        this.cushion(m, material);
        break;
      case 'torus':
        this.torus(p.size!, s ?? 20, m, material);
        break;
      case 'turned':
        this.ball(p.profile!, s ?? 20, m, material);
        break;
    }
  }

  /** A profile spun around Z with shared rings, for round shapes. */
  private ball(profile: [number, number][], sides: number, m: Matrix4, material: string) {
    const pts: number[][] = [];
    const start: number[] = [];
    for (const [r, z] of profile) {
      start.push(pts.length);
      if (r < 1e-6) pts.push([0, 0, z]);
      else for (let i = 0; i < sides; i++) pts.push([r * Math.cos((i / sides) * 2 * Math.PI), r * Math.sin((i / sides) * 2 * Math.PI), z]);
    }
    const faces: number[][] = [];
    for (let k = 0; k + 1 < profile.length; k++) {
      const a = start[k],
        b = start[k + 1];
      const pa = profile[k][0] < 1e-6,
        pb = profile[k + 1][0] < 1e-6;
      if (pa && pb) continue;
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        faces.push(pa ? [a, b + j, b + i] : pb ? [a + i, a + j, b] : [a + i, a + j, b + j, b + i]);
      }
    }
    this.add(pts, faces, m, material, sides > 6);
  }

  /** A box with soft, rounded sides. */
  private cushion(m: Matrix4, material: string) {
    const sides = 16,
      rings = 6;
    const soft = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;
    const pts: number[][] = [[0, 0, 0]];
    const faces: number[][] = [];
    for (let k = 1; k < rings; k++) {
      const a = (-90 + (180 * k) / rings) * RAD;
      const r = soft(Math.cos(a), 0.3);
      for (let i = 0; i < sides; i++) {
        const b = ((i + 0.5) / sides) * 2 * Math.PI;
        pts.push([0.5 * r * soft(Math.cos(b), 0.3), 0.5 * r * soft(Math.sin(b), 0.3), 0.5 + 0.5 * soft(Math.sin(a), 0.5)]);
      }
    }
    pts.push([0, 0, 1]);
    const top = pts.length - 1;
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      faces.push([0, 1 + j, 1 + i], [top, 1 + (rings - 2) * sides + i, 1 + (rings - 2) * sides + j]);
      for (let k = 0; k < rings - 2; k++) faces.push([1 + k * sides + i, 1 + k * sides + j, 1 + (k + 1) * sides + j, 1 + (k + 1) * sides + i]);
    }
    this.add(pts, faces, m, material, true);
  }

  private torus(size: V3, sides: number, m: Matrix4, material: string) {
    const tube = 8;
    const t = Math.min(0.24, size[2] / Math.max(size[0], size[1]) / 2);
    const pts: number[][] = [];
    const faces: number[][] = [];
    for (let i = 0; i < sides; i++)
      for (let k = 0; k < tube; k++) {
        const a = (i / sides) * 2 * Math.PI,
          b = (k / tube) * 2 * Math.PI;
        const r = 0.5 - t + t * Math.cos(b);
        pts.push([r * Math.cos(a), r * Math.sin(a), 0.5 + 0.5 * Math.sin(b)]);
        const i2 = (i + 1) % sides,
          k2 = (k + 1) % tube;
        faces.push([i * tube + k, i2 * tube + k, i2 * tube + k2, i * tube + k2]);
      }
    this.add(pts, faces, m, material, true);
  }
}
