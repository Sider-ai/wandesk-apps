// The camera: finds the direction that shows most of every thing, and the exact distance at which
// all of it is in the picture; and measures what the picture shows.
import { Box3, Matrix4, Quaternion, Vector3 } from 'three';
import type { App } from '../../app/app';
import type { ObjectData } from '../../data/types';
import { SurfaceQuery } from '../../eval/mods/spatial';
import { frustumHalfExtents } from '../../render/final/camera';
import { newCamera, newObject } from '../../data/defaults';
import { dirOf } from './layout';
import { fail, list, num, oneOf, only, vec, type Obj, same } from './args';

const RAD = Math.PI / 180;

/** One thing of the scene in world space: an object with everything parented to it. */
export interface Solid {
  name: string;
  ob: ObjectData;
  objects: ObjectData[];
  queries: SurfaceQuery[];
  box: Box3;
  /** ground, walls, backdrop: it holds the scene and need not be in the picture whole */
  shell: boolean;
}

export const roleOf = (ob: ObjectData) => (ob.custom as Obj | undefined)?.wandesk_role as string | undefined;

/** Everything visible with a surface, grouped by its topmost parent. */
export function solids(app: App): Solid[] {
  if (app.hasPending) app.flush();
  const groups = new Map<string, Solid>();
  for (const ev of app.graph.objects.values()) {
    if (!ev.visible || ev.ob.hide_render || !ev.mesh?.positions.length || !(ev.mesh.offsets.length > 1)) continue;
    let root = ev.ob;
    while (root.parent && app.doc.objects[root.parent]) root = app.doc.objects[root.parent];
    let g = groups.get(root.id);
    if (!g) groups.set(root.id, (g = { name: root.name, ob: root, objects: [], queries: [], box: new Box3(), shell: !!roleOf(root) }));
    const q = new SurfaceQuery(ev.mesh, ev.world);
    g.objects.push(ev.ob);
    g.queries.push(q);
    const v = new Vector3();
    for (let i = 0; i < q.positions.length; i += 3) g.box.expandByPoint(v.fromArray(q.positions, i));
  }
  const all = [...groups.values()];
  if (all.length > 1 && !all.some((s) => s.shell)) {
    // a scene made by other means: what spreads under nearly everything is its ground
    const whole = all.reduce((b, s) => b.union(s.box), new Box3()).getSize(new Vector3());
    for (const s of all) {
      const d = s.box.getSize(new Vector3());
      if (d.x * d.y > whole.x * whole.y * 0.6 && s.box.min.z < 0.5 && d.z < Math.max(d.x, d.y) * 0.4) s.shell = true;
    }
  }
  return all;
}

/** Distance to the first surface along a ray, and whose it is. */
export function castRay(all: Solid[], from: Vector3, dir: Vector3, max: number, skip?: Solid): { solid: Solid; distance: number } | null {
  let best: { solid: Solid; distance: number } | null = null;
  const inv = new Vector3(1 / dir.x, 1 / dir.y, 1 / dir.z);
  for (const s of all) {
    if (s === skip) continue;
    let near = 0,
      far = best?.distance ?? max;
    for (const k of ['x', 'y', 'z'] as const) {
      const a = (s.box.min[k] - from[k]) * inv[k],
        b = (s.box.max[k] - from[k]) * inv[k];
      if (Number.isNaN(a) || Number.isNaN(b)) continue;
      (near = Math.max(near, Math.min(a, b))), (far = Math.min(far, Math.max(a, b)));
    }
    if (near > far + 1e-4) continue;
    for (const q of s.queries) {
      const hit = q.raycast(from, dir, best?.distance ?? max);
      if (hit && hit.distance < (best?.distance ?? max)) best = { solid: s, distance: hit.distance };
    }
  }
  return best;
}

