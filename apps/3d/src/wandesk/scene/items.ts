// The bridge between the document and the layout: objects ⇄ items. Each thing made here keeps a note
// (custom property "wandesk") of what it is, so it can be changed later, also after reopening the file.
import type { App } from '../../app/app';
import type { DocumentData, ObjectData } from '../../data/types';
import { newLight, newMeshData, newObject } from '../../data/defaults';
import { deleteObjects } from '../../ops/object';
import { uniqueName } from '../../io/formats/common';
import { THINGS } from './things';
import { documentMaterial } from './materials';
import { solids, type Solid } from './view';
import type { Item, Look, Shape } from './layout';
import type { V3 } from './parts';
import type { Obj } from './args';
import { Color } from 'three';

interface Note {
  look: Look;
  group: string;
  on?: string;
  level?: number;
  spread?: boolean;
  lift: number;
  mounted?: boolean;
  clear: number;
  near?: { name: string; gap: number };
}

function noteOf(ob: ObjectData): Note | null {
  const text = (ob.custom as Obj | undefined)?.wandesk;
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text) as Note;
  } catch {
    return null;
  }
}

/** The scene's things (not its ground, walls, lights and cameras) as items the layout can work with. */
export function sceneItems(app: App): { id: string; item: Item }[] {
  if (app.hasPending) app.flush();
  const out: { id: string; item: Item; note: Note | null }[] = [];
  const all = solids(app);
  for (const s of all) {
    if (s.shell) continue;
    const ob = s.ob;
    const e = app.graph.get(ob.id)!.world.elements;
    const note = noteOf(ob);
    const mesh = note ? app.graph.get(ob.id)!.mesh : undefined;
    const turn = Math.atan2(e[1], e[0]);
    // a thing made by other means is taken as it stands: its surface around its origin, turned back
    const shape = mesh ? (mesh as unknown as Shape) : looseShape(s, e[12], e[13], e[14], turn);
    const scale = mesh ? Math.hypot(e[0], e[1], e[2]) : 1;
    const min: V3 = [Infinity, Infinity, Infinity],
      max: V3 = [-Infinity, -Infinity, -Infinity];
    const P = shape.positions;
    for (let i = 0; i < P.length; i++) (min[i % 3] = Math.min(min[i % 3], P[i])), (max[i % 3] = Math.max(max[i % 3], P[i]));
    out.push({
      id: ob.id,
      note,
      item: {
        name: ob.name,
        group: note?.group ?? ob.name,
        look: note && mesh ? note.look : null,
        thing: note?.look.type ? THINGS[note.look.type] : undefined,
        shape,
        materials: (app.doc.meshes[ob.data ?? '']?.materials ?? []).map((m) => (m && app.doc.materials[m]?.name) || ''),
        min,
        max,
        scale,
        x: e[12],
        y: e[13],
        z: e[14],
        turn,
        clear: note?.clear ?? 0,
        lift: note?.lift ?? 0,
        level: note?.level,
        spread: note?.spread,
        mounted: note?.mounted,
      },
    });
  }
  const find = (name?: string) => out.find((o) => o.item.name === name)?.item;
  for (const o of out) {
    o.item.on = find(o.note?.on);
    const near = find(o.note?.near?.name);
    if (near) o.item.near = { item: near, gap: o.note!.near!.gap };
  }
  return out;
}

function looseShape(s: Solid, x: number, y: number, z: number, turn: number): Shape {
  const count = s.queries.reduce((n, q) => n + q.positions.length, 0);
  const positions = new Float32Array(count);
  const indices: number[] = [];
  const c = Math.cos(-turn),
    k = Math.sin(-turn);
  let at = 0;
  for (const q of s.queries) {
    for (const t of q.tris) indices.push(t + at / 3);
    for (let i = 0; i < q.positions.length; i += 3, at += 3) {
      const dx = q.positions[i] - x,
        dy = q.positions[i + 1] - y;
      (positions[at] = c * dx - k * dy), (positions[at + 1] = k * dx + c * dy), (positions[at + 2] = q.positions[i + 2] - z);
    }
  }
  return { positions, indices: Uint32Array.from(indices), offsets: Uint32Array.from({ length: indices.length / 3 + 1 }, (_, i) => i * 3) } as unknown as Shape;
}

const meshes = new WeakMap<DocumentData, Map<Shape, string>>();

/** Adds a mesh object; the same shape is one mesh with many users. */
export function addMesh(doc: DocumentData, name: string, shape: Shape, materials: string[]): ObjectData {
  let known = meshes.get(doc);
  if (!known) meshes.set(doc, (known = new Map()));
  let id = known.get(shape);
  if (!id || !doc.meshes[id]) {
    const me = newMeshData(name.replace(/ \d+$/, ''), shape);
    me.materials = materials.map((m) => documentMaterial(doc, m).id);
    doc.meshes[me.id] = me;
    known.set(shape, (id = me.id));
  }
  return link(doc, newObject(uniqueName(doc, name), 'MESH', id));
}

export function link(doc: DocumentData, ob: ObjectData): ObjectData {
  doc.objects[ob.id] = ob;
  doc.object_order.push(ob.id);
  const root = doc.collections[doc.scene.collection];
  (doc.collections[root.children[0]] ?? root).objects.push(ob.id);
  return ob;
}

/** Writes an item into the document, replacing the object `old` when there is one. */
export function writeItem(doc: DocumentData, p: Item, old?: string): ObjectData {
  if (old) removeThing(doc, old);
  const ob = addMesh(doc, p.name, p.shape, p.materials);
  ob.scale = [p.scale, p.scale, p.scale];
  placeObject(ob, p);
  const lamp = p.thing?.light;
  if (lamp) {
    const la = newLight('POINT', `${p.name} light`);
    const c = new Color(lamp.color);
    la.color = [c.r, c.g, c.b];
    la.energy = lamp.power * p.scale * p.scale;
    la.shadow_soft_size = 0.15;
    // shadows of small lamps are drawn six times each frame: too slow without a graphics card
    la.use_shadow = false;
    doc.lights[la.id] = la;
    const lo = link(doc, newObject(uniqueName(doc, `${p.name} light`), 'LIGHT', la.id));
    lo.parent = ob.id;
    lo.location = [0, 0, p.max[2] * lamp.at];
  }
  return ob;
}

/** Moves the object of an item to where the item is, and notes what it is. */
export function placeObject(ob: ObjectData, p: Item) {
  ob.location = [p.x, p.y, p.z];
  ob.rotation_mode = 'XYZ';
  ob.rotation_euler = [0, 0, p.turn];
  if (!p.look) return;
  const note: Note = { look: p.look, group: p.group, lift: p.lift, clear: p.clear, mounted: p.mounted || undefined, on: p.on?.name, level: p.level, spread: p.spread, near: p.near && { name: p.near.item.name, gap: p.near.gap } };
  ob.custom = { ...(ob.custom as Obj), wandesk: JSON.stringify(note) } as never;
}

/** Deletes an object with everything parented to it. */
export function removeThing(doc: DocumentData, id: string) {
  const ids = new Set([id]);
  for (let n = 0; n !== ids.size; ) {
    n = ids.size;
    for (const o of Object.values(doc.objects)) if (o.parent && ids.has(o.parent)) ids.add(o.id);
  }
  deleteObjects(doc, ids);
}
