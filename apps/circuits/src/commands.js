import { createRegistry } from '../../../shared/tool-registry.mjs';
import { uid } from './core/emitter.js';
import { mil, mm } from './core/units.js';
import { bboxOfFlat } from './core/geom.js';
import { Project, newProjectData } from './model/project.js';
import { findComponent, searchComponents } from './model/library/builtin.js';
import { designatorAllocator } from './model/annotate.js';
import { placeSymbol } from './model/place.js';
import { footprintBox, pcbBounds } from './model/pcb.js';
import { planSync, applySync } from './model/sync.js';
import { runErc } from './model/erc.js';
import { arrangeParts, describePins, resolvePins, wireNets } from './model/auto-schematic.js';
import { arrangeBoard, suggestedSize } from './model/auto-board.js';
import { deleteProject, EXT } from './app/storage.js';
import { isMissing, wandesk } from './app/cloud.js';

const WIRING = new Set(['wire', 'bus', 'junction', 'label', 'power', 'port', 'noerc']);
const EXPORTS = 'schematic, board, bom, pick-place, netlist, gerber, fabrication';
const ROTATIONS = [0, 90, 180, 270];

function coordinate(n) {
  if (!Number.isFinite(n) || !Number.isSafeInteger(mil(n))) throw new Error('Expected a finite coordinate in mils');
  return mil(n);
}
/** Parts sit on the 100 mil grid, where wires can reach their pins. */
const gridded = n => coordinate(Math.round(n / 100) * 100);
const round = nm => Math.round(nm / 1e4) / 100;

/** A full storage path with the right extension. */
function filePath(path, ext) {
  if (typeof path !== 'string' || !/[^/]$/.test(path.trim())) throw new Error(`Expected a file path such as "/Documents/Name${ext}"`);
  const full = `/${path.trim().replace(/^\/+/, '')}`;
  return full.toLowerCase().endsWith(ext) ? full : full + ext;
}
async function exists(path) {
  try { await wandesk().fs.stat(path); return true; } catch (err) { if (isMissing(err)) return false; throw err; }
}

function definition(id) {
  const def = findComponent(id);
  if (def) return def;
  const near = searchComponents(String(id ?? '').replace(/[-_]/g, ' ')).concat(searchComponents(String(id ?? '').split(/[-_\s]/)[0])).slice(0, 6).map(d => d.id);
  throw new Error(`Unknown component "${id}". ${near.length ? `Similar: ${[...new Set(near)].join(', ')}` : 'Use library.search to find an id'}`);
}

