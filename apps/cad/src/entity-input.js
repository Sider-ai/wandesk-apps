/**
 * Entities as commands take and return them: points as [x, y] pairs, shapes
 * such as rect and polygon, and plain errors that name the accepted fields.
 */
import { LINEWEIGHTS, TWO_PI, baseProps, tableKey } from './core/schema.js';
import { filletPolyline, splineFromFitPoints, entityBounds, areaOf, lengthOf } from './core/geom/index.js';
import { buildDimension, dimStyleOf } from './core/dims.js';
import { patternNames, getPattern } from './core/hatch/patterns.js';
import { loopFromEntity, polygonPoints } from './editor/commands/util.js';

const PROPS = ['layer', 'color', 'linetype', 'lineweight', 'ltscale'];
export const FIELDS = {
  line: 'x1, y1, x2, y2',
  circle: 'cx, cy, r',
  arc: 'cx, cy, r, start, end',
  point: 'x, y',
  rect: 'x, y, w, h, r?',
  polygon: 'cx, cy, r, sides, rot?',
  polyline: 'points, closed?, width?, r?',
  ellipse: 'cx, cy, rx, ry, rot?',
  spline: 'points, closed?',
  text: 'x, y, h, value, halign?, valign?, rot?, style?, widthFactor?, oblique?',
  mtext: 'x, y, h, value, width?, attach?, rot?, style?, lineSpacing?',
  dimension: 'dimType, x1?, y1?, x2?, y2?, cx?, cy?, r?, lx, ly, rot?, text?, style?, ordAxis?',
  leader: 'points, text?, h?, style?',
  hatch: 'loops, pattern?, scale?, angle?',
  insert: 'name, x, y, sx?, sy?, rot?',
};
const DIM_TYPES = ['horizontal', 'vertical', 'aligned', 'linear', 'radius', 'diameter', 'angular', 'ordinate'];

const names = (type) => FIELDS[type].split(', ').map((f) => f.replace('?', ''));

const TYPES = { points: '[[x, y, bulge?], ...]', closed: 'boolean', dimType: DIM_TYPES.join('|') };
const TEXT = ['value', 'text', 'halign', 'valign', 'style', 'ordAxis'];

/** Argument types of the command that draws one entity of this type. */
export const fieldTypes = (type) =>
  Object.fromEntries(FIELDS[type].split(', ').map((f) => {
    const name = f.replace('?', '');
    return [name, (TYPES[name] ?? (TEXT.includes(name) ? 'string' : 'number')) + (f.endsWith('?') ? '?' : '')];
  }));

const oneOf = (v, list, what) => {
  if (!list.includes(v)) throw new Error(`${what} must be one of ${list.join(', ')}`);
  return v;
};

/** Flat [x, y, bulge, ...] from [[x, y, bulge?], ...]. */
function flat(points, what, min = 2) {
  if (!Array.isArray(points) || points.length < min || !points.every((p) => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite)))
    throw new Error(`${what} must be at least ${min} points: [[x, y], [x, y, bulge], ...]`);
  return points.flatMap(([x, y, b = 0]) => [x, y, b]);
}

const noBulge = (pts) => pts.filter((_, i) => i % 3 < 2);

