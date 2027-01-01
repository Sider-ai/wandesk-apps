// Looks a scene over the way a careful person would: is everything in the picture, on the ground,
// apart from each other, turned the right way, and does it have a material?
import { Vector3 } from 'three';
import type { App } from '../../app/app';
import { castRay, measure, solids, type Solid } from './view';
import { gapBetween, needed, rect, turnTo, type Item } from './layout';
import { sceneItems } from './items';
import { same } from './args';

const r2 = (x: number) => Math.round(x * 100) / 100;

/** What seats should be turned to. */
const FACED = /table|desk|counter|campfire|tv/;

export interface Report {
  things: { name: string; at: number[]; size: number[]; turn: number; on?: string; faces?: string; inPicture: string; visible: number }[];
  problems: string[];
}

/** Height of the gap under a thing, and what is below it. */
function gapUnder(all: Solid[], s: Solid): { gap: number; over: string } | null {
  const low = s.box.min.z;
  const feet: Vector3[] = [];
  for (const q of s.queries)
    for (let i = 0; i < q.positions.length; i += 3) if (q.positions[i + 2] < low + 0.03) feet.push(new Vector3().fromArray(q.positions, i));
  let gap = Infinity,
    over = 'nothing';
  const step = Math.max(1, Math.floor(feet.length / 16));
  for (let i = 0; i < feet.length; i += step) {
    // from a little above, so that a foot sunk into the ground counts as standing
    const from = feet[i].clone();
    from.z += Math.min(0.25, (s.box.max.z - low) * 0.5);
    const hit = castRay(all, from, new Vector3(0, 0, -1), 1000, s);
    if (hit && hit.distance - (from.z - feet[i].z) < gap) (gap = hit.distance - (from.z - feet[i].z)), (over = hit.solid.name);
  }
  return { gap, over };
}

const touches = (a: Solid, b: Solid) => a !== b && a.box.clone().expandByScalar(0.03).intersectsBox(b.box);

/** `include`: the things the picture is meant to show (all when null). */
export function checkScene(app: App, include: string[] | null = null): Report {
  const all = solids(app);
  const items = sceneItems(app);
  const itemOf = (s: Solid) => items.find((p) => p.id === s.ob.id);
  const things = all.filter((s) => !s.shell);
  const problems: string[] = [];
  const hasGround = all.some((s) => s.shell);
  const out: Report['things'] = [];
  const camera = !!app.doc.scene.camera && !!app.graph.get(app.doc.scene.camera);
  if (!camera) problems.push('there is no camera: run scene.camera');
  const outside: string[] = [];
  for (const s of things) {
    const p = itemOf(s);
    const seen = camera ? measure(app, all, s) : null;
    const wanted = !include || include.some((n) => same(s.name, n));
    if (seen && seen.frame !== 'yes') {
      if (wanted) outside.push(`${s.name} (${seen.frame})`);
    } else if (wanted && seen && seen.visible < 0.3) problems.push(`${s.name}: ${seen.visible < 0.05 ? 'hidden' : 'mostly hidden'} behind ${seen.hiddenBy}. Move one of them, or give scene.camera another "look"`);
    // standing
    const held = p?.item.thing?.wall !== undefined || p?.item.thing?.hang;
    const under = gapUnder(all, s);
    const floating = under && under.gap > 0.04 && !held;
    const leaning = floating && all.some((o) => !o.shell && touches(s, o) && o.box.min.z < s.box.min.z + 0.02);
    if (floating && !leaning && (hasGround || s.box.min.z > 0.04)) problems.push(`${s.name}: floats ${under.gap === Infinity ? 'over nothing' : `${under.gap.toFixed(2)} m above ${under.over}`}`);
    if (under && under.gap < -0.02 && under.gap < -0.35 * (s.box.max.z - s.box.min.z)) problems.push(`${s.name}: sunk ${(-under.gap).toFixed(2)} m into ${under.over}`);
    // material
    const bare = s.objects.filter((ob) => { const d = app.doc.meshes[ob.data ?? ''] ?? app.doc.curves[ob.data ?? '']; const slots = (d as { materials?: (string | null)[] } | undefined)?.materials ?? []; return !slots.some((m, i) => (ob.material_slots_link?.[i] === 'OBJECT' ? ob.object_materials?.[i] : m)); });
    if (bare.length) problems.push(`${s.name}: no material${bare.length > 1 || bare[0].name !== s.name ? ` on ${bare.slice(0, 5).map((o) => o.name).join(', ')}` : ''}`);
    const size = s.box.getSize(new Vector3());
    const entry: Report['things'][number] = {
      name: s.name,
      at: (p ? [p.item.x, p.item.y, p.item.z] : s.box.getCenter(new Vector3()).setZ(s.box.min.z).toArray()).map(r2),
      size: size.toArray().map(r2),
      turn: p ? Math.round((((p.item.turn * 180) / Math.PI) % 360) + 360) % 360 : 0,
      ...(p?.item.on ? { on: p.item.on.name } : {}),
      inPicture: seen?.frame ?? 'no camera',
      visible: r2(seen?.visible ?? 0),
    };
    if (p?.item.thing?.seat) {
      const target = seatTarget(p.item, items.map((x) => x.item));
      if (target) {
        const ok = target.off < Math.PI / 2;
        if (ok) entry.faces = target.item.name;
        else problems.push(`${s.name}: its back is to ${target.item.name}. Set "face": "${target.item.name}"`);
      }
    }
    out.push(entry);
  }
  if (outside.length) problems.unshift(`Not wholly in the picture: ${outside.join(', ')}. Run scene.camera to fit everything`);
  // pairs: only of things whose make is known; loose pieces of a model touch on purpose
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i].item,
        b = items[j].item;
      const need = a.look && b.look ? needed(a, b) : null;
      if (need === null || need <= 0) continue;
      const gap = gapBetween(a, b);
      // a rectangle around a leaning tree says little: only real contact counts for things without a need for space
      if (gap < -0.02 && Math.max(a.clear, b.clear) === 0 && (a.thing?.natural || b.thing?.natural) && gap > -0.25) continue;
      if (gap < Math.min(need, 0.01) - 0.012) problems.push(`${a.name} and ${b.name} run into each other by ${(-gap).toFixed(2)} m`);
      else if (gap < need - 0.05) problems.push(`${a.name} is only ${Math.max(0, gap).toFixed(2)} m from ${b.name}; leave ${need.toFixed(1)} m`);
    }
  return { things: out, problems };
}

/** What a seat is turned to, or else the nearest thing it should be turned to, and how far off its front points. */
function seatTarget(seat: Item, items: Item[]): { item: Item; off: number } | null {
  let best: { item: Item; off: number; gap: number } | null = null;
  const from = rect(seat);
  // what it was placed at comes first
  const own = seat.near?.item;
  for (const o of [...items].sort((a, b) => Number(b === own) - Number(a === own))) {
    if (o === seat || o.on || !FACED.test(o.look?.type ?? '')) continue;
    const gap = gapBetween(seat, o);
    if (gap > 2) continue;
    const r = rect(o);
    const off = turnTo(r.x - from.x, r.y - from.y) - seat.turn;
    const now = { item: o, gap, off: Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) };
    const turned = (t: typeof now) => t.off < Math.PI / 3;
    if (!best || (turned(now) === turned(best) ? gap < best.gap && best.item !== own : turned(now))) best = now;
  }
  return best;
}