export function createCommands(app) {
  function project() {
    if (!app.project) throw new Error('Open a project or use project.create first');
    return app.project;
  }
  /** The active document of that kind, or the first one, brought to the front. */
  function open(kind) {
    if (app.activeEditor?.kind !== kind) {
      const doc = project()[kind === 'sch' ? 'sheets' : 'boards'][0];
      if (!doc) throw new Error(`The project has no ${kind === 'sch' ? 'schematic sheet' : 'board'}`);
      app.openDoc(doc.id);
    }
    return app.activeEditor;
  }
  const sheet = () => open('sch').doc;
  function overview() {
    const p = app.project;
    let components = 0, wires = 0;
    for (const doc of p?.sheets ?? []) for (const obj of doc.items()) {
      if (obj.t === 'part') components++;
      if (obj.t === 'wire') wires++;
    }
    return {
      title: p?.name || 'Circuit', components, wires, activeDocId: app.activeDocId,
      documents: p?.docs.map(({ id, name, kind }) => ({ id, name, kind })) ?? [],
    };
  }
  /** Saves; with a path, saves there from now on. */
  async function save({ path } = {}) {
    const p = project();
    if (path !== undefined) await moveTo(p, path);
    if (!await app.save({ quiet: true })) throw new Error('Could not save the project');
    return { saved: true, path: app.location?.path ?? null };
  }
  async function moveTo(p, path) {
    const target = filePath(path, EXT);
    if (app.location?.path === target) return;
    if (await exists(target)) throw new Error(`${target} already exists. Choose another name, or use project.open to change that file`);
    // The file the autosave made on its own is not a copy anybody asked for.
    if (app._saving) await app._saving;
    const auto = app.location?.path && app.location.path === app.autoPath ? app.location : null;
    app.location = { type: 'cloud', path: target };
    p.name = target.split('/').pop().slice(0, -EXT.length);
    app.projectName = p.name;
    p.touchMeta();
    if (!await app.save({ quiet: true })) throw new Error(`Could not save to ${target}`);
    if (auto) await deleteProject(auto);
  }
  const saveToCloud = path => save(path === undefined ? {} : { path });
  function history(action, enabled) {
    const changed = !!app.activeEditor?.doc.store[enabled];
    if (changed) app[action]();
    return { changed };
  }
  const undo = () => history('undo', 'canUndo');
  const redo = () => history('redo', 'canRedo');
  const defs = [];
  function add(id, summary, args, run) {
    defs.push({ id, group: id.split('.')[0], summary, args, run });
  }
  add('project.overview', 'Count schematic parts and wires and list documents.', {}, overview);
  add('project.create', 'Save and close the open project, then create a new one. path sets where it is saved.', { name: 'string?', path: 'string? e.g. "/Documents/Lamp.circuits"' }, async ({ name, path }) => {
    const target = path === undefined ? null : filePath(path, EXT);
    const title = String(name ?? target?.split('/').pop().slice(0, -EXT.length) ?? 'Untitled').trim();
    if (!title) throw new Error('Expected a project name');
    if (target && await exists(target)) throw new Error(`${target} already exists. Choose another name, or use project.open to change that file`);
    if (!await app._confirmLeave()) throw new Error('The open project could not be saved');
    app.setProject(new Project(newProjectData(target ? target.split('/').pop().slice(0, -EXT.length) : title)), target && { type: 'cloud', path: target });
    if (target) await save();
    return { ...overview(), path: target };
  });
  add('project.open', 'Open a saved project.', { path: 'string' }, async ({ path }) => {
    if (!await app.openLocation({ type: 'cloud', path: filePath(path, EXT) }, { quiet: true })) throw new Error(`Could not open ${path}`);
    return overview();
  });
  add('project.openDoc', 'Activate a sheet or PCB.', { docId: 'string' }, ({ docId }) => {
    if (!project().getDoc(docId)) throw new Error(`Unknown document. Use one of ${project().docs.map(d => `${d.id} (${d.name})`).join(', ')}`);
    app.openDoc(docId);
    return overview();
  });
  add('project.save', 'Save the current project and return its path. path saves it there from now on.', { path: 'string?' }, save);
  add('project.export', 'Write one file made from the project.', { path: '"/Documents/Lamp.png"', type: `optional, from the extension: ${EXPORTS}` }, async ({ path, type }) => {
    project();
    const ext = /\.[a-z]+$/i.exec(String(path))?.[0].toLowerCase();
    const kind = type ?? { '.png': 'schematic', '.svg': 'schematic', '.csv': 'bom', '.net': 'netlist', '.zip': 'fabrication' }[ext];
    const allowed = { schematic: ['.png', '.svg'], board: ['.png', '.svg'], bom: ['.csv'], 'pick-place': ['.csv'], netlist: ['.net'], gerber: ['.zip'], fabrication: ['.zip'] }[kind];
    if (!allowed) throw new Error(`Unknown export type. Use one of ${EXPORTS}`);
    if (!allowed.includes(ext)) throw new Error(`A ${kind} export needs a path ending in ${allowed.join(' or ')}`);
    const target = filePath(path, ext);
    if (kind === 'schematic') open('sch');
    if (['board', 'gerber', 'fabrication', 'pick-place'].includes(kind)) open('pcb');
    const item = await wandesk().fs.write(target, await app.exportBlob(kind, ext), { overwrite: true, createMissingParents: true });
    return { path: item?.path || target };
  });
  add('edit.undo', 'Undo in the active document.', {}, undo);
  add('edit.redo', 'Redo in the active document.', {}, redo);
  add('library.search', 'Find built-in components by keyword, with their pins.', { query: 'string?' }, ({ query }) => ({
    components: searchComponents(query).map((d) => {
      const { id, name, value, category } = d;
      const b = footprintBox(d);
      return query ? { id, name, value, pins: describePins(d), sizeMm: [round(b.maxX - b.minX), round(b.maxY - b.minY)] } : { id, value, category };
    }),
  }));
  add('schematic.build', 'Place parts and join their pins by net name in one step. Parts without x and y are arranged automatically.', {
    parts: '[{ ref: "R1", component: "res-0603", value?: "10k", x?: mil, y?: mil, rot?: 0|90|180|270, mirror?: true }]',
    nets: '{ NET_NAME: ["R1.1", "D1.A"] } pins by number or name; refs already on the sheet work too',
    noConnect: '["U1.5", "U2.*"] pins left open on purpose, .* for every pin in no net; optional',
    title: 'string?', replace: 'true clears the sheet first; default false adds to it',
  }, ({ parts = [], nets = {}, noConnect = [], title, replace = false }) => build(parts, nets, noConnect, title, replace));
  add('schematic.read', 'Return the active sheet in the form schematic.build accepts.', {}, () => {
    const doc = sheet(), p = project(), netlist = p.netlist();
    const here = [...doc.items()].filter(o => o.t === 'part');
    const ids = new Set(here.map(o => o.id));
    const open = netlist.sheets.get(doc.id).noErc;
    return {
      parts: here.map(o => ({ ref: o.designator, component: o.comp, value: o.value, x: o.x / mil(1), y: o.y / mil(1), rot: o.rot || 0, ...(o.mirror && { mirror: true }) })),
      nets: Object.fromEntries(netlist.nets.map(n => [n.name, n.nodes.filter(v => ids.has(v.partId)).map(v => `${v.ref}.${v.pin}`)]).filter(([name, pins]) => pins.length > 1 || (pins.length && netlist.nets.find(n => n.name === name).named))),
      noConnect: here.flatMap(o => placeSymbol(p.library[o.comp], o).pins.filter(v => open.has(`${v.x},${v.y}`)).map(v => `${o.designator}.${v.num}`)),
    };
  });
  add('schematic.set', 'Change a part. The board follows at the next board.build.', { ref: 'string', value: 'string?', newRef: 'string?' }, ({ ref, value, newRef }) => {
    const p = project();
    const doc = p.sheets.find(d => [...d.items()].some(o => o.t === 'part' && o.designator === ref));
    if (!doc) throw new Error(`No part "${ref}". Parts: ${refs().join(', ') || 'none'}`);
    if (newRef !== undefined && (!/^[A-Za-z_]+\d+$/.test(newRef) || refs().includes(newRef))) throw new Error(`"${newRef}" is taken or not a designator such as R7`);
    const part = [...doc.items()].find(o => o.t === 'part' && o.designator === ref);
    doc.store.transact('Change part', s => s.update(part.id, { ...(value !== undefined && { value: String(value) }), ...(newRef !== undefined && { designator: newRef }) }));
    return { ref: newRef ?? ref, value: String(value ?? part.value) };
  });
  add('schematic.place', 'Place one part and return its pins in mils.', {
    component: 'library ID', x: 'mil', y: 'mil', ref: 'string?', value: 'string?', rot: '0|90|180|270',
  }, ({ component, x, y, ref, value, rot = 0 }) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('Expected x and y in mils. schematic.build also places parts without them');
    build([{ ref, component, x, y, value, rot }], {}, [], undefined, false);
    const part = [...sheet().items()].filter(o => o.t === 'part').at(-1);
    return {
      partId: part.id, designator: part.designator,
      pins: placeSymbol(project().library[part.comp], part).pins.map(({ num, name, x, y }) => ({ num, name, x: x / mil(1), y: y / mil(1) })),
    };
  });
  add('schematic.connect', 'Join pins on the active sheet. The app routes the wires.', { net: 'string, the net name', pins: '["R1.2", "D1.A"]' }, ({ net, pins }) => build([], { [net]: pins }, [], undefined, false));
  add('schematic.wire', 'Draw a wire on the active sheet through exact points. Prefer schematic.connect.', { points: '[[x,y] in mils or "R1.2", ...]' }, ({ points }) => {
    const doc = sheet(), p = project();
    if (!Array.isArray(points) || points.length < 2) throw new Error('Expected at least two points, each [x, y] in mils or a pin such as "R1.2"');
    const parts = [...doc.items()].filter(o => o.t === 'part');
    const pts = points.flatMap((point) => {
      if (Array.isArray(point) && point.length === 2) return point.map(coordinate);
      if (typeof point !== 'string') throw new Error('Each point is [x, y] in mils or a pin such as "R1.2"');
      const [{ part, num }] = resolvePins(point, parts, p.library);
      const pin = placeSymbol(p.library[part.comp], part).pins.find(v => v.num === num);
      return [pin.x, pin.y];
    });
    const wire = { id: uid(), t: 'wire', pts };
    doc.store.transact('Place wire', s => s.add(wire));
    return { wireId: wire.id };
  });
  add('board.build', 'Make or update the board from the schematic: size, placement, ground pours, routing and the rule check.', {
    width: 'mm, optional', height: 'mm, optional',
    parts: '{ J1: [x, y, rot?, "bottom"?] } centre positions in mm, optional; the rest is placed automatically',
    rearrange: 'true moves every part not listed in parts; default false keeps placed parts',
    ground: 'net for the pours on both sides, default the ground net; false for none',
    rules: '{ trackWidth?, clearance?, viaDiameter?, viaDrill?, edgeClearance? } in mm',
    wide: '{ VCC: 0.8 } track width in mm per net, optional',
    route: 'false skips routing',
  }, buildBoard);
  add('board.read', 'Return the board size, component positions in mm and what is not routed.', {}, () => {
    const ed = open('pcb');
    return boardState(ed);
  });
  add('check.erc', 'Run electrical rules checks on all sheets. Positions are in mils.', {}, () => {
    const p = project();
    return report(runErc(p.sheetObjects(), p.library, p.netlist()), mil(1));
  });
  add('check.drc', 'Run design rules checks on the board, unrouted nets included. Positions are in mm.', {}, async () => {
    const list = await open('pcb').runDrc();
    if (!list) throw new Error('The design rule check could not run. Try again');
    return report(list, mm(1));
  });

  const refs = () => project().sheets.flatMap(d => [...d.items()].filter(o => o.t === 'part').map(o => o.designator));
  const report = (list, unit) => ({
    errors: list.filter(m => m.severity === 'error').length,
    warnings: list.filter(m => m.severity !== 'error').length,
    messages: list.slice(0, 40).map(({ severity, rule, message, x, y }) => ({ severity, rule, message, x: Math.round(x / unit * 100) / 100, y: Math.round(y / unit * 100) / 100 })),
  });

  function build(specs, nets, noConnect, title, replace) {
    if (!Array.isArray(specs) || !nets || typeof nets !== 'object' || Array.isArray(nets) || !Array.isArray(noConnect)) throw new Error('Expected parts as an array, nets as { NAME: ["R1.1", "R2.2"] } and noConnect as an array');
    const p = project(), ed = open('sch'), doc = ed.doc;
    const current = [...doc.items()];
    const keep = replace ? current.filter(o => o.t !== 'part' && !WIRING.has(o.t)) : current;
    const before = new Map(current.filter(o => o.t === 'part').map(o => [o.designator, o]));
    const sheets = p.sheetObjects().map(s => (s.id === doc.id ? { ...s, objects: keep } : s));
    const taken = new Set(sheets.flatMap(s => s.objects.filter(o => o.t === 'part').map(o => o.designator)));
    const next = designatorAllocator(sheets);
    for (const s of specs) if (s?.ref) next.reserve(s.ref);
    const lib = Object.assign(Object.create(null), p.library);
    const added = specs.map((s) => {
      const def = p.library[s?.component] ?? definition(s?.component);
      lib[def.id] = def;
      const designator = s.ref ?? next(def.prefix || 'U');
      if (!/^[A-Za-z_]+\d+$/.test(designator)) throw new Error(`"${designator}" is not a designator such as R1`);
      if (taken.has(designator)) throw new Error(`${designator} is already used. Give another ref, or pass replace: true to redraw the sheet`);
      taken.add(designator);
      if (s.rot !== undefined && !ROTATIONS.includes(s.rot)) throw new Error(`${designator}: rot must be 0, 90, 180 or 270`);
      if ((s.x === undefined) !== (s.y === undefined)) throw new Error(`${designator}: give both x and y, or neither`);
      return {
        id: uid(), t: 'part', comp: def.id, x: s.x === undefined ? undefined : gridded(s.x), y: s.y === undefined ? undefined : gridded(s.y), rot: s.rot, mirror: !!s.mirror,
        designator, value: String(s.value ?? def.value ?? ''), uid: before.get(designator)?.uid ?? uid('u'),
      };
    });
    const onSheet = keep.filter(o => o.t === 'part');
    const all = [...onSheet, ...added];

    // Nets by pin, checked before anything is drawn.
    const netlist = p.netlist(), wanted = new Map(), pinNet = new Map();
    const pinKey = (part, num) => `${part.id}:${num}`;
    for (const [net, pins] of Object.entries(nets)) {
      if (!net.trim() || !Array.isArray(pins)) throw new Error(`Net "${net}" needs a list of pins such as ["R1.1", "R2.2"]`);
      const found = pins.flatMap(ref => resolvePins(ref, all, lib));
      for (const { part, num } of found) {
        const other = pinNet.get(pinKey(part, num));
        if (other && other !== net) throw new Error(`Pin ${part.designator}.${num} is in both ${other} and ${net}. Put pins that touch in one net`);
        pinNet.set(pinKey(part, num), net);
      }
      wanted.set(net, [...new Map(found.map(v => [pinKey(v.part, v.num), v])).values()]);
    }
    const netOf = (part, num) => pinNet.get(pinKey(part, num)) ?? (onSheet.includes(part) ? netlist.byPin.get(pinKey(part, num)) : undefined);
    const meta = arrangeParts(added, onSheet, lib, netOf, doc.sheet);
    const pinAt = ({ part, num }) => ({ ...placeSymbol(lib[part.comp], part).pins.find(v => v.num === num) });
    const open_ = noConnect.flatMap((ref) => {
      const whole = String(ref).endsWith('.*') && all.find(o => o.designator === ref.slice(0, -2));
      return whole ? lib[whole.comp].symbol.pins.map(v => ({ part: whole, num: v.num })).filter(v => !netOf(v.part, v.num)) : resolvePins(ref, all, lib);
    }).map(pinAt);
    const drawing = [...keep.filter(o => o.t !== 'part'), ...all];
    const wires = netlist.sheets.get(doc.id)?.wireNet;
    const drawn = wireNets(drawing, lib, new Map([...wanted].map(([net, pins]) => [net, pins.map(pinAt)])), {
      netOfPin: (id, num) => pinNet.get(`${id}:${num}`) ?? netlist.byPin.get(`${id}:${num}`), netOfWire: id => wires?.get(id), sheet: meta,
    });

    for (const part of added) p.ensureComponent(lib[part.comp]);
    doc.store.transact('Build schematic', (s) => {
      if (meta.size !== doc.sheet.size || title !== undefined) s.update('sheet', { size: meta.size, ...(title !== undefined && { title: String(title) }) });
      if (replace) for (const o of current) if (!keep.includes(o)) s.remove(o.id);
      for (const o of [...added, ...drawn]) s.add(o);
      for (const { x, y } of open_) s.add({ t: 'noerc', x, y });
    });
    ed.fitContent();
    return {
      parts: Object.fromEntries(added.map(o => [o.designator, [o.x / mil(1), o.y / mil(1), o.rot]])),
      erc: report(runErc(p.sheetObjects(), p.library, p.netlist()), mil(1)),
    };
  }

  function boardState(ed) {
    const b = bboxOfFlat(ed.doc.board.outline), a = ed.analysis();
    return {
      size: [round(b.maxX - b.minX), round(b.maxY - b.minY)],
      parts: Object.fromEntries([...ed.doc.items()].filter(o => o.t === 'comp').map(o => [o.designator, [round(o.x - b.minX), round(o.y - b.minY), o.rot || 0, ...(o.side === 'bottom' ? ['bottom'] : [])]])),
      unrouted: Object.fromEntries(a.unrouted),
    };
  }

  async function buildBoard({ width, height, parts = {}, rearrange = false, ground, rules = {}, wide = {}, route = true }) {
    const p = project();
    if (!refs().length) throw new Error('The schematic is empty. Use schematic.build first');
    if ((width === undefined) !== (height === undefined)) throw new Error('Give both width and height in mm, or neither');
    if (width !== undefined && !(width >= 5 && height >= 5 && width <= 500 && height <= 500)) throw new Error('width and height are in mm, from 5 to 500');
    const nets = p.netlist().nets;
    const known = nets.map(n => n.name);
    const gnd = ground === undefined ? nets.find(n => n.ground)?.name : ground;
    for (const n of [...(gnd ? [gnd] : []), ...Object.keys(wide)]) if (!known.includes(n)) throw new Error(`No net "${n}". Nets: ${known.join(', ')}`);
    for (const r of Object.keys(parts)) if (!refs().includes(r)) throw new Error(`No part "${r}". Parts: ${refs().join(', ')}`);
    for (const [r, v] of Object.entries(parts)) if (!Array.isArray(v) || !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || (v[2] ?? 0) % 90) throw new Error(`parts.${r} must be [x, y, rot] with x and y in mm and rot 0, 90, 180 or 270`);
    const allowed = ['trackWidth', 'clearance', 'viaDiameter', 'viaDrill', 'edgeClearance'];
    for (const [k, v] of Object.entries(rules)) if (!allowed.includes(k) || !(v > 0)) throw new Error(`Unknown rule "${k}". Use ${allowed.join(', ')} in mm`);

    if (!p.boards.length) p.addBoard();
    const ed = open('pcb'), doc = ed.doc, lib = p.library;
    const fresh = ![...doc.items()].some(o => o.t === 'comp');
    applySync(doc, planSync(p, doc));
    const comps = [...doc.items()].filter(o => o.t === 'comp');
    let box = bboxOfFlat(doc.board.outline);
    const [w, h] = width !== undefined ? [width, height] : fresh ? suggestedSize(comps, lib) : [round(box.maxX - box.minX), round(box.maxY - box.minY)];
    const resized = round(box.maxX - box.minX) !== w || round(box.maxY - box.minY) !== h;
    box = { minX: box.minX, minY: box.minY, maxX: box.minX + mm(w), maxY: box.minY + mm(h) };
    const inside = (c) => { const b = pcbBounds(c, lib); return b.minX >= box.minX && b.minY >= box.minY && b.maxX <= box.maxX && b.maxY <= box.maxY; };
    const fixed = comps.filter(c => parts[c.designator]).map((c) => {
      const [x, y, rot = 0, side = 'top'] = parts[c.designator];
      return { ...c, x: box.minX + mm(x), y: box.minY + mm(y), rot: ((rot % 360) + 360) % 360, side };
    });
    const stay = comps.filter(c => !parts[c.designator] && !rearrange && inside(c));
    const todo = comps.filter(c => !parts[c.designator] && !stay.includes(c));
    const spots = arrangeBoard(todo, [...fixed, ...stay], lib, box, net => net === gnd || nets.find(n => n.name === net)?.labels.some(l => l.kind === 'power'));

    doc.store.transact('Build board', (s) => {
      if (resized) s.update('board', { outline: [box.minX, box.minY, box.maxX, box.minY, box.maxX, box.maxY, box.minX, box.maxY] });
      const classes = Object.fromEntries(Object.entries(doc.rules.netClasses || {}).map(([k, c]) => [k, { ...c, nets: c.nets.filter(n => !(n in wide)) }]));
      for (const [net, size] of Object.entries(wide)) classes[`Wide ${net}`] = { width: mm(size), clearance: mm(rules.clearance ?? doc.rules.clearance / 1e6), nets: [net] };
      s.update('rules', { ...Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, mm(v)])), netClasses: classes });
      for (const c of fixed) s.update(c.id, { x: c.x, y: c.y, rot: c.rot, side: c.side });
      for (const [id, at] of spots) s.update(id, at);
      if (route) for (const o of [...doc.items()]) if (((o.t === 'track' || o.t === 'arc') && o.net) || o.t === 'via' || o.t === 'pour') s.remove(o.id);
    });
    if (route) {
      const run = async (list) => {
        const res = await app.kernel.autoroute(doc.snapshot(), lib, { nets: list, timeLimitMs: 15000 });
        doc.store.transact('Autoroute', (s) => {
          for (const t of res.tracks) s.add({ t: 'track', ...t });
          for (const v of res.vias) s.add({ t: 'via', ...v });
        });
      };
      const left = () => [...ed.analysis().unrouted.keys()];
      const signals = left().filter(n => n !== gnd);
      if (signals.length) await run(signals);
      if (gnd) {
        const m = doc.rules.edgeClearance;
        const pts = [box.minX + m, box.minY + m, box.maxX - m, box.minY + m, box.maxX - m, box.maxY - m, box.minX + m, box.maxY - m];
        doc.store.transact('Ground pours', (s) => {
          for (const layer of ['bottom', 'top']) s.add({ t: 'pour', layer, pts, net: gnd, clearance: doc.rules.pourClearance, removeIslands: true, thermals: true, priority: 0, name: `${gnd} ${layer}` });
        });
        await ed.repour();
        // Ground pads the pours do not reach get tracks of their own.
        for (let i = 0; i < 2 && left().includes(gnd); i++) { await run([gnd]); await ed.repour(); }
      }
    } else await ed.repour();
    const list = await ed.runDrc();
    if (!list) throw new Error('The design rule check could not run. Use check.drc');
    ed.fitBoard();
    return { ...boardState(ed), tracks: [...doc.items()].filter(o => o.t === 'track').length, vias: [...doc.items()].filter(o => o.t === 'via').length, drc: report(list, mm(1)) };
  }

  const registry = createRegistry(() => defs);

  return { overview, saveToCloud, undo, redo, ...registry };
}