/** Points spread over a thing's surface. */
function samples(s: Solid, n: number): Vector3[] {
  const out: Vector3[] = [];
  const total = s.queries.reduce((k, q) => k + q.tris.length / 3, 0);
  let i = 0;
  const step = Math.max(1, total / n);
  let next = step / 2;
  for (const q of s.queries)
    for (let t = 0; t < q.tris.length / 3; t++, i++)
      if (i >= next) {
        next += step;
        const p = new Vector3();
        for (let k = 0; k < 3; k++) p.add(new Vector3().fromArray(q.positions, q.tris[t * 3 + k] * 3));
        out.push(p.multiplyScalar(1 / 3));
      }
  return out;
}

export interface Pose {
  position: Vector3;
  rotation: Quaternion;
}

/** Looks along a direction (degrees around, degrees above) from where all points just fit. */
export function fit(points: ArrayLike<number>[], from: number, high: number, half: [number, number]): Pose {
  const [dx, dy] = dirOf(from);
  const back = new Vector3(dx * Math.cos(high * RAD), dy * Math.cos(high * RAD), Math.sin(high * RAD));
  const right = new Vector3(-dy, dx, 0).normalize();
  const up = new Vector3().crossVectors(back, right);
  // extremes of the four side planes of the view
  let x0 = -Infinity,
    x1 = Infinity,
    y0 = -Infinity,
    y1 = Infinity,
    front = -Infinity;
  for (const P of points)
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i] * right.x + P[i + 1] * right.y + P[i + 2] * right.z,
        y = P[i] * up.x + P[i + 1] * up.y + P[i + 2] * up.z,
        z = P[i] * back.x + P[i + 1] * back.y + P[i + 2] * back.z;
      x0 = Math.max(x0, x + z * half[0]);
      x1 = Math.min(x1, x - z * half[0]);
      y0 = Math.max(y0, y + z * half[1]);
      y1 = Math.min(y1, y - z * half[1]);
      if (z > front) front = z;
    }
  const z = Math.max((x0 - x1) / (2 * half[0]), (y0 - y1) / (2 * half[1]), front + 0.05);
  const position = right.clone().multiplyScalar((x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2).addScaledVector(back, z);
  return { position, rotation: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, back)) };
}

/** Share of a thing's surface points that nothing else hides, and what hides most. */
function shown(all: Solid[], s: Solid, eye: Vector3, points: Vector3[]): { share: number; by: string | null } {
  const by = new Map<string, number>();
  let clear = 0;
  for (const p of points) {
    const dir = p.clone().sub(eye);
    const d = dir.length();
    const hit = castRay(all, eye, dir.normalize(), d - 0.01, s);
    if (hit) by.set(hit.solid.name, (by.get(hit.solid.name) ?? 0) + 1);
    else clear++;
  }
  return { share: points.length ? clear / points.length : 1, by: [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null };
}

const SIDES: Record<string, number> = { front: 0, 'front-right': 35, right: 90, 'back-right': 145, back: 180, 'back-left': 215, left: 270, 'front-left': 325 };

export interface CameraSpec {
  look: number | null;
  high: number | null;
  include: string[] | null;
  margin: number;
  lens: number;
  size: [number, number] | null;
}

export function readCamera(value: unknown): CameraSpec {
  const v = value === undefined ? {} : typeof value === 'string' ? { look: value } : only(value, ['look', 'high', 'include', 'margin', 'lens', 'size', 'ratio'], 'camera');
  let size: [number, number] | null = null;
  if (v.size !== undefined) size = (vec(v.size, 2, 'camera.size').map((x, i) => Math.round(num(x, `camera.size[${i}]`, 16, 8192))) as [number, number]);
  else if (v.ratio !== undefined) {
    const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(v.ratio));
    if (!m || !+m[1] || !+m[2]) fail(`camera.ratio must look like "16:9", got ${JSON.stringify(v.ratio)}`);
    const r = +m[1] / +m[2];
    size = r >= 1 ? [Math.round(1080 * r), 1080] : [1080, Math.round(1080 / r)];
  }
  return {
    look: v.look === undefined || v.look === 'auto' ? null : typeof v.look === 'number' ? v.look : SIDES[oneOf(v.look, ['auto', ...Object.keys(SIDES)], 'camera.look')],
    high: v.high === undefined ? null : num(v.high, 'camera.high', -30, 89),
    include: v.include === undefined || v.include === 'all' ? null : (list(v.include, 'camera.include') as string[]).map(String),
    margin: v.margin === undefined ? 0.05 : num(v.margin, 'camera.margin', 0, 0.45),
    lens: v.lens === undefined ? 35 : num(v.lens, 'camera.lens', 8, 400),
    size,
  };
}

