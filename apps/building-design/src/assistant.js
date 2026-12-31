/**
 * Commands that build, check, show and export a project by plain
 * descriptions: coordinates in millimetres, type and view names, file paths.
 */
import { newId, isFlatView } from './core/doc.js';
import { CATEGORIES } from './core/catalog.js';
import { wallAxis, openingSize, hostedBy } from './core/model.js';
import { uniqueName, deleteElements, moveElements, wallParamAt } from './core/ops.js';
import { VIEW_DEFAULTS } from './core/template.js';
import { SHEET_SIZES } from './core/props.js';
import { sheetSize } from './core/sheet.js';
import { sub, cross, dist, bbox, distToSegment } from './core/geom.js';
import { addElement, annotationView, dimension, levelNamed, matchTypes, typeLabel, viewNamed, KINDS } from './model-input.js';
import { planCheck } from './plan-check.js';
import { save, saveTo, openPath } from './io/files.js';
import { renderExport, viewImage } from './io/exporters.js';
import { cloudVersion, cloudWrite, isExistsError } from './io/storage.js';

const add2 = (p, q) => [p[0] + q[0], p[1] + q[1]];

function openingPoint(doc, wall, o) {
  const ax = wallAxis(doc, wall);
  return [ax.a[0] + ax.dir[0] * o.t, ax.a[1] + ax.dir[1] * o.t];
}

const FROM = { east: 0, 'north-east': 45, north: 90, 'north-west': 135, west: 180, 'south-west': 225, south: 270, 'south-east': 315 };
const EXPORTS = ['pdf', 'png', 'svg', 'dxf', 'csv', 'ifc', 'obj', 'glb'];
const STYLES = ['wireframe', 'hidden', 'shaded', 'consistent', 'realistic'];
const VIEW_FIELDS = ['name', 'scale', 'detail', 'style', 'hiddenCats', 'shadows', 'roomFill', 'cutHeight', 'depth'];

function filePath(path, kinds) {
  const ext = String(path ?? '').toLowerCase().match(/^\/.*\.(\w+)$/)?.[1];
  if (!kinds.includes(ext)) throw new Error(`path must be a full file path such as "/Documents/house.${kinds[0]}" (${kinds.map((k) => `.${k}`).join(', ')})`);
  return ext;
}

function writeError(path, err, overwrite) {
  if (!overwrite && isExistsError(err)) return new Error(`${path} already exists. Pass overwrite: true to replace it, or choose another name`);
  return new Error(`Could not write ${path}: ${err.message || err}`);
}

function categories(list, what) {
  if (!Array.isArray(list)) throw new Error(`${what} must be a list of categories, such as ["roofs", "ceilings"]`);
  const ids = CATEGORIES.map((c) => c.id);
  const odd = list.filter((c) => !ids.includes(c));
  if (odd.length) throw new Error(`Unknown category ${odd.join(', ')}. Use: ${ids.join(', ')}`);
  return list;
}

