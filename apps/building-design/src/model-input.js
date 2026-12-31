/**
 * Elements described in plain terms (points in plan, type names) turned into
 * stored model elements. Used by the model.add command.
 */
import { newId } from './core/doc.js';
import { wallAxis, openingSize, hostedBy } from './core/model.js';
import { nextMark, nextRoomNumber, nextGridName } from './core/ops.js';
import { dimRefPoint } from './core/plan.js';
import { add, sub, scale, dot, dist, norm, mid, offsetPolygon, pointInPolygon, signedArea } from './core/geom.js';

const ANY = ['kind', 'level'];
const NAMED = ['mark', 'comments'];
/** Fields each kind takes. */
export const KINDS = {
  wall: ['points', 'closed', 'type', 'height', 'baseOffset', 'locationLine'],
  door: ['at', 'wall', 'type', 'width', 'height', 'into', 'hinge'],
  window: ['at', 'wall', 'type', 'width', 'height', 'sill'],
  opening: ['at', 'wall', 'width', 'height', 'sill'],
  room: ['at', 'name', 'number'],
  roomSeparator: ['points', 'closed'],
  floor: ['boundary', 'holes', 'type', 'offset'],
  ceiling: ['boundary', 'holes', 'type', 'offset'],
  roof: ['boundary', 'type', 'slope', 'gables', 'overhang', 'offset'],
  column: ['at', 'type', 'rotation', 'height'],
  beam: ['a', 'b', 'type', 'offset'],
  stair: ['a', 'b', 'type', 'width', 'shape', 'turn', 'height'],
  railing: ['points', 'closed', 'type', 'offset'],
  component: ['at', 'type', 'size', 'back', 'rotation', 'offset'],
  grid: ['a', 'b', 'name'],
  dimension: ['points', 'line', 'view'],
  text: ['at', 'text', 'size', 'rotation', 'align', 'view'],
};
const TYPE_KIND = { wall: 'wallType', door: 'doorType', window: 'windowType', floor: 'floorType', ceiling: 'ceilingType', roof: 'roofType', column: 'columnType', beam: 'beamType', stair: 'stairType', railing: 'railingType', component: 'componentType' };
const BACK = { north: 0, west: 90, south: 180, east: -90 };

export const typeLabel = (t) => (t.familyName ? `${t.familyName} ${t.name}` : t.name);

function point(v, what) {
  if (!Array.isArray(v) || v.length < 2 || !v.slice(0, 2).every((n) => typeof n === 'number' && Number.isFinite(n))) throw new Error(`${what} must be a plan point [x, y] in mm`);
  return [v[0], v[1]];
}

function pointList(v, what, min) {
  if (!Array.isArray(v) || v.length < min) throw new Error(`${what} must be a list of at least ${min} points [[x, y], ...] in mm`);
  return v.map((p, i) => point(p, `${what}[${i}]`));
}

function num(v, what, { min = -Infinity, fallback } = {}) {
  if (v == null) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min) throw new Error(`${what} must be a number${min > -Infinity ? ` of at least ${min}` : ''}`);
  return v;
}

/** Listed types of an element kind matching a text, best first. */
export function matchTypes(doc, kind, text) {
  const all = doc.all(TYPE_KIND[kind]);
  if (!text) return all;
  const q = String(text).toLowerCase().trim();
  const exact = all.filter((t) => t.id === text || typeLabel(t).toLowerCase() === q || t.name.toLowerCase() === q || t.familyName?.toLowerCase() === q);
  if (exact.length) return exact;
  const words = q.split(/[\s,/-]+/).filter(Boolean);
  return all.filter((t) => words.every((w) => `${t.id} ${typeLabel(t)}`.toLowerCase().includes(w)));
}

function findType(app, kind, text, wanted) {
  const { doc } = app;
  if (text == null && wanted == null) return app.currentType(kind);
  const list = matchTypes(doc, kind, text);
  if (!list.length) {
    const names = doc.all(TYPE_KIND[kind]).map(typeLabel);
    throw new Error(`No ${kind} type matches "${text}". Use one of: ${[...new Set(names)].slice(0, 60).join('; ')}`);
  }
  return wanted == null ? list[0] : [...list].sort((a, b) => Math.abs(a.width - wanted) - Math.abs(b.width - wanted))[0];
}

export function levelNamed(doc, name) {
  const levels = doc.levels();
  if (name == null) return levels[0];
  const q = String(name).toLowerCase();
  const l = levels.find((x) => x.id === name || x.name.toLowerCase() === q);
  if (!l) throw new Error(`No level "${name}". Levels: ${levels.map((x) => x.name).join(', ')}`);
  return l;
}