/** Points the scene camera (made when there is none) so that the things asked for are in the picture. */
export function aimCamera(app: App, c: CameraSpec): { all: Solid[] } {
  const doc = app.doc;
  const r = doc.scene.render;
  if (c.size) [r.resolution_x, r.resolution_y] = c.size;
  let ob = doc.scene.camera ? doc.objects[doc.scene.camera] : undefined;
  if (!ob || ob.type !== 'CAMERA' || !doc.cameras[ob.data ?? '']) {
    const ca = newCamera();
    doc.cameras[ca.id] = ca;
    ob = newObject('Camera', 'CAMERA', ca.id);
    doc.objects[ob.id] = ob;
    doc.object_order.push(ob.id);
    doc.collections[doc.scene.collection].objects.push(ob.id);
    doc.scene.camera = ob.id;
  }
  const ca = doc.cameras[ob.data!];
  Object.assign(ca, { type: 'PERSP', lens: c.lens, shift_x: 0, shift_y: 0 });
  const all = solids(app);
  let subjects = c.include ? c.include.map((n) => all.find((s) => same(s.name, n)) ?? all.find((s) => s.objects.some((o) => same(o.name, n))) ?? fail(`camera.include: there is nothing named "${n}". Things: ${all.map((s) => s.name).join(', ')}`)) : all.filter((s) => !s.shell);
  if (!subjects.length) subjects = all;
  if (!subjects.length) return { all };
  const points: ArrayLike<number>[] = subjects.flatMap((s) => s.queries.map((q) => q.positions));
  // a room is shown as a room: its floor belongs in the picture
  const floor = c.include ? undefined : all.find((s) => roleOf(s.ob) === 'floor');
  if (floor) points.push([floor.box.min, floor.box.max].flatMap((a) => [floor.box.min, floor.box.max].flatMap((b) => [a.x, b.y, 0])));
  const aspect = (r.resolution_x * r.pixel_aspect_x) / (r.resolution_y * r.pixel_aspect_y);
  const half = frustumHalfExtents(ca, aspect).map((x) => x * (1 - 2 * c.margin)) as [number, number];
  const probes = subjects.map((s) => samples(s, Math.max(6, Math.min(24, Math.round(700 / subjects.length)))));
  // corners are enough to compare directions; the final view uses every point
  const rough = subjects.map((s) => { const { min: a, max: b } = s.box; return [a, b].flatMap((x) => [a, b].flatMap((y) => [a, b].flatMap((z) => [x.x, y.y, z.z]))); });
  const wished = floor ? { look: 35, high: 30 } : { look: 20, high: aspect < 0.8 ? 32 : 16 };
  const looks = c.look !== null ? [c.look] : [0, 20, 40, 60, -20, -40, -60];
  const highs = c.high !== null ? [c.high] : floor ? [22, 30, 42] : [9, 16, 25, 36];
  let best = { score: -Infinity, look: looks[0], high: highs[0] };
  if (looks.length * highs.length > 1)
    for (const look of looks)
      for (const high of highs) {
        const { position } = fit(floor ? [...rough, points[points.length - 1]] : rough, look, high, half);
        const seen = subjects.map((s, i) => shown(all, s, position, probes[i]).share);
        const mean = seen.reduce((a, b) => a + b, 0) / seen.length;
        const least = Math.min(...seen);
        const poor = seen.filter((x) => x < 0.35).length / seen.length;
        const score = mean + least * 0.8 - poor * 2 - Math.abs(look - wished.look) / 400 - Math.abs(high - wished.high) / 90;
        if (score > best.score) best = { score, look, high };
      }
  const pose = fit(points, best.look, best.high, half);
  // stay above the ground, also when it rises toward the viewer
  const under = castRay(all.filter((s) => s.shell), new Vector3(pose.position.x, pose.position.y, 500), new Vector3(0, 0, -1), 1000);
  if (under && c.high === null && pose.position.z < 500 - under.distance + 0.3) Object.assign(pose, fit(points, best.look, 30, half));
  const m = new Matrix4().makeRotationFromQuaternion(pose.rotation).elements;
  ob.parent = null;
  ob.constraints = [];
  ob.location = pose.position.toArray() as [number, number, number];
  ob.rotation_mode = 'XYZ';
  // the camera is level, so its turn is a tilt around X, then a turn around Z
  ob.rotation_euler = [Math.atan2(m[6], m[10]), 0, Math.atan2(m[1], m[0])];
  ob.scale = [1, 1, 1];
  const distance = pose.position.length();
  ca.clip_end = Math.max(1000, distance * 10);
  app.changed('doc');
  app.flush();
  return { all };
}

