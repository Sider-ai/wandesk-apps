import { createRegistry } from '../../../shared/command-registry.js';
import { UNITS, UNIT_MM, baseProps, defaultLayer, tableKey } from './core/schema.js';
import { fillet, filletPolyline, mirror, multiply, offsetEntity, rotate, scale as scaling, transformEntity, translate } from './core/geom/index.js';
import { measureText, textBounds } from './core/text/layout.js';
import { buildDimension, buildLeader, dimStyleOf } from './core/dims.js';
import { PAPER_SIZES, pageSize } from './io/export/plot.js';
import { exportPdf } from './io/export/pdf.js';
import { exportPng } from './io/export/raster.js';
import { exportSvg } from './io/export/svg.js';
import { recordDrawing } from './ui/dialogs.js';
import * as storage from './io/storage.js';
import { baseName, fileKind } from './io/native.js';
import { FIELDS, checkProps, describe, fieldTypes, toEntity } from './entity-input.js';

const ISO = ['A4', 'A3', 'A2', 'A1', 'A0'];
const round = (b) => b?.map((v) => Math.round(v * 1e4) / 1e4) ?? null;
const dataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** Bounds of the text of a note, dimension or leader, or null. */
function textBox(d, e) {
  if (e.type === 'text' || e.type === 'mtext') return textBounds(e, d.textStyles.get(e.style));
  if (e.type !== 'dimension' && e.type !== 'leader') return null;
  const style = dimStyleOf(d, e.style);
  const { text } = e.type === 'leader' ? buildLeader(e, style) : buildDimension(e, style, d.header);
  return text ? textBounds({ type: 'text', ...text }, style.font) : null;
}

/** True when a recorded line passes through a box. */
function crosses({ pts, closed }, x0, y0, x1, y1) {
  const n = pts.length / 2;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const [ax, ay] = [pts[2 * i], pts[2 * i + 1]];
    const [dx, dy] = [pts[2 * j] - ax, pts[2 * j + 1] - ay];
    let t0 = 0, t1 = 1;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (p === 0) { if (q < 0) t1 = -1; }
      else if (p < 0) t0 = Math.max(t0, q / p);
      else t1 = Math.min(t1, q / p);
    }
    if (t0 < t1) return true;
  }
  return false;
}

