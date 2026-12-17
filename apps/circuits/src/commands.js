import { createRegistry } from '../../../shared/tool-registry.mjs';
import { uid } from './core/emitter.js';
import { mil } from './core/units.js';
import { Project, newProjectData } from './model/project.js';
import { findComponent, searchComponents } from './model/library/builtin.js';
import { nextDesignator } from './model/annotate.js';
import { placeSymbol } from './model/place.js';
import { runErc } from './model/erc.js';

function coordinate(n) {
  if (!Number.isFinite(n) || !Number.isSafeInteger(mil(n))) throw new Error('Expected a finite coordinate in mils');
  return mil(n);
}

export function createCommands(app) {
  function project() {
    if (!app.project) throw new Error('Open a project or use project.create first');
    return app.project;
  }
  function sheet() {
    if (app.activeEditor?.kind !== 'sch') throw new Error('Open a schematic sheet first');
    return app.activeEditor.doc;
  }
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
  const saveToCloud = async () => ({ saved: await app.save() });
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
  add('project.create', 'Create a project when none is open.', { name: 'string?' }, ({ name = 'Untitled' }) => {
    if (app.project) throw new Error('Close the current project first');
    if (typeof name !== 'string' || !name.trim()) throw new Error('Expected a project name');
    app.setProject(new Project(newProjectData(name.trim())), null);
    return overview();
  });
  add('project.openDoc', 'Activate a sheet or PCB.', { docId: 'string' }, ({ docId }) => {
    if (!project().getDoc(docId)) throw new Error('Unknown document');
    app.openDoc(docId);
    return overview();
  });
  add('project.save', 'Save the current project.', {}, saveToCloud);
  add('edit.undo', 'Undo in the active document.', {}, undo);
  add('edit.redo', 'Redo in the active document.', {}, redo);
  add('library.search', 'Find built-in components by keyword.', { query: 'string?' }, ({ query }) => ({
    components: searchComponents(query).map(({ id, name, value, category }) => ({ id, name, value, category })),
  }));
  add('schematic.place', 'Place a part and return pin coordinates in mils.', {
    component: 'library ID', x: 'mil', y: 'mil', value: 'string?', rot: '0|90|180|270',
  }, ({ component, x, y, value, rot = 0 }) => {
    const doc = sheet();
    const def = findComponent(component);
    if (!def || ![0, 90, 180, 270].includes(rot)) throw new Error('Invalid component or rotation');
    const p = project();
    const part = {
      id: uid(), t: 'part', comp: def.id, x: coordinate(x), y: coordinate(y), rot, mirror: false,
      designator: nextDesignator(p.sheetObjects(), def.prefix || 'U'), value: String(value ?? def.value ?? ''),
    };
    p.ensureComponent(def);
    doc.store.transact('Place part', s => s.add(part));
    const pins = placeSymbol(p.library[def.id], part).pins.map(({ num, x, y }) => ({ num, x: x / mil(1), y: y / mil(1) }));
    return { partId: part.id, designator: part.designator, pins };
  });
  add('schematic.wire', 'Connect points with a wire on the active sheet.', { points: '[[x,y], ...] in mils' }, ({ points }) => {
    if (!Array.isArray(points) || points.length < 2 || points.some(p => !Array.isArray(p) || p.length !== 2))
      throw new Error('Expected at least two [x,y] points');
    const wire = { id: uid(), t: 'wire', pts: points.flat().map(coordinate) };
    sheet().store.transact('Place wire', s => s.add(wire));
    return { wireId: wire.id };
  });
  add('check.erc', 'Run electrical rules checks on all sheets.', {}, () => {
    const p = project();
    return { messages: runErc(p.sheetObjects(), p.library, p.netlist()) };
  });
  add('check.drc', 'Run design rules checks on the active PCB.', {}, async () => {
    if (app.activeEditor?.kind !== 'pcb') throw new Error('Open a board first');
    return { messages: await app.activeEditor.runDrc() };
  });
  const registry = createRegistry(() => defs);

  return { overview, saveToCloud, undo, redo, ...registry };
}