export interface Seen {
  /** "yes", or which sides of the picture cut it off, or "out of the picture" */
  frame: string;
  /** share of the surface points no other thing hides */
  visible: number;
  hiddenBy: string | null;
  /** height in the picture, 0…1 */
  size: number;
}

/** What the scene camera shows of a thing. */
export function measure(app: App, all: Solid[], s: Solid): Seen | null {
  const camera = app.doc.scene.camera ? app.graph.get(app.doc.scene.camera) : undefined;
  const ca = camera?.ob.data ? app.doc.cameras[camera.ob.data] : undefined;
  if (!camera || !ca) return null;
  const r = app.doc.scene.render;
  const aspect = (r.resolution_x * r.pixel_aspect_x) / (r.resolution_y * r.pixel_aspect_y);
  const ortho = ca.type === 'ORTHO';
  const [hx, hy] = ortho ? [(ca.ortho_scale / 2) * Math.min(1, aspect), ca.ortho_scale / 2 / Math.max(1, aspect)] : frustumHalfExtents(ca, aspect);
  const inv = camera.world.clone().invert();
  const v = new Vector3();
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    behind = 0,
    inside = 0;
  for (const q of s.queries)
    for (let i = 0; i < q.positions.length; i += 3) {
      v.fromArray(q.positions, i).applyMatrix4(inv);
      if (v.z > -ca.clip_start) {
        behind++;
        continue;
      }
      const d = ortho ? 1 : -v.z;
      const x = v.x / d / hx - (ca.shift_x ?? 0) * 2,
        y = v.y / d / hy - (ca.shift_y ?? 0) * 2;
      (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
      if (Math.abs(x) <= 1 && Math.abs(y) <= 1) inside++;
    }
  const over = 1.002;
  const cut = [x0 < -over && 'left', x1 > over && 'right', y1 > over && 'top', y0 < -over && 'bottom'].filter(Boolean);
  const eye = new Vector3().setFromMatrixPosition(camera.world);
  const view = inside ? shown(all, s, eye, samples(s, 40)) : { share: 0, by: null };
  return { frame: !inside ? 'out of the picture' : cut.length || behind ? `cut off at the ${cut.join(' and ') || 'camera'}` : 'yes', visible: view.share, hiddenBy: view.by, size: Math.max(0, (Math.min(1, y1) - Math.max(-1, y0)) / 2) };
}
