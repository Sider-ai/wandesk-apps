/**
 * A reading of a floor plan: what each room holds and connects to, and
 * problems that are easy to miss in a drawing.
 */
import { wallAxis, openingSize, hostedBy } from './core/model.js';
import { add, sub, scale, dot, mid, norm, perp, bbox } from './core/geom.js';
import { modelWarnings } from './core/warnings.js';
import { typeLabel } from './model-input.js';

const r0 = (p) => p.map(Math.round);

/** Corners of a rectangle given by its centre, an axis and half sizes, shrunk by a tolerance. */
function box(c, dir, hw, hd, tol = 0) {
  const n = perp(dir);
  const corner = (sx, sy) => add(add(c, scale(dir, sx * (hw - tol))), scale(n, sy * (hd - tol)));
  return [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
}

/** True when two convex polygons overlap. */
function overlaps(p, q) {
  for (const poly of [p, q])
    for (let i = 0; i < poly.length; i++) {
      const axis = perp(sub(poly[(i + 1) % poly.length], poly[i]));
      const span = (pts) => pts.map((v) => dot(v, axis)).reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
      const [a0, a1] = span(p);
      const [b0, b1] = span(q);
      if (a1 <= b0 || b1 <= a0) return false;
    }
  return true;
}

export function planCheck(app, level) {
  const { doc, scene } = app;
  const on = (kind) => doc.all(kind).filter((e) => e.levelId === level.id);
  const issues = [];
  const rooms = on('room').map((el) => ({ el, region: scene.rooms.room(el), name: el.name || el.number, doors: [], windows: 0, open: new Set(), contents: [] }));
  const unnamed = new Map();
  const roomAt = (p) => {
    const region = scene.rooms.regionAt(level.id, p);
    if (!region) return null;
    const known = rooms.find((r) => r.region?.outer === region.outer);
    if (known) return known;
    if (!unnamed.has(region.outer)) unnamed.set(region.outer, { name: `unnamed space at [${r0(p)}]`, unnamed: true });
    return unnamed.get(region.outer);
  };
  const walls = on('wall').map((el) => ({ el, ax: wallAxis(doc, el) }));
  const swings = [];
  const links = [];
  for (const { el: wall, ax } of walls)
    for (const op of hostedBy(doc, wall.id)) {
      const { width } = openingSize(doc, op);
      const c = add(ax.a, scale(ax.dir, op.t));
      const label = `${op.kind} ${op.mark || op.id} at [${r0(c)}]`;
      const reach = ax.half + 200;
      const sides = [1, -1].map((s) => roomAt(add(c, scale(ax.n, s * reach))));
      for (const s of sides) if (s?.unnamed && !issues.includes(`No room placed in the ${s.name}`)) issues.push(`No room placed in the ${s.name}`);
      const passable = op.kind === 'door' || (op.kind === 'opening' && !(+op.sill > 300));
      if (passable) {
        links.push(sides);
        sides.forEach((s, i) => s?.doors?.push(sides[1 - i]?.name ?? 'outside'));
        if (!sides[0] && !sides[1]) issues.push(`${label} has no room on either side`);
        if (sides[0] && sides[0] === sides[1]) issues.push(`${label} has ${sides[0].name} on both sides`);
      } else sides.forEach((s, i) => { if (s?.doors && !sides[1 - i]) s.windows++; });
      if (op.kind === 'window' && sides[0] && sides[1]) issues.push(`${label} is in an inside wall, between ${sides[0].name} and ${sides[1].name}`);
      for (const w of walls) {
        if (w.el === wall || Math.abs(dot(w.ax.dir, ax.dir)) > 0.5) continue;
        for (const end of [w.el.a, w.el.b]) {
          const d = sub(end, ax.a);
          if (Math.abs(dot(d, ax.n)) < ax.half + w.ax.half && Math.abs(dot(d, ax.dir) - op.t) < width / 2 + w.ax.half - 1) issues.push(`${label} cuts into the wall that meets it at [${r0(end)}]`);
        }
      }
      const family = doc.get(op.typeId)?.family;
      if (op.kind === 'door') {
        const side = scale(ax.n, op.flipFacing ? -1 : 1);
        const depth = family === 'single' || family === 'double' ? (family === 'double' ? width / 2 : width) : 0;
        if (depth) swings.push({ label: `${label}`, poly: box(add(c, scale(side, ax.half + depth / 2)), ax.dir, width / 2, depth / 2, 30) });
        // Room to walk through on the other side.
        swings.push({ label: `${label}`, poly: box(add(c, scale(side, -(ax.half + 300))), ax.dir, width / 2, 300, 30) });
      }
    }
  // Spaces joined by a room separation line.
  for (const s of on('roomSeparator')) {
    const n = perp(norm(sub(s.b, s.a)));
    const m = mid(s.a, s.b);
    const [p, q] = [1, -1].map((k) => roomAt(add(m, scale(n, k * 60))));
    if (!p || !q || p === q) continue;
    links.push([p, q]);
    p.open?.add(q.name);
    q.open?.add(p.name);
  }
  const reached = new Set([null]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [p, q] of links) if (reached.has(p) !== reached.has(q)) grew = !!(reached.add(p) && reached.add(q));
  }
  for (const r of rooms) {
    if (!r.region) issues.push(`Room ${r.name} at [${r0(r.el.at)}] is not enclosed by walls`);
    else if (!reached.has(r)) issues.push(`Room ${r.name} cannot be reached from outside through doors, openings or separators`);
  }
  const things = on('component').map((el) => {
    const t = doc.get(el.typeId) ?? {};
    const a = ((+el.rotation || 0) * Math.PI) / 180;
    const z0 = (+t.elevation || 0) + (+el.offset || 0);
    return { el, t, label: `${typeLabel(t)} at [${r0(el.at)}]`, poly: box(el.at, [Math.cos(a), Math.sin(a)], t.width / 2, t.depth / 2, 15), z0, z1: z0 + (+t.height || 0) };
  });
  const seat = (t) => ['chair'].includes(t.family);
  const surface = (t) => ['table', 'desk', 'roundTable'].includes(t.family);
  things.forEach((x, i) => {
    const room = roomAt(x.el.at);
    room?.contents?.push(typeLabel(x.t));
    for (const w of walls) if (overlaps(x.poly, box(mid(w.ax.a, w.ax.b), w.ax.dir, w.ax.length / 2, w.ax.half))) issues.push(`${x.label} runs into the wall from [${r0(w.el.a)}] to [${r0(w.el.b)}]`);
    if (x.z0 < 2000) for (const s of swings) if (overlaps(x.poly, s.poly)) issues.push(`${x.label} blocks ${s.label}`);
    for (const y of things.slice(i + 1)) {
      if (x.z1 <= y.z0 + 1 || y.z1 <= x.z0 + 1) continue;
      if ((seat(x.t) && surface(y.t)) || (seat(y.t) && surface(x.t))) continue;
      if ([x, y].some((v) => v.t.family === 'kitchenSink') && [x, y].some((v) => v.t.family === 'counter')) continue;
      if (overlaps(x.poly, y.poly)) issues.push(`${x.label} overlaps ${y.label}`);
    }
  });
  for (const w of modelWarnings(doc, scene)) if (!/not in a properly enclosed/.test(w.message)) issues.push(`${w.message} (${w.ids.join(', ')})`);
  return {
    level: level.name,
    rooms: rooms.map((r) => {
      const b = r.region && bbox(r.region.outer);
      return { id: r.el.id, name: r.name, number: r.el.number, area_m2: r.region ? Math.round(r.region.area / 1e4) / 100 : null, extent: b ? [r0([b.x0, b.y0]), r0([b.x1, b.y1])] : null, doors_to: r.doors, open_to: [...r.open], outside_windows: r.windows, contents: r.contents };
    }),
    total_room_area_m2: Math.round(rooms.reduce((n, r) => n + (r.region?.area ?? 0), 0) / 1e4) / 100,
    issues: [...new Set(issues)],
  };
}