export function assistantCommands(app, add) {
  const need = () => {
    if (!app.doc) throw new Error('Open a project or run project.new');
    return app.doc;
  };
  const fileInfo = () => ({ path: app.file?.path ?? null, name: app.doc.project.name });

  async function saveAt(path, overwrite) {
    filePath(path, ['bdp']);
    try {
      await saveTo(app, path, !!overwrite);
    } catch (err) {
      throw writeError(path, err, overwrite);
    }
  }

  function show(viewName) {
    need();
    const view = viewName == null ? app.activeView : viewNamed(app.doc, viewName);
    if (!view) throw new Error('Open a view, or name one with view');
    app.openView(view.id);
    return view;
  }

  add('project.new', 'Start a project; the open one is saved first. path (.bdp) saves it there and keeps saving there', { name: 'string?', path: 'string?', overwrite: 'boolean?', system: 'metric|imperial?' }, async ({ name, path, overwrite, system = 'metric' }) => {
    if (!['metric', 'imperial'].includes(system)) throw new Error('system must be metric or imperial');
    if (path != null) filePath(path, ['bdp']);
    // Find out before leaving the open project.
    if (path != null && !overwrite && (await cloudVersion(path).catch(() => null))) throw writeError(path, { code: 'already_exists' });
    if (app.doc && !(await save(app))) throw new Error('The open project could not be saved first');
    app.newProject(system);
    app.doc.setInfo({ name: String(name ?? path?.split('/').at(-1).replace(/\.bdp$/i, '') ?? app.doc.project.name) });
    if (path != null) await saveAt(path, overwrite);
    return { ...fileInfo(), levels: app.doc.levels().map((l) => ({ name: l.name, elevation: l.elevation })) };
  });

  add('project.set_info', 'Set project information shown in title blocks', { name: 'string?', number: 'string?', client: 'string?', address: 'string?', author: 'string?', status: 'string?' }, (input) => {
    need();
    const patch = Object.fromEntries(['name', 'number', 'client', 'address', 'author', 'status'].filter((k) => input[k] != null).map((k) => [k, String(input[k])]));
    app.doc.setInfo(patch);
    // The name of a file the user chose stays as it is.
    if (app.file?.path && !app.file.draft) app.file = { ...app.file, projectName: app.doc.project.name };
    return { project: { ...app.doc.project } };
  });

  add('file.save', 'Save the project (.bdp) at a path and keep saving there', { path: 'string', overwrite: 'boolean?' }, async ({ path, overwrite }) => {
    need();
    await saveAt(path, overwrite);
    return fileInfo();
  });

  add('file.open', 'Open a project file (.bdp)', { path: 'string' }, async ({ path }) => {
    filePath(path, ['bdp']);
    try {
      await openPath(app, path);
    } catch (err) {
      throw new Error(`Could not open ${path}: ${err.message || err}`);
    }
    return fileInfo();
  });

  add('file.export', 'Write a view or the model to a file; the extension chooses the format: pdf, png, svg, dxf (plans), csv (schedules), ifc, obj, glb (whole model)', { path: 'string', view: 'string?', width: 'number?', overwrite: 'boolean?' }, async ({ path, view, width = 2400, overwrite }) => {
    const format = filePath(path, EXPORTS);
    const shown = ['ifc', 'obj', 'glb'].includes(format) ? (need(), null) : show(view);
    const blob = await renderExport(app, format, { width: Math.max(200, Math.min(6000, width)) });
    try {
      await cloudWrite(path, blob, !!overwrite);
    } catch (err) {
      throw writeError(path, err, overwrite);
    }
    return { path, bytes: blob.size, view: shown?.name ?? null };
  });

  add('query.types', 'Types that can be placed, with their sizes in mm', { kind: { type: 'string', enum: Object.keys(KINDS).slice(0, 14) }, text: 'string?' }, ({ kind, text }) => {
    need();
    const list = matchTypes(app.doc, kind, text);
    return { types: list.map((t) => ({ id: t.id, name: typeLabel(t), ...Object.fromEntries(['width', 'depth', 'height', 'sill', 'elevation'].filter((k) => t[k] != null).map((k) => [k, t[k]])), ...(t.layers ? { thickness: t.layers.reduce((n, l) => n + (+l.thickness || 0), 0) } : {}) })) };
  });

  add('query.plan_check', 'Rooms with area, doors, windows and contents, and problems: open rooms, unreachable rooms, furniture in walls or door swings, overlaps', { level: 'string?' }, ({ level }) => {
    need();
    return planCheck(app, levelNamed(app.doc, level));
  });

  add('model.add', `Add elements in one undo step. Each is {kind, ...}. ${Object.entries(KINDS).map(([k, f]) => `${k}: ${f.join(', ')}`).join('; ')}`, { elements: 'object[]', level: 'string?' }, ({ elements, level }) => {
    const doc = need();
    if (!Array.isArray(elements) || !elements.length) throw new Error('elements must be a list such as [{ kind: "wall", points: [[0, 0], [5000, 0]] }]');
    const made = doc.transact('Add elements', () => elements.map((input, i) => {
      try {
        if (!input || typeof input !== 'object') throw new Error('must be an object with a kind');
        return addElement(app, input, level == null ? {} : { level });
      } catch (err) {
        throw new Error(`elements[${i}]${input?.kind ? ` (${input.kind})` : ''}: ${err.message}. Nothing was added`);
      }
    }));
    if (!app.vc?.userMoved) app.vc?.zoomExtents?.();
    return { ids: made.map((list) => (list.length === 1 ? list[0].id : list.map((e) => e.id))) };
  });

  add('model.delete', 'Delete elements; doors and windows go with their wall', { ids: 'string[]' }, ({ ids }) => {
    const doc = need();
    const missing = (ids ?? []).filter((id) => !doc.has(id));
    if (!ids?.length || missing.length) throw new Error(missing.length ? `No element ${missing.join(', ')}` : 'ids must be a list of element ids');
    return { deleted: doc.transact('Delete', () => deleteElements(doc, ids)).size };
  });

  add('model.move', 'Move elements by [dx, dy]. Walls keep their neighbours joined, and floors and ceilings that end on a moved wall follow it; openings in the neighbours stay in place', { ids: 'string[]', by: 'number[]' }, ({ ids, by }) => {
    const doc = need();
    const missing = (ids ?? []).filter((id) => !doc.has(id));
    if (!ids?.length || missing.length) throw new Error(missing.length ? `No element ${missing.join(', ')}` : 'ids must be a list of element ids');
    if (!Array.isArray(by) || by.length !== 2 || !by.every(Number.isFinite)) throw new Error('by must be [dx, dy] in mm');
    const hosted = ids.map((id) => doc.get(id)).find((e) => e.hostId);
    if (hosted) throw new Error(`A ${hosted.kind} moves along its wall: set t with model.set_parameters, or delete it and add it at the new place`);
    const followed = doc.transact('Move', () => {
      const moved = ids.map((id) => doc.get(id)).filter((e) => e.kind === 'wall');
      const touches = (p, levelId) => moved.some((w) => w.levelId === levelId && distToSegment(p, w.a, w.b) < 2);
      const changes = [];
      for (const e of doc.items.values()) {
        if (ids.includes(e.id) || !e.levelId) continue;
        if (e.kind === 'wall' || e.kind === 'roomSeparator') {
          const patch = Object.fromEntries(['a', 'b'].filter((k) => touches(e[k], e.levelId)).map((k) => [k, add2(e[k], by)]));
          if (Object.keys(patch).length) changes.push([e, patch]);
        } else if (['floor', 'ceiling'].includes(e.kind) && e.boundary.some((p) => touches(p, e.levelId))) changes.push([e, { boundary: e.boundary.map((p) => (touches(p, e.levelId) ? add2(p, by) : p)) }]);
      }
      moveElements(doc, ids, by);
      for (const [e, patch] of changes) {
        // Openings are measured from the start of their wall: keep them where they stand.
        const spots = e.kind === 'wall' ? hostedBy(doc, e.id).map((o) => [o, openingPoint(doc, e, o)]) : [];
        doc.update(e.id, patch);
        for (const [o, p] of spots) {
          const { t, axis } = wallParamAt(doc, doc.get(e.id), p);
          const { width } = openingSize(doc, o);
          if (t < width / 2 || t > axis.length - width / 2) throw new Error(`The ${o.kind} ${o.mark ?? o.id} at [${p.map(Math.round)}] no longer fits its wall. Nothing was moved`);
          doc.update(o.id, { t });
        }
      }
      return changes.length;
    });
    return { moved: ids.length, followed };
  });

  add('model.dimension_outside', 'Dimension the outside of a rectangular plan: per side a line of openings and an overall line. Run again after changes: it replaces its own dimensions', { level: 'string?', sides: { type: 'string[]', optional: true, enum: ['north', 'south', 'east', 'west'] } }, ({ level, sides = ['north', 'south', 'east', 'west'] }) => {
    const doc = need();
    const lv = levelNamed(doc, level);
    const view = annotationView(app, lv);
    const walls = doc.all('wall').filter((w) => w.levelId === lv.id).map((el) => ({ el, ax: wallAxis(doc, el) }));
    if (!walls.length) throw new Error(`No walls on ${lv.name}`);
    const outline = bbox(walls.flatMap(({ ax }) => [1, -1].flatMap((s) => [ax.a, ax.b].map((p) => [p[0] + s * Math.abs(ax.n[0]) * ax.half, p[1] + s * Math.abs(ax.n[1]) * ax.half]))));
    const gap = 9 * (+view.scale || 100);
    const old = doc.all('dimension').filter((d) => d.viewId === view.id && sides.includes(d.outside)).map((d) => d.id);
    const ids = doc.transact('Dimension outside', () => deleteElements(doc, old) && sides.flatMap((side) => {
      const flat = side === 'north' || side === 'south';
      const sign = side === 'north' || side === 'east' ? 1 : -1;
      const edge = flat ? (sign > 0 ? outline.y1 : outline.y0) : sign > 0 ? outline.x1 : outline.x0;
      const [lo, hi] = flat ? [outline.x0, outline.x1] : [outline.y0, outline.y1];
      const at = (s) => (flat ? [s, edge] : [edge, s]);
      const stops = new Set([lo, hi]);
      for (const { el, ax } of walls) {
        const across = flat ? 1 : 0;
        if (Math.abs(ax.dir[across]) > 0.02 || Math.abs((ax.a[across] + sign * ax.half) - edge) > 20) continue;
        for (const o of hostedBy(doc, el.id)) for (const k of [-0.5, 0.5]) stops.add(ax.a[1 - across] + ax.dir[1 - across] * (o.t + k * openingSize(doc, o).width));
      }
      const chain = [...stops].sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > 1);
      const line = (k) => (flat ? [lo, edge + sign * gap * k] : [edge + sign * gap * k, lo]);
      const out = [];
      if (chain.length > 2) out.push(dimension(app, lv, view, chain.map(at), line(1)));
      out.push(dimension(app, lv, view, [at(lo), at(hi)], line(chain.length > 2 ? 1.8 : 1)));
      return out.map((d) => doc.add({ ...d, outside: side }).id);
    }));
    app.vc?.zoomExtents?.();
    return { ids, view: view.name, overall: [Math.round(outline.x1 - outline.x0), Math.round(outline.y1 - outline.y0)] };
  });

  add('view.set', 'Change how a view looks', { view: 'string?', ...Object.fromEntries(VIEW_FIELDS.map((k) => [k, { hiddenCats: 'string[]?', name: 'string?', detail: 'coarse|medium|fine?', style: `${STYLES.join('|')}?`, shadows: 'boolean?', roomFill: 'boolean?' }[k] ?? 'number?'])) }, ({ view, ...input }) => {
    const v = show(view);
    const patch = Object.fromEntries(VIEW_FIELDS.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));
    if (patch.hiddenCats) categories(patch.hiddenCats, 'hiddenCats');
    app.doc.transact('View settings', () => app.doc.update(v.id, patch));
    app.vc?.zoomExtents?.();
    return { view: app.doc.get(v.id).name };
  });

  add('view.set_3d', 'Aim the 3D view. from: side seen from; pitch: degrees above the horizon; cut: height in mm to slice the model open at (null: whole); hide: categories', { from: { type: 'string', optional: true, enum: Object.keys(FROM) }, pitch: 'number?', cut: 'number|null?', hide: 'string[]?', style: `${STYLES.join('|')}?`, shadows: 'boolean?', zoom: 'number?', view: 'string?' }, ({ from = 'south-west', pitch = 35, cut, hide, style, shadows, zoom = 1, view = '3D View' }) => {
    need();
    const v = show(view);
    if (v.kind !== 'view3d') throw new Error(`"${v.name}" is not a 3D view`);
    if (!(from in FROM)) throw new Error(`from must be one of ${Object.keys(FROM).join(', ')}`);
    const patch = {};
    if (cut === null) patch.sectionBox = null;
    else if (cut !== undefined) {
      if (!(cut > 0)) throw new Error('cut must be a height in mm, such as 1500, or null');
      app.syncModel();
      const b = app.viewport.r3.bounds();
      if (!b) throw new Error('The model is empty');
      patch.sectionBox = { min: [b.min[0] - 500, b.min[1] - 500, b.min[2] - 500], max: [b.max[0] + 500, b.max[1] + 500, cut] };
    }
    if (hide !== undefined) patch.hiddenCats = categories(hide, 'hide');
    if (style !== undefined) patch.style = style;
    if (shadows !== undefined) patch.shadows = !!shadows;
    app.doc.transact('Aim 3D view', () => app.doc.update(v.id, patch));
    const c = app.vc;
    c.cam.yaw = (FROM[from] * Math.PI) / 180;
    c.cam.pitch = (Math.max(-80, Math.min(89, pitch)) * Math.PI) / 180;
    c.zoomExtents();
    c.cam.dist /= Math.max(0.1, zoom);
    c.cam.fitted = true;
    c.userMoved = true;
    app.requestRender();
    return { view: v.name };
  });

  add('view.section', 'Add a section view along the plan line a to b, looking toward a point', { a: 'number[]', b: 'number[]', toward: 'number[]', name: 'string?', depth: 'number?', scale: 'number?' }, ({ a, b, toward, name, depth = 10000, scale = 50 }) => {
    const doc = need();
    for (const p of [a, b, toward]) if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) throw new Error('a, b and toward must be plan points [x, y] in mm');
    if (dist(a, b) < 100) throw new Error('a and b must be apart');
    const flip = cross(sub(b, a), sub(toward, a)) > 0;
    const v = { id: newId('v'), kind: 'section', name: uniqueName(doc.all('section').map((s) => s.name), name || 'Section 1'), a, b, flip, scale, ...VIEW_DEFAULTS.section, depth };
    doc.transact('Section', () => doc.add(v));
    app.openView(v.id);
    return { view: v.name };
  });

  add('view.sheet', 'Make a drawing sheet with a title block and place views on it. at is the centre of the view in mm from the bottom-left of the paper; size is for 3D, section and elevation views', { name: 'string', number: 'string?', size: { type: 'string', optional: true, enum: SHEET_SIZES.map((s) => s.id) }, views: 'object[]' }, ({ name, number, size, views }) => {
    const doc = need();
    if (!Array.isArray(views) || !views.length) throw new Error('views must be a list such as [{ view: "Level 1" }] or [{ view: "Level 1", at: [130, 150] }]');
    if (size != null && !SHEET_SIZES.some((s) => s.id === size)) throw new Error(`size must be one of ${SHEET_SIZES.map((s) => s.id).join(', ')}`);
    const placed = views.map((v) => ({ ...v, target: viewNamed(doc, v?.view) }));
    for (const { target } of placed) {
      if (['sheet', 'schedule'].includes(target.kind)) throw new Error(`"${target.name}" is a ${target.kind} and cannot be placed on a sheet`);
      const on = doc.all('viewport').find((x) => x.placedId === target.id);
      if (on) throw new Error(`"${target.name}" is already on sheet ${doc.get(on.viewId).number}. A view goes on one sheet`);
    }
    const sheet = { id: newId('v'), kind: 'sheet', number: String(number ?? `A${101 + doc.count('sheet')}`), name: String(name), size: size ?? (doc.units.system === 'imperial' ? 'ARCHD' : 'A3'), drawnBy: doc.project.author || '', checkedBy: '', issueDate: new Date().toISOString().slice(0, 10) };
    const { w, h } = sheetSize(sheet);
    const area = { x0: 20, y0: 20, x1: w - Math.min(130, w * 0.18) - 20, y1: h - 20 };
    const col = (area.x1 - area.x0) / placed.length;
    const notes = [];
    const ports = placed.map(({ target, at, size: box }, i) => {
      const where = at ?? [area.x0 + col * (i + 0.5), (area.y0 + area.y1) / 2 + 4];
      let center = null;
      let extent = box;
      if (isFlatView(target)) {
        const c = app.controllerFor(target);
        c.sync();
        const b = c.extents();
        if (b) {
          center = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
          extent = [(b.x1 - b.x0) / target.scale, (b.y1 - b.y0) / target.scale];
        }
      } else extent = box ?? [Math.min(col - 10, 260), Math.min(area.y1 - area.y0 - 15, 180)];
      if (extent && (where[0] - extent[0] / 2 < 10 || where[0] + extent[0] / 2 > area.x1 + 12 || where[1] - extent[1] / 2 < 10 || where[1] + extent[1] / 2 > h - 10)) notes.push(`"${target.name}" is ${extent.map(Math.round).join(' x ')} mm on paper and does not fit at [${where.map(Math.round)}]; use a larger sheet or view.set a larger scale number`);
      return { kind: 'viewport', viewId: sheet.id, placedId: target.id, at: where, center, size: isFlatView(target) ? null : extent };
    });
    doc.transact('Sheet', () => {
      doc.add(sheet);
      ports.forEach((p, i) => {
        doc.add(p);
        doc.update(p.placedId, { sheetNumber: String(i + 1) });
      });
    });
    app.openView(sheet.id);
    return { sheet: sheet.number, drawing_area: [[area.x0, area.y0], [area.x1, area.y1]], notes };
  });

  add('view.capture', 'Look at a view: returns a picture of all of it', { view: 'string?', width: 'number?' }, async ({ view, width = 1400 }) => {
    const v = show(view);
    if (v.kind === 'schedule') throw new Error('Read a schedule with file.export to .csv');
    const { canvas } = await viewImage(app, Math.max(300, Math.min(2400, width)));
    return { view: v.name, dataUrl: canvas.toDataURL('image/png') };
  });
}