function hostWall(doc, level, at, wallId, width) {
  let best = null;
  for (const w of doc.all('wall')) {
    if (wallId ? w.id !== wallId : w.levelId !== level.id) continue;
    if (doc.get(w.typeId)?.curtain) continue;
    const ax = wallAxis(doc, w);
    const d = sub(at, ax.a);
    const t = dot(d, ax.dir);
    const off = Math.hypot(dot(d, ax.n), Math.max(0, -t, t - ax.length));
    if (!best || off < best.off) best = { wall: w, ax, t, off };
  }
  if (!best) throw new Error(wallId ? `No wall ${wallId}` : `No walls on ${level.name} to put it in. Add the walls first`);
  if (best.off > best.ax.half + 50) {
    const near = add(best.ax.a, scale(best.ax.dir, Math.max(0, Math.min(best.ax.length, best.t))));
    throw new Error(`at [${at}] is not on a wall. The nearest wall point is [${near.map(Math.round)}], ${Math.round(best.off)} mm away`);
  }
  const { ax, t, wall } = best;
  const ends = `the wall runs from [${ax.a.map(Math.round)}] to [${ax.b.map(Math.round)}]`;
  if (t < width / 2 - 1 || t > ax.length - width / 2 + 1) throw new Error(`${Math.round(width)} mm wide at [${at}] runs past the end of the wall; ${ends}`);
  for (const other of hostedBy(doc, wall.id)) {
    const ow = openingSize(doc, other).width;
    if (Math.abs(other.t - t) < (ow + width) / 2 - 1) throw new Error(`${Math.round(width)} mm wide at [${at}] overlaps the ${other.kind} centred at [${add(ax.a, scale(ax.dir, other.t)).map(Math.round)}], ${Math.round(ow)} mm wide`);
  }
  return best;
}

/** The plan a level's annotations go on, or the named view. */
export function annotationView(app, level, name) {
  if (name != null) return viewNamed(app.doc, name);
  return app.doc.all('plan').find((v) => v.levelId === level.id && !v.calloutOf);
}

export function viewNamed(doc, name) {
  const views = doc.filter((v) => ['plan', 'ceilingPlan', 'areaPlan', 'view3d', 'elevation', 'section', 'sheet', 'schedule', 'drafting', 'legend'].includes(v.kind));
  const q = String(name).toLowerCase();
  const order = ['plan', 'view3d', 'sheet', 'section', 'elevation'];
  const rank = (v) => (order.indexOf(v.kind) + 1 || 9);
  const hit = views.filter((v) => v.id === name || v.name.toLowerCase() === q || v.number?.toLowerCase() === q).sort((a, b) => rank(a) - rank(b))[0];
  if (!hit) throw new Error(`No view "${name}". Views: ${views.map((v) => (v.kind === 'sheet' ? `${v.number} (sheet)` : `${v.name}${v.kind === 'ceilingPlan' ? ' (ceiling plan, use its id ' + v.id + ')' : ''}`)).join(', ')}`);
  return hit;
}

/** Tie a dimension point to the wall face, wall centre or opening edge it lies on, so the dimension follows edits. */
function dimensionRef(app, level, at, dir) {
  const { doc } = app;
  const close = (r) => dist(dimRefPoint(doc, app.scene.walls, r, dir), at) < 1;
  for (const w of doc.all('wall')) {
    if (w.levelId !== level?.id) continue;
    const ax = wallAxis(doc, w);
    const t = dot(sub(at, ax.a), ax.dir);
    const off = Math.abs(dot(sub(at, ax.a), ax.n));
    if (off > ax.half + 1 || t < -ax.half - 300 || t > ax.length + 300) continue;
    if (Math.abs(dot(ax.dir, dir)) < 0.02)
      for (const ref of ['left', 'right', 'center']) if (close({ at, id: w.id, ref })) return { at, id: w.id, ref };
    if (Math.abs(dot(ax.dir, dir)) > 0.999)
      for (const h of hostedBy(doc, w.id)) for (const ref of ['left', 'right', 'center']) if (close({ at, id: h.id, ref })) return { at, id: h.id, ref };
  }
  return { at };
}

export function dimension(app, level, view, points, line) {
  let dir = norm(sub(points.at(-1), points[0]));
  if (dist(points.at(-1), points[0]) < 1) throw new Error('points of a dimension must not coincide');
  // Points on different wall lines still measure along x or y.
  if (Math.abs(dir[0]) > 0.94 && Math.abs(dir[0]) < 1) dir = [Math.sign(dir[0]), 0];
  else if (Math.abs(dir[1]) > 0.94 && Math.abs(dir[1]) < 1) dir = [0, Math.sign(dir[1])];
  return { kind: 'dimension', viewId: view.id, refs: points.map((p) => dimensionRef(app, level, p, dir)), dir, line };
}

