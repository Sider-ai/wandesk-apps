// Chooses board positions for components that have none yet.

import { mm } from '../core/units.js';
import { rotate } from '../core/geom.js';
import { pcbBounds } from './pcb.js';

const EDGE = mm(0.8), GAP = mm(0.6), STEP = mm(1);

/** Board size in mm that leaves room to route these components. */
export function suggestedSize(comps, lib) {
  let area = 0, side = 0;
  for (const c of comps) {
    const b = pcbBounds({ ...c, x: 0, y: 0 }, lib), w = (b.maxX - b.minX) / 1e6 + 1.5, h = (b.maxY - b.minY) / 1e6 + 1.5;
    area += w * h;
    side = Math.max(side, Math.min(w, h) + 2);
  }
  const height = Math.max(side, Math.sqrt(area * 1.9 * 0.7));
  const width = Math.max(height, area * 1.9 / height);
  return [Math.ceil(width / 5) * 5, Math.ceil(height / 5) * 5];
}

/**
 * Finds a free spot for every component in `todo` close to what it connects to,
 * with connectors along the edge. Returns Map id -> { x, y, rot }, or throws when one does not fit.
 */
export function arrangeBoard(todo, fixed, lib, box, weak) {
  const placed = fixed.map((c) => ({ c, box: pcbBounds(c, lib) }));
  const padsOf = (c) => (lib[c.comp].footprint?.pads || []).map((p) => {
    const [x, y] = rotate(p.x * (c.side === 'bottom' ? -1 : 1), p.y, c.rot || 0);
    return { net: c.padNets?.[p.num], x: c.x + x, y: c.y + y };
  }).filter((p) => p.net);
  const nets = new Map();
  const note = (c) => { for (const p of padsOf(c)) { if (!nets.has(p.net)) nets.set(p.net, []); nets.get(p.net).push({ ...p, chip: !isEdge(c) && lib[c.comp].footprint.pads.length > 2 }); } };
  const isEdge = (c) => /^(J|BT|SW|RV)\d/.test(c.designator);
  for (const c of fixed) note(c);
  const size = (c) => { const b = pcbBounds({ ...c, x: 0, y: 0 }, lib); return (b.maxX - b.minX) * (b.maxY - b.minY); };
  const links = (c) => padsOf({ ...c, x: 0, y: 0 }).filter((p) => nets.has(p.net) && !weak(p.net)).length;
  const left = [...todo], out = new Map();
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  while (left.length) {
    // The largest inner part first, then always the one with most connections to what is placed.
    left.sort((a, b) => links(b) - links(a) || Number(isEdge(a)) - Number(isEdge(b)) || size(b) - size(a) || a.designator.localeCompare(b.designator));
    const c = left.shift();
    let best = null;
    for (const rot of [0, 90, 180, 270]) {
      const probe = { ...c, x: 0, y: 0, rot }, pb = pcbBounds(probe, lib), pads = padsOf(probe);
      // A decoupling capacitor belongs beside the supply pin of a chip, not beside any part on that net.
      const decoupling = pads.length === 2 && pads.every((p) => weak(p.net));
      for (let x = Math.ceil((box.minX + EDGE - pb.minX) / STEP) * STEP; x + pb.maxX <= box.maxX - EDGE; x += STEP) {
        for (let y = Math.ceil((box.minY + EDGE - pb.minY) / STEP) * STEP; y + pb.maxY <= box.maxY - EDGE; y += STEP) {
          const b = { minX: pb.minX + x, minY: pb.minY + y, maxX: pb.maxX + x, maxY: pb.maxY + y };
          if (placed.some((p) => b.minX < p.box.maxX + GAP && b.maxX > p.box.minX - GAP && b.minY < p.box.maxY + GAP && b.maxY > p.box.minY - GAP)) continue;
          let cost = 0;
          for (const p of pads) {
            const all = nets.get(p.net) || [], chips = decoupling ? all.filter((q) => q.chip) : [];
            const others = chips.length ? chips : all;
            if (others.length) cost += Math.min(...others.map((q) => Math.abs(q.x - p.x - x) + Math.abs(q.y - p.y - y))) * (weak(p.net) && !chips.length ? 0.3 : 1);
          }
          const edge = Math.min(b.minX - box.minX, box.maxX - b.maxX, b.minY - box.minY, box.maxY - b.maxY);
          cost += isEdge(c) ? edge * 4 : (Math.abs((b.minX + b.maxX) / 2 - cx) + Math.abs((b.minY + b.maxY) / 2 - cy)) * 0.15;
          if (rot >= 180) cost += mm(0.2);
          if (!best || cost < best.cost) best = { cost, x, y, rot, box: b };
        }
      }
    }
    if (!best) throw new Error(`${c.designator} does not fit on a ${(box.maxX - box.minX) / 1e6} x ${(box.maxY - box.minY) / 1e6} mm board. Use a larger width and height, or smaller packages.`);
    out.set(c.id, { x: best.x, y: best.y, rot: best.rot });
    placed.push({ c, box: best.box });
    note({ ...c, x: best.x, y: best.y, rot: best.rot });
  }
  return out;
}