/** Layer, color, linetype and lineweight given in `src`, checked against the drawing. */
export function checkProps(d, src) {
  const out = {};
  if (src.layer !== undefined) {
    const key = tableKey(d.layers, src.layer);
    if (!key) throw new Error(`No layer "${src.layer}". Layers: ${[...d.layers.keys()].join(', ')}. Create it with layer.add`);
    if (!d.layerEditable(key)) throw new Error(`Layer "${key}" is off, frozen or locked`);
    out.layer = key;
  }
  if (src.color !== undefined) {
    if (!(Number.isInteger(src.color) && src.color >= 0 && src.color <= 256) && !/^#[0-9a-f]{6}$/i.test(src.color))
      throw new Error('color must be an index 1..255 (1 red, 2 yellow, 3 green, 4 cyan, 5 blue, 6 magenta, 7 black/white), 256 (ByLayer) or "#rrggbb"');
    out.color = src.color;
  }
  if (src.linetype !== undefined) {
    const key = /^by(layer|block)$/i.test(src.linetype) ? src.linetype : tableKey(d.linetypes, src.linetype);
    if (!key) throw new Error(`No linetype "${src.linetype}". Linetypes: ${[...d.linetypes.keys()].join(', ')}`);
    out.linetype = key;
  }
  if (src.lineweight !== undefined) {
    if (!(src.lineweight < 0) && !LINEWEIGHTS.includes(src.lineweight))
      throw new Error(`lineweight is in 1/100 mm, one of ${LINEWEIGHTS.join(', ')}`);
    out.lineweight = src.lineweight;
  }
  if (src.ltscale !== undefined) out.ltscale = src.ltscale;
  return out;
}

/** The stored entity for one command input. `base` holds shared properties such as the layer. */
export function toEntity(d, input, base = {}) {
  const { type } = input ?? {};
  if (!Object.hasOwn(FIELDS, type)) throw new Error(`Unknown entity type "${type}". Types: ${Object.keys(FIELDS).join(', ')}`);
  const known = [...names(type), ...PROPS, 'type'];
  const odd = Object.keys(input).filter((k) => !known.includes(k));
  if (odd.length) throw new Error(`${type} does not take ${odd.join(', ')}. Fields: ${FIELDS[type]}`);
  const need = (...keys) => {
    for (const k of keys) if (!Number.isFinite(input[k])) throw new Error(`${type} needs a number for ${k}. Fields: ${FIELDS[type]}`);
  };
  const positive = (...keys) => {
    need(...keys);
    for (const k of keys) if (!(input[k] > 0)) throw new Error(`${type} needs a positive ${k}`);
  };
  const props = { ...baseProps(d.header), ...checkProps(d, { ...base, ...Object.fromEntries(PROPS.flatMap((k) => (input[k] === undefined ? [] : [[k, input[k]]]))) }) };
  const { x, y, cx, cy, r } = input;
  const num = (k, fallback = 0) => (input[k] === undefined ? fallback : (need(k), input[k]));
  const poly = (pts, closed) => ({ ...props, type: 'polyline', pts, closed: !!closed, width: num('width') });
  const rounded = (e) => {
    if (!input.r) return e;
    const out = filletPolyline(e, input.r);
    if (!out) throw new Error('r is too large for these corners');
    return out;
  };
  const style = (table, fallback) => {
    const name = input.style ?? fallback;
    if (!d[table].has(name)) throw new Error(`No style "${name}". Styles: ${[...d[table].keys()].join(', ')}`);
    return name;
  };
  const value = () => {
    if (typeof input.value !== 'string' || !input.value) throw new Error(`${type} needs a string for value`);
    return input.value;
  };
  switch (type) {
    case 'line':
      need('x1', 'y1', 'x2', 'y2');
      return { ...props, type, x1: input.x1, y1: input.y1, x2: input.x2, y2: input.y2 };
    case 'point':
      need('x', 'y');
      return { ...props, type, x, y };
    case 'circle':
      need('cx', 'cy');
      positive('r');
      return { ...props, type, cx, cy, r };
    case 'arc':
      need('cx', 'cy', 'start', 'end');
      positive('r');
      return { ...props, type, cx, cy, r, start: input.start, end: input.end };
    case 'rect': {
      need('x', 'y');
      positive('w', 'h');
      const { w, h } = input;
      const k = num('r');
      if (k < 0 || 2 * k > Math.min(w, h) + 1e-9) throw new Error(`rect r must be between 0 and half the shorter side (${Math.min(w, h) / 2})`);
      const b = Math.tan(Math.PI / 8);
      const pts = k
        ? [x + k, y, 0, x + w - k, y, b, x + w, y + k, 0, x + w, y + h - k, b, x + w - k, y + h, 0, x + k, y + h, b, x, y + h - k, 0, x, y + k, b]
        : [x, y, 0, x + w, y, 0, x + w, y + h, 0, x, y + h, 0];
      return poly(pts, true);
    }
    case 'polygon':
      need('cx', 'cy');
      positive('r');
      if (!(Number.isInteger(input.sides) && input.sides > 2)) throw new Error('polygon needs sides of 3 or more; r is the distance from the center to a corner');
      return poly(polygonPoints({ x: cx, y: cy }, input.sides, r, num('rot')), true);
    case 'polyline':
      return rounded(poly(flat(input.points, 'points'), input.closed));
    case 'ellipse': {
      need('cx', 'cy');
      positive('rx', 'ry');
      const wide = input.rx >= input.ry;
      const a = num('rot') + (wide ? 0 : Math.PI / 2);
      const major = Math.max(input.rx, input.ry);
      return { ...props, type, cx, cy, mx: major * Math.cos(a), my: major * Math.sin(a), ratio: Math.min(input.rx, input.ry) / major, start: 0, end: TWO_PI };
    }
    case 'spline': {
      const fit = noBulge(flat(input.points, 'points'));
      return { ...props, type, ...splineFromFitPoints(fit, !!input.closed), fit, closed: !!input.closed };
    }
    case 'text':
      need('x', 'y');
      positive('h');
      return {
        ...props, type, x, y, h: input.h, rot: num('rot'), value: value(), style: style('textStyles', d.header.textStyle),
        halign: oneOf(input.halign ?? 'left', ['left', 'center', 'right'], 'halign'),
        valign: oneOf(input.valign ?? 'baseline', ['baseline', 'bottom', 'middle', 'top'], 'valign'),
        widthFactor: num('widthFactor', 1), oblique: num('oblique'),
      };
    case 'mtext':
      need('x', 'y');
      positive('h');
      return {
        ...props, type, x, y, h: input.h, rot: num('rot'), value: value(), style: style('textStyles', d.header.textStyle), width: num('width'),
        attach: oneOf(input.attach ?? 'tl', ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'], 'attach'), lineSpacing: num('lineSpacing', 1),
      };
    case 'dimension': {
      const kind = oneOf(input.dimType, DIM_TYPES, 'dimType');
      need('lx', 'ly');
      const { lx, ly } = input;
      const dim = { ...props, type, dimType: kind, x1: 0, y1: 0, x2: 0, y2: 0, x3: 0, y3: 0, x4: 0, y4: 0, lx, ly, rot: num('rot'), text: input.text ?? '', style: style('dimStyles', d.header.dimStyle) };
      if (kind === 'radius' || kind === 'diameter') {
        need('cx', 'cy');
        positive('r');
        const a = Math.atan2(ly - cy, lx - cx);
        return { ...dim, x1: cx, y1: cy, x2: cx + r * Math.cos(a), y2: cy + r * Math.sin(a) };
      }
      need('x1', 'y1', 'x2', 'y2');
      Object.assign(dim, { x1: input.x1, y1: input.y1, x2: input.x2, y2: input.y2 });
      if (kind === 'angular') {
        need('cx', 'cy');
        return { ...dim, x3: cx, y3: cy };
      }
      if (kind === 'ordinate') return { ...dim, ordAxis: oneOf(input.ordAxis, ['x', 'y'], 'ordAxis') };
      if (kind === 'horizontal') return { ...dim, dimType: 'linear', rot: 0 };
      if (kind === 'vertical') return { ...dim, dimType: 'linear', rot: Math.PI / 2 };
      return dim;
    }
    case 'leader':
      return { ...props, type, pts: noBulge(flat(input.points, 'points')), text: input.text ?? '', h: num('h', d.header.textHeight), style: style('dimStyles', d.header.dimStyle) };
    case 'hatch': {
      if (!Array.isArray(input.loops) || !input.loops.length) throw new Error('hatch needs loops: the outer boundary, then holes. Each is [[x, y], ...] or a closed shape such as { type: "circle", cx, cy, r }');
      const loops = input.loops.map((l) => {
        if (Array.isArray(l)) return flat(l, 'each hatch loop', 3);
        const loop = loopFromEntity(toEntity(d, l));
        if (!loop) throw new Error('Each hatch loop must be a closed shape');
        return loop;
      });
      const pattern = String(input.pattern ?? 'LINES').toUpperCase();
      if (!getPattern(pattern)) throw new Error(`No hatch pattern "${pattern}". Patterns: ${patternNames().join(', ')}`);
      return { ...props, type, loops, pattern, scale: num('scale', 1), angle: num('angle') };
    }
    case 'insert': {
      need('x', 'y');
      const name = tableKey(d.blocks, input.name);
      if (!name) throw new Error(`No block "${input.name}". Blocks: ${[...d.blocks.keys()].join(', ') || 'none'}. Define it with block.define`);
      return { ...props, type, name, x, y, sx: num('sx', 1), sy: num('sy', num('sx', 1)), rot: num('rot') };
    }
  }
}

const round = (v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : Array.isArray(v) ? v.map(round) : v);
const pairs = (pts, n) => Array.from({ length: pts.length / n }, (_, i) => pts.slice(i * n, i * n + n)).map((p) => (p[2] === 0 ? p.slice(0, 2) : p));

/** A stored entity without default properties, with points as pairs and its measurements. */
export function describe(d, index, e) {
  const { color, linetype, lineweight, ltscale, pts, x3, y3, x4, y4, knots, ctrl, ...out } = e;
  if (color !== 256) out.color = color;
  if (linetype !== 'ByLayer') out.linetype = linetype;
  if (lineweight !== -1) out.lineweight = lineweight;
  if (ltscale !== 1) out.ltscale = ltscale;
  if (pts) out.points = pairs(pts, e.type === 'leader' ? 2 : 3);
  if (e.type === 'dimension') {
    out.shows = buildDimension(e, dimStyleOf(d, e.style), d.header).text?.value;
    if (e.dimType === 'angular') Object.assign(out, { cx: x3, cy: y3 });
  }
  if (e.type === 'polyline') {
    const box = entityBounds(e);
    out.size = [box[2] - box[0], box[3] - box[1]];
    out.length = lengthOf(e);
    if (e.closed) out.area = Math.abs(areaOf(e));
  }
  const bounds = index.bounds(e.id);
  if (bounds) out.bounds = bounds;
  for (const k in out) out[k] = round(out[k]);
  return out;
}