/** Add one described element to the document (inside a transaction). Returns the elements made. */
export function addElement(app, input, common) {
  const { doc } = app;
  const e = { ...common, ...input };
  const fields = KINDS[e.kind];
  if (!fields) throw new Error(`Unknown kind "${e.kind}". Use one of: ${Object.keys(KINDS).join(', ')}`);
  const allowed = [...ANY, ...fields, ...NAMED];
  const odd = Object.keys(input).filter((k) => !allowed.includes(k));
  if (odd.length) throw new Error(`does not take ${odd.join(', ')}. Fields: ${fields.join(', ')}, level, mark, comments`);
  const level = levelNamed(doc, e.level);
  const above = doc.levelAbove(level.id);
  const { kind } = e;
  const extra = Object.fromEntries(NAMED.filter((k) => input[k] != null).map((k) => [k, String(input[k])]));
  const type = TYPE_KIND[kind] ? findType(app, kind, e.type, kind === 'door' || kind === 'window' ? num(e.width, 'width', { min: 100 }) : undefined) : null;
  const put = (el) => doc.add({ kind, ...(type ? { typeId: type.id } : {}), ...el, ...extra });
  const height = num(e.height, 'height', { min: 1 });
  const segments = () => {
    const pts = pointList(e.points, 'points', 2);
    const segs = pts.slice(1).map((p, i) => [pts[i], p]);
    if (e.closed && pts.length > 2) segs.push([pts.at(-1), pts[0]]);
    if (segs.some(([a, b]) => dist(a, b) < 1)) throw new Error('points must not repeat; use closed: true to return to the first point');
    return segs;
  };
  switch (kind) {
    case 'wall': {
      const line = e.locationLine ?? 'center';
      if (!['center', 'exterior', 'interior'].includes(line)) throw new Error('locationLine must be center, exterior or interior');
      const vertical = { baseOffset: num(e.baseOffset, 'baseOffset', { fallback: 0 }), topLevelId: height ? null : above?.id ?? null, topOffset: 0, height: height ?? 3000 };
      return segments().map(([a, b]) => put({ levelId: level.id, a, b, ...vertical, locationLine: line, joinA: true, joinB: true, roomBounding: true }));
    }
    case 'roomSeparator':
      return segments().map(([a, b]) => put({ levelId: level.id, a, b }));
    case 'door':
    case 'window':
    case 'opening': {
      const at = point(e.at, 'at');
      const el = { typeId: type?.id };
      if (kind === 'opening') Object.assign(el, { width: num(e.width, 'width', { min: 100, fallback: 1000 }), height: height ?? 2100, sill: num(e.sill, 'sill', { min: 0, fallback: 0 }) });
      else {
        if (e.width != null && e.width !== type.width) el.width = e.width;
        if (height && height !== type.height) el.height = height;
        if (kind === 'window' && e.sill != null) el.sill = num(e.sill, 'sill', { min: 0 });
      }
      const { width } = openingSize(doc, { kind, ...el });
      const { wall, ax, t } = hostWall(doc, level, at, e.wall, width);
      el.hostId = wall.id;
      el.t = Math.max(width / 2, Math.min(ax.length - width / 2, t));
      if (kind !== 'opening') {
        const o = add(ax.a, scale(ax.dir, el.t));
        el.flipFacing = e.into != null && dot(sub(point(e.into, 'into'), ax.a), ax.n) < 0;
        el.flipHand = e.hinge != null && dot(sub(point(e.hinge, 'hinge'), o), ax.dir) > 0;
        if (!extra.mark) el.mark = nextMark(doc, kind);
      }
      return [put(el)];
    }
    case 'room':
      return [put({ levelId: level.id, at: point(e.at, 'at'), name: e.name != null ? String(e.name) : 'Room', number: e.number != null ? String(e.number) : nextRoomNumber(doc, level.id), upperOffset: 2700 })];
    case 'floor':
    case 'ceiling':
      return [put({ levelId: level.id, boundary: pointList(e.boundary, 'boundary', 3), holes: (e.holes ?? []).map((h, i) => pointList(h, `holes[${i}]`, 3)), offset: num(e.offset, 'offset', { fallback: kind === 'ceiling' ? 2700 : 0 }) })];
    case 'roof': {
      let boundary = pointList(e.boundary, 'boundary', 3);
      const slope = num(e.slope, 'slope', { min: 0, fallback: 0 });
      if (slope > 80) throw new Error('slope is in degrees, up to 80');
      const gables = e.gables ?? [];
      if (!Array.isArray(gables) || gables.some((i) => !Number.isInteger(i) || i < 0 || i >= boundary.length)) throw new Error('gables must list boundary edge numbers; edge 0 runs from point 0 to point 1');
      const slopes = boundary.map((_, i) => (slope && !gables.includes(i) ? slope : null));
      if (slope && !slopes.some(Boolean)) throw new Error('At least one edge must slope; leave it out of gables');
      if (e.overhang) {
        if (signedArea(boundary) < 0) {
          boundary = [...boundary].reverse();
          slopes.push(...slopes.splice(0, slopes.length).reverse());
          slopes.push(slopes.shift());
        }
        const grown = offsetPolygon(boundary, num(e.overhang, 'overhang', { min: 0 }));
        if (grown.length !== boundary.length) throw new Error('overhang does not work on such a sharp corner; give the eaves line as boundary instead');
        boundary = grown;
      }
      // An overhang continues the slope down past the wall line.
      const offset = num(e.offset, 'offset', { fallback: 0 }) - (e.overhang ?? 0) * Math.tan((slope * Math.PI) / 180);
      const roof = put({ levelId: above?.id ?? level.id, boundary, slopes, baseOffset: above ? offset : 3000 + offset });
      // Walls under a sloping roof rise to meet it.
      if (slope) for (const w of doc.all('wall')) if (w.levelId === level.id && w.topLevelId && pointInPolygon(mid(w.a, w.b), boundary)) doc.update(w.id, { attachTopId: roof.id });
      return [roof];
    }
    case 'column':
      return [put({ levelId: level.id, at: point(e.at, 'at'), rotation: num(e.rotation, 'rotation', { fallback: 0 }), baseOffset: 0, topLevelId: height ? null : above?.id ?? null, topOffset: 0, height: height ?? 3000 })];
    case 'beam':
      return [put({ levelId: level.id, a: point(e.a, 'a'), b: point(e.b, 'b'), offset: num(e.offset, 'offset', { fallback: above ? above.elevation - level.elevation : 3000 }) })];
    case 'stair': {
      const shape = e.shape ?? 'straight';
      if (!['straight', 'l', 'u'].includes(shape)) throw new Error('shape must be straight, l or u');
      if (e.turn != null && !['left', 'right'].includes(e.turn)) throw new Error('turn must be left or right');
      return [put({ levelId: level.id, topLevelId: height ? null : above?.id ?? null, baseOffset: 0, topOffset: 0, height: height ?? 3000, a: point(e.a, 'a'), b: point(e.b, 'b'), width: num(e.width, 'width', { min: 300, fallback: +type?.width || 1000 }), railings: true, shape, turn: e.turn ?? 'left' })];
    }
    case 'railing': {
      const path = pointList(e.points, 'points', 2);
      if (e.closed) path.push(path[0]);
      return [put({ levelId: level.id, path, offset: num(e.offset, 'offset', { fallback: 0 }) })];
    }
    case 'component': {
      if (e.type == null) throw new Error('component needs a type, such as "Sofa". List them with query.types {kind: "component"}');
      let use = type;
      if (e.size != null) {
        if (!Array.isArray(e.size) || e.size.length < 2 || e.size.some((v) => !(v > 0))) throw new Error('size must be [width, depth] or [width, depth, height] in mm');
        const [width, depth, h = type.height] = e.size;
        const name = `${width} x ${depth} x ${h} mm`;
        use = doc.find((t) => t.kind === 'componentType' && t.family === type.family && t.familyName === type.familyName && t.width === width && t.depth === depth && t.height === h) ?? doc.add({ ...type, id: newId('t'), name, width, depth, height: h });
      }
      if (e.back != null && !(e.back in BACK)) throw new Error('back is the side that stands against the wall: north, south, east or west');
      return [put({ typeId: use.id, levelId: level.id, at: point(e.at, 'at'), rotation: e.back != null ? BACK[e.back] : num(e.rotation, 'rotation', { fallback: 0 }), offset: num(e.offset, 'offset', { fallback: 0 }) })];
    }
    case 'grid': {
      const grids = doc.all('grid');
      return [put({ a: point(e.a, 'a'), b: point(e.b, 'b'), name: e.name != null ? String(e.name) : grids.length ? nextGridName(doc, grids.at(-1).name) : '1', bubbles: 'both' })];
    }
    case 'dimension': {
      const view = annotationView(app, level, e.view);
      return [put(dimension(app, level, view, pointList(e.points, 'points', 2), point(e.line, 'line')))];
    }
    case 'text': {
      if (typeof e.text !== 'string' || !e.text) throw new Error('text must be a string');
      return [put({ viewId: annotationView(app, level, e.view).id, at: point(e.at, 'at'), text: e.text, size: num(e.size, 'size', { min: 0.5, fallback: 2.5 }), rotation: num(e.rotation, 'rotation', { fallback: 0 }), align: e.align ?? 'left', leaders: [] })];
    }
  }
}