export function cadCommands(app) {
  function drawing() {
    if (!app.doc) throw new Error('Open a drawing or run project.new');
    return app.doc.drawing;
  }
  function extents() {
    return round(app.doc.index.extents());
  }
  function overview() {
    const d = app.doc?.drawing;
    return { docName: app.doc?.name ?? 'Untitled', path: app.doc?.file?.path ?? null, layers: d ? [...d.layers.keys()] : [],
      entities: d?.entities.size ?? 0, extents: d ? extents() : null, units: d?.header.units, layer: d?.header.clayer };
  }
  /** Run an edit as one undo step; the objects it returns are reported by id. */
  function edit(label, fn) {
    const d = drawing();
    const made = d.transaction(label, () => fn(d));
    return { ids: made.map((e) => e.id), extents: extents() };
  }
  function entities(ids) {
    const d = drawing();
    if (!Array.isArray(ids) || !ids.length) throw new Error('ids must be a list of entity ids, as returned by draw.add or entity.list');
    return ids.map((id) => {
      const e = d.get(id);
      if (!e) throw new Error(`No entity ${id}. Use entity.list`);
      if (!d.layerEditable(e.layer)) throw new Error(`Entity ${id} is on layer "${e.layer}", which is off, frozen or locked`);
      return e;
    });
  }
  function setLayers(d, list) {
    for (const input of list) {
      const { name, current, ...props } = input ?? {};
      if (typeof name !== 'string' || !name.trim()) throw new Error('Each layer needs a name');
      const odd = Object.keys(props).filter((k) => !['color', 'linetype', 'lineweight', 'on', 'locked', 'plot'].includes(k));
      if (odd.length) throw new Error(`Layers do not take ${odd.join(', ')}. Fields: name, color, linetype, lineweight, on, locked, plot, current`);
      const key = tableKey(d.layers, name) ?? name;
      const { color, linetype, lineweight } = props;
      d.setTable('layers', key, { ...(d.layers.get(key) ?? defaultLayer(key)), ...props, ...checkProps(d, { color, linetype, lineweight }) });
      if (current) d.setHeader({ clayer: key });
    }
  }
  function filePath(path, kinds) {
    const ext = String(path ?? '').toLowerCase().match(/\.(\w+)$/)?.[1];
    if (!kinds.includes(ext)) throw new Error(`path must be a file such as "/Documents/part.${kinds[0]}" (${kinds.map((k) => '.' + k).join(', ')})`);
    return ext;
  }
  async function writeNew(path, blob, overwrite) {
    try {
      return await storage.cloudWrite(path, blob, !!overwrite);
    } catch (err) {
      if (!overwrite && storage.isExistsError(err)) throw new Error(`${path} already exists. Pass overwrite: true to replace it, or choose another name`);
      throw new Error(`Could not write ${path}: ${storage.errorText(err)}`);
    }
  }
  async function save({ path, overwrite }) {
    const d = drawing();
    const doc = app.doc;
    const kind = filePath(path, ['dxf', 'dwg']);
    await app.afterSaving(doc);
    let rev, item, failed;
    // One write of a drawing at a time: the app may be about to save by itself.
    await app.writing(doc, async () => {
      try {
        rev = d.revision;
        item = await writeNew(path, await app.encode(doc, kind), overwrite || path === doc.file?.path);
        return true;
      } catch (err) {
        failed = err;
        return false;
      }
    });
    if (failed) throw failed;
    // The copy the app saved by itself while the drawing had no place of its own.
    // Only a draft in the same format is replaced: a DXF does not hold all that a DWG does.
    const draft = doc.draft === doc.file?.path && doc.draft?.split('.').pop() === path.split('.').pop() ? doc.draft : null;
    doc.file = { source: 'cloud', path: item.path, kind, name: item.name };
    doc.name = baseName(item.name);
    doc.draft = null;
    if (draft && draft !== item.path) await storage.cloudDelete(draft).catch(() => {});
    storage.addRecent(doc.file);
    app.saved(doc, rev, item.name, false);
    doc.syncState = 'Saved';
    app.updateTitle();
    return { path: item.path, entities: d.entities.size, extents: extents() };
  }

  return createRegistry({
    overview, saveToCloud: () => app.save(), undo: () => app.undo(), redo: () => app.redo(),
  }, add => {
    add('project.new', 'Start a blank drawing. path (.dxf or .dwg) saves it there and keeps saving there', { path: 'string?', overwrite: 'boolean?', units: UNITS.join('|') + '?' }, async ({ path, overwrite, units }) => {
      if (units !== undefined && !UNITS.includes(units)) throw new Error('units must be one of ' + UNITS.join(', '));
      if (path !== undefined) filePath(path, ['dxf', 'dwg']);
      const blank = app.docs.find((d) => !d.file && !d.drawing.entities.size && !d.drawing.modified && !d.drawing.canUndo);
      const doc = app.newDrawing();
      if (units) doc.drawing.transaction('Units', () => doc.drawing.setHeader({ units }));
      if (blank) await app.closeDrawing(blank);
      if (path !== undefined) {
        try {
          await save({ path, overwrite });
        } catch (err) {
          doc.drawing.markSaved();
          await app.closeDrawing(doc);
          throw err;
        }
      }
      return overview();
    });
    add('project.settings', 'Set units, linetype scale, and the look of dimensions (style Standard)', {
      units: UNITS.join('|') + '?', ltscale: 'number?', textHeight: 'number?',
      dim: '{ scale, textHeight, arrowSize, precision, prefix, suffix, textPlacement: above|centered, textAlign: aligned|horizontal, arrowType: closed|open|tick|dot|none, centerMark, extOffset, extExtend, textGap }?',
    }, ({ dim, ...header }) => {
      const d = drawing();
      const odd = Object.keys(header).filter((k) => !['units', 'ltscale', 'textHeight'].includes(k));
      if (odd.length) throw new Error(`project.settings does not take ${odd.join(', ')}`);
      if (header.units !== undefined && !UNITS.includes(header.units)) throw new Error('units must be one of ' + UNITS.join(', '));
      const style = d.dimStyles.get('Standard');
      const unknown = Object.keys(dim ?? {}).filter((k) => !(k in style) || k === 'name');
      if (unknown.length) throw new Error(`dim does not take ${unknown.join(', ')}. Fields: ${Object.keys(style).slice(1).join(', ')}`);
      d.transaction('Settings', () => {
        d.setHeader(header);
        if (dim) d.setTable('dimStyles', 'Standard', { ...style, ...dim });
      });
      const { units, ltscale, textHeight } = d.header;
      return { units, ltscale, textHeight, dim: { ...d.dimStyles.get('Standard') } };
    });

    add('file.save', 'Save the drawing as .dxf or .dwg at a path; later changes are saved there too', { path: 'string', overwrite: 'boolean?' }, save);
    add('file.open', 'Open a .dxf or .dwg file. Changes save back to the same file', { path: 'string' }, async ({ path }) => {
      filePath(path, ['dxf', 'dwg', 'cad']);
      let buffer;
      try {
        buffer = await storage.cloudRead(path);
      } catch (err) {
        throw new Error(`Could not read ${path}: ${storage.errorText(err)}`);
      }
      const doc = await app.openBuffer(buffer, path.split('/').pop(), { source: 'cloud', path });
      if (!doc) throw new Error(`${path} is not a readable ${fileKind(path).toUpperCase()} drawing`);
      app.activate(doc);
      return { ...overview(), ...(doc.file.dropped ? { notImported: doc.file.dropped } : {}) };
    });
    add('file.export', 'Write a .pdf, .png, .svg, .dxf or .dwg copy. PDF takes paper and scale (100 = 1:100, default fits the page)', {
      path: 'string', overwrite: 'boolean?', paper: 'A4|A3|...?', orientation: 'landscape|portrait?', scale: 'number?', width: 'PNG pixels?', monochrome: 'boolean?',
    }, async ({ path, overwrite, paper = 'A3', orientation, scale, width = 2400, monochrome = false }) => {
      const d = drawing();
      const kind = filePath(path, ['pdf', 'png', 'svg', 'dxf', 'dwg']);
      const area = app.doc.index.extents();
      if (!area) throw new Error('The drawing is empty');
      let blob;
      const [w, h] = [area[2] - area[0] || 1, area[3] - area[1] || 1];
      if (kind === 'dxf' || kind === 'dwg') blob = await app.encode(app.doc, kind);
      else if (kind === 'pdf') {
        if (!PAPER_SIZES.some((p) => p.id === paper)) throw new Error('paper must be one of ' + PAPER_SIZES.map((p) => p.id).join(', '));
        const settings = { paper, orientation: orientation ?? (w >= h ? 'landscape' : 'portrait'), area, scale: scale ?? 'fit', units: d.header.units, margins: 0, monochrome, lineweights: true, title: app.doc.name };
        const page = pageSize(settings);
        const k = scale > 0 ? UNIT_MM[d.header.units] / scale : 0;
        if (w * k > page.w + 0.01 || h * k > page.h + 0.01) throw new Error(`At 1:${scale} the drawing is ${Math.ceil(w * k)} x ${Math.ceil(h * k)} mm, larger than ${paper}. Use a larger paper or scale`);
        // Fitted plots keep a margin; at a true scale the drawing brings its own frame.
        if (!k) settings.margins = 10;
        blob = new Blob([await exportPdf(recordDrawing(app, { area, tol: Math.max(w, h) / 20000 }), settings)], { type: 'application/pdf' });
      } else {
        const items = recordDrawing(app, { area, tol: Math.max(w, h) / 8000 });
        blob = kind === 'svg'
          ? new Blob([exportSvg(items, { area, monochrome, lineweights: true, background: '#ffffff', width: 1600 })], { type: 'image/svg+xml' })
          : await exportPng(items, { width, height: Math.max(100, Math.round((width * h) / w)), area, monochrome, lineweights: true, background: '#ffffff', margin: 20 });
      }
      const item = await writeNew(path, blob, overwrite);
      return { path: item.path, bytes: blob.size };
    });

    add('layer.list', 'List drawing layers', {}, () => ({ layers: structuredClone([...drawing().layers.values()]) }));
    add('layer.add', 'Create layers, or change them when they exist. Give one layer, or many in layers', {
      name: 'string?', color: '1..255 or "#rrggbb"?', linetype: 'string?', lineweight: '1/100 mm?', on: 'boolean?', locked: 'boolean?', plot: 'boolean?', current: 'boolean?', layers: 'object[]?',
    }, ({ layers, ...one }) => {
      const d = drawing();
      d.transaction('Layers', () => setLayers(d, layers ?? [one]));
      return { layers: [...d.layers.keys()], current: d.header.clayer };
    });
    add('layer.current', 'Set the current layer', { name: 'string' }, ({ name }) => {
      const key = tableKey(drawing().layers, name);
      if (!key) throw new Error(`No layer "${name}". Layers: ${[...drawing().layers.keys()].join(', ')}`);
      app.setCurrentLayer(key);
      return { layer: key };
    });

    add('draw.add', 'Draw many entities of any type in one undo step. Each is { type, ...fields, layer?, color?, linetype?, lineweight? }', { entities: FIELDS, layer: 'string? (for entities without their own)' }, ({ entities: list, layer }) => {
      if (!Array.isArray(list) || !list.length) throw new Error('entities must be a list such as [{ type: "circle", cx: 0, cy: 0, r: 5 }]');
      return edit('Draw', (d) => list.map((input, i) => {
        try {
          return d.add(toEntity(d, input, { layer }));
        } catch (err) {
          throw new Error(`entities[${i}]: ${err.message}. Nothing was drawn`);
        }
      }));
    });
    for (const type of ['line', 'circle', 'arc', 'point', 'rect', 'polyline', 'text', 'dimension']) {
      add('draw.' + type, `Draw one ${type}`, { ...fieldTypes(type), layer: 'string?' }, (input) => edit('Draw ' + type, (d) => [d.add(toEntity(d, { ...input, type }))]));
    }
    add('draw.frame', 'Draw a sheet frame with a title block around the drawing. Run it last', {
      fields: '[[label, value], ...]', paper: 'A4..A0? (default: smallest that fits)', orientation: 'landscape|portrait?', scale: 'number? (100 = 1:100, default 1)', layer: 'string? (default Frame)',
    }, ({ fields, paper, orientation, scale = 1, layer = 'Frame' }) => {
      const d = drawing();
      const area = app.doc.index.extents();
      if (!area) throw new Error('Draw the contents first: the frame is placed around them');
      if (!Array.isArray(fields) || !fields.length || !fields.every((f) => Array.isArray(f) && f.length === 2)) throw new Error('fields must be [[label, value], ...]');
      if (!(scale > 0)) throw new Error('scale must be a positive number: 100 means 1:100');
      if (paper !== undefined && !ISO.includes(paper)) throw new Error('paper must be one of ' + ISO.join(', '));
      const k = scale / UNIT_MM[d.header.units]; // drawing units per millimetre on paper
      const [w, h] = [(area[2] - area[0]) / k, (area[3] - area[1]) / k];
      const row = 8, margin = 10, gap = 5;
      const cols = fields.length > 3 ? 2 : 1;
      const rows = Math.ceil(fields.length / cols);
      const wanted = orientation ? [orientation] : w >= h ? ['landscape', 'portrait'] : ['portrait', 'landscape'];
      const sizes = (paper ? [paper] : ISO).flatMap((id) => wanted.map((o) => ({ id, o, ...pageSize({ paper: id, orientation: o }) })));
      const fit = sizes.find((s) => w <= s.w - 2 * (margin + gap) && h <= s.h - 2 * (margin + gap) - rows * row);
      if (!fit) throw new Error(`At 1:${scale} the drawing is ${Math.ceil(w)} x ${Math.ceil(h)} mm on paper and does not fit ${paper ?? 'A0'}. Use a larger paper or scale`);
      const width = Math.min(cols * 80, fit.w - 2 * margin);
      // The contents sit in the middle of the space above the title block.
      const x0 = (area[0] + area[2]) / 2 - (fit.w / 2) * k;
      const y0 = (area[1] + area[3]) / 2 - ((fit.h + rows * row) / 2) * k;
      const at = (x, y) => [x0 + x * k, y0 + y * k];
      const right = fit.w - margin, left = right - width, cell = width / cols;
      const labels = Math.min(cell / 2, Math.max(...fields.map(([l]) => measureText(l, 2.5))) + 4);
      const lines = [];
      const seg = (a, b, c, e) => lines.push({ type: 'line', x1: at(a, b)[0], y1: at(a, b)[1], x2: at(c, e)[0], y2: at(c, e)[1] });
      const rect = (a, b, rw, rh, lineweight) => lines.push({ type: 'rect', x: at(a, b)[0], y: at(a, b)[1], w: rw * k, h: rh * k, lineweight });
      const text = (value, a, b, size, room) => {
        if (value === '') return;
        const fitted = Math.min(size, (size * room) / measureText(value, size));
        lines.push({ type: 'text', x: at(a, b)[0], y: at(a, b)[1], h: fitted * k, value, valign: 'middle' });
      };
      rect(0, 0, fit.w, fit.h, 13);
      rect(margin, margin, fit.w - 2 * margin, fit.h - 2 * margin, 50);
      rect(left, margin, width, rows * row, 50);
      for (let i = 1; i < rows; i++) seg(left, margin + i * row, right, margin + i * row);
      for (let c = 0; c < cols; c++) {
        if (c) seg(left + c * cell, margin, left + c * cell, margin + rows * row);
        seg(left + c * cell + labels, margin, left + c * cell + labels, margin + rows * row);
      }
      fields.forEach(([label, value], i) => {
        const x = left + (i % cols) * cell;
        const y = margin + (rows - 0.5 - Math.floor(i / cols)) * row;
        text(String(label), x + 2, y, 2.5, labels - 4);
        text(String(value), x + labels + 2, y, 3.5, cell - labels - 4);
      });
      const made = edit('Frame', () => {
        if (!tableKey(d.layers, layer)) setLayers(d, [{ name: layer, color: 7, lineweight: 25 }]);
        return lines.map((e) => d.add(toEntity(d, e, { layer })));
      });
      app.editor.zoomExtents();
      return { paper: fit.id, orientation: fit.o, scale, ...made };
    });
    add('block.define', 'Define or replace a reusable block from entities; place it with type "insert"', { name: 'string', entities: 'object[]', bx: 'number?', by: 'number?' }, ({ name, entities: list, bx = 0, by = 0 }) => {
      const d = drawing();
      if (typeof name !== 'string' || !name.trim()) throw new Error('A block needs a name');
      const key = tableKey(d.blocks, name) ?? name;
      const inside = (list ?? []).map((input, i) => ({ ...toEntity(d, input), id: i + 1 }));
      if (!inside.length) throw new Error('A block needs entities');
      if (inside.some((e) => e.type === 'insert' && e.name === key)) throw new Error('A block cannot contain itself');
      d.transaction('Define block', () => d.setBlock(key, { name: key, bx, by, description: '', entities: inside }));
      return { name: key, entities: inside.length };
    });

    add('entity.list', 'Read entities with sizes, bounds and the text each dimension shows', { layer: 'string?', type: 'string?', ids: 'number[]?', limit: 'number? (default 200)' }, ({ layer, type, ids, limit = 200 }) => {
      const d = drawing();
      const key = layer && tableKey(d.layers, layer);
      const found = [...(ids ? entities(ids) : d.entities.values())].filter((e) => (!layer || e.layer === key) && (!type || e.type === type));
      return { total: found.length, entities: found.slice(0, limit).map((e) => describe(d, app.doc.index, e)) };
    });
    add('entity.update', 'Change fields of entities, such as { layer }, { r } or { value }', { ids: 'number[]', values: 'object' }, ({ ids, values }) => {
      const list = entities(ids);
      if (!values || typeof values !== 'object') throw new Error('values must be an object such as { layer: "Holes" }');
      return edit('Change', (d) => list.map((e) => {
        const { layer, color, linetype, lineweight, ltscale, points, ...rest } = values;
        const patch = { ...checkProps(d, { layer, color, linetype, lineweight, ltscale }) };
        if (points !== undefined) {
          if (!e.pts) throw new Error(`A ${e.type} has no points`);
          patch.pts = toEntity(d, { type: e.type, points }).pts;
        }
        for (const [k, v] of Object.entries(rest)) {
          if (['id', 'type'].includes(k) || !(k in e) || typeof v !== typeof e[k])
            throw new Error(`Cannot set ${k} on a ${e.type}. Fields: ${Object.keys(e).filter((f) => !['id', 'type'].includes(f)).map((f) => (f === 'pts' ? 'points' : f)).join(', ')}`);
          patch[k] = v;
        }
        return d.update(e.id, patch);
      }));
    });
    add('entity.delete', 'Delete entities', { ids: 'number[]' }, ({ ids }) => {
      const list = entities(ids);
      drawing().transaction('Delete', () => list.forEach((e) => drawing().remove(e.id)));
      return { deleted: list.length, extents: extents() };
    });
    add('entity.transform', 'Move, rotate, scale or mirror entities, or repeat copies of them. Angles in radians', {
      ids: 'number[]', dx: 'number?', dy: 'number?', angle: 'number?', scale: 'number?', cx: 'number?', cy: 'number?', mirror: '[x1, y1, x2, y2]?', copies: 'number? (0 moves the originals)',
    }, ({ ids, dx = 0, dy = 0, angle = 0, scale = 1, cx, cy, mirror: axis, copies = 0 }) => {
      const list = entities(ids);
      if ((angle || scale !== 1) && !(Number.isFinite(cx) && Number.isFinite(cy))) throw new Error('Give the center of the rotation or scaling as cx, cy');
      if (axis && !(Array.isArray(axis) && axis.length === 4 && axis.every(Number.isFinite))) throw new Error('mirror must be two points on the axis: [x1, y1, x2, y2]');
      if (!(scale > 0) || ![dx, dy, angle].every(Number.isFinite)) throw new Error('dx, dy and angle must be numbers and scale must be positive');
      let step = axis ? mirror(...axis) : [1, 0, 0, 1, 0, 0];
      if (angle) step = multiply(rotate(angle, cx, cy), step);
      if (scale !== 1) step = multiply(scaling(scale, cx, cy), step);
      step = multiply(translate(dx, dy), step);
      return edit(copies ? 'Copy' : 'Transform', (d) => {
        if (!copies) return list.map((e) => d.replace(e.id, transformEntity(e, step)));
        const made = [];
        let m = step;
        for (let i = 0; i < copies; i++, m = multiply(step, m)) for (const e of list) {
          const { id, ...rest } = transformEntity(e, m);
          made.push(d.add(rest));
        }
        return made;
      });
    });
    add('entity.offset', 'Copy lines, circles, arcs or polylines at a distance, on the side of point (x, y)', { ids: 'number[]', distance: 'number', x: 'number', y: 'number' }, ({ ids, distance, x, y }) => {
      const list = entities(ids);
      if (!(distance > 0) || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Give a positive distance and a point x, y on the side to offset to');
      return edit('Offset', (d) => list.flatMap((e) => {
        const out = [offsetEntity(e, distance, x, y)].flat().filter(Boolean);
        if (!out.length) throw new Error(`Entity ${e.id} cannot be offset by ${distance} on that side`);
        return out.map(({ id, ...rest }) => d.add(rest));
      }));
    });
    add('entity.fillet', 'Round every corner of one polyline, or the corner between two lines', { ids: 'number[]', r: 'number' }, ({ ids, r }) => {
      const list = entities(ids);
      if (!(r > 0)) throw new Error('r must be positive');
      return edit('Fillet', (d) => {
        if (list.length === 1 && list[0].type === 'polyline') {
          const out = filletPolyline(list[0], r);
          if (!out) throw new Error('No corner can take this radius');
          return [d.replace(list[0].id, out)];
        }
        if (list.length !== 2 || list.some((e) => e.type !== 'line')) throw new Error('Give one polyline or two lines');
        const [a, b] = list;
        const mid = (e) => ({ x: (e.x1 + e.x2) / 2, y: (e.y1 + e.y2) / 2 });
        const out = fillet(a, mid(a), b, mid(b), r);
        if (!out?.e1 || !out.e2 || !out.arc) throw new Error('These lines cannot be joined with this radius');
        const { id, ...arc } = out.arc;
        return [d.replace(a.id, out.e1), d.replace(b.id, out.e2), d.add(arc)];
      });
    });

    add('view.fit', 'Zoom to drawing extents', {}, () => {
      drawing();
      app.editor.zoomExtents();
      return { extents: extents() };
    });
    add('view.render', 'Get a picture of the drawing or of an area, on white', { area: '[x0, y0, x1, y1]?', width: 'number?' }, async ({ area, width = 1600 }) => {
      drawing();
      const box = area ?? app.doc.index.extents();
      if (!box) throw new Error('The drawing is empty');
      if (!Array.isArray(box) || box.length !== 4 || !(box[2] > box[0] || box[3] > box[1])) throw new Error('area must be [x0, y0, x1, y1]');
      const [w, h] = [box[2] - box[0] || 1, box[3] - box[1] || 1];
      const k = Math.min(width / w, 1600 / h);
      const items = recordDrawing(app, { area: box, tol: 0.2 / k });
      const blob = await exportPng(items, { width: Math.max(100, Math.round(w * k)), height: Math.max(100, Math.round(h * k)), area: box, lineweights: true, background: '#ffffff', margin: 20 });
      return { extents: extents(), dataUrl: await dataUrl(blob) };
    });
    add('view.check', 'Find dimension and note text that lies on other text or on lines', {}, () => {
      const d = drawing();
      const boxes = [];
      for (const e of d.entities.values()) {
        const text = textBox(d, e);
        if (text) boxes.push({ id: e.id, box: text, text: describe(d, app.doc.index, e).shows ?? e.value ?? e.text });
      }
      const all = app.doc.index.extents() ?? [0, 0, 1, 1];
      const items = recordDrawing(app, { tol: Math.max(all[2] - all[0], all[3] - all[1]) / 2000 }).filter((it) => it.kind === 'line');
      const overlaps = [];
      for (const [i, a] of boxes.entries()) {
        const pad = (a.box[3] - a.box[1]) * 0.1;
        const [x0, y0, x1, y1] = [a.box[0] + pad, a.box[1] + pad, a.box[2] - pad, a.box[3] - pad];
        const on = new Set();
        for (const b of boxes.slice(i + 1)) if (b.box[0] < x1 && b.box[2] > x0 && b.box[1] < y1 && b.box[3] > y0) on.add(b.id);
        for (const it of items) if (it.style.id !== a.id && !on.has(it.style.id) && crosses(it, x0, y0, x1, y1)) on.add(it.style.id);
        if (on.size) overlaps.push({ id: a.id, text: a.text, overlaps: [...on] });
      }
      return { checked: boxes.length, overlaps };
    });
  });
}
