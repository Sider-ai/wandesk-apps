// Whole-job commands for the desktop assistant (see APP.md): describe a scene in one call, change it,
// check it, frame it. Every one answers with what is where, what is still wrong, and a picture.
import { Vector3 } from 'three';
import type { App } from '../../app/app';
import { emptyDocument, newCollection, newObject } from '../../data/defaults';
import { fileEvents, flushScene } from '../../io/files';
import { ToolError, type WandeskHost } from '../tools';
import { fail, list, only, same, type Obj } from './args';
import { aimCamera, castRay, readCamera, roleOf, solids, type CameraSpec } from './view';
import { ITEM_KEYS, Layout, LOOK_KEYS, setHeights, type Item } from './layout';
import { makeGround, makeRoom, makeSun, readGround, readLight, readRoom, setSky, TIMES, type LightSpec, type Piece, type RoomSpec } from './ground';
import { addMesh, link, placeObject, removeThing, sceneItems, writeItem } from './items';
import { checkScene } from './check';
import { claimPath, saveNew } from './files';
import { thingNames, THINGS } from './things';
import { MATERIALS } from './materials';

const BUILD = ['things', 'ground', 'room', 'light', 'camera', 'name', 'path', 'overwrite'];
const EDIT = ['add', 'set', 'remove', 'ground', 'light', 'camera'];
const note = (value: unknown) => JSON.stringify(value);

function idle(app: App) {
  if (app.modal) throw new ToolError('The user is in the middle of an interactive tool in the viewport. Ask them to finish it (Enter) or cancel it (Esc), then try again.');
  if (app.doc.mode !== 'OBJECT') app.run('object.mode_set', { mode: 'OBJECT' }, { invoke: false });
}

function addPieces(app: App, pieces: Piece[], role: string, room?: RoomSpec) {
  for (const p of pieces) {
    const ob = addMesh(app.doc, p.name, p.shape, p.materials);
    ob.custom = { wandesk_role: room && p.name === 'Floor' ? 'floor' : role, ...(room && p.name === 'Floor' ? { wandesk_room: note(room) } : {}) } as never;
    ob.hide_select = role === 'ground';
  }
}

function setLight(app: App, l: LightSpec) {
  const doc = app.doc;
  for (const ob of Object.values(doc.objects)) if (roleOf(ob) === 'sun') removeThing(doc, ob.id);
  const { data, rotation, location } = makeSun(l);
  doc.lights[data.id] = data;
  const ob = link(doc, newObject('Sun', 'LIGHT', data.id));
  ob.location = location;
  ob.rotation_euler = rotation;
  ob.custom = { wandesk_role: 'sun' } as never;
  setSky(doc, l);
}

function frame(app: App, spec: CameraSpec) {
  aimCamera(app, spec);
  const cam = app.doc.objects[app.doc.scene.camera ?? ''];
  if (cam) cam.custom = { ...(cam.custom as Obj), wandesk_camera: note({ spec: { ...spec, size: null }, at: cam.location }) } as never;
}

/** How the camera was framed, unless somebody moved it since. */
function framing(app: App): CameraSpec | null {
  const cam = app.doc.objects[app.doc.scene.camera ?? ''];
  const text = (cam?.custom as Obj | undefined)?.wandesk_camera;
  if (typeof text !== 'string') return null;
  const { spec, at } = JSON.parse(text) as { spec: CameraSpec; at: number[] };
  return at.every((x, i) => Math.abs(x - cam!.location[i]) < 1e-4) ? spec : null;
}

/** What there is, what is wrong, and the picture: the end of every command here. */
function answer(host: WandeskHost, more: Obj, notes: string[] = [], picture = true) {
  const app = host.app;
  const report = checkScene(app, framing(app)?.include);
  const shownThings = report.things.slice(0, 60).map((t) => `${t.name}: at [${t.at.join(', ')}], ${t.size.join(' x ')} m, turn ${t.turn}${t.on ? `, on ${t.on}` : ''}${t.faces ? `, faces ${t.faces}` : ''}, ${t.inPicture === 'yes' ? `${Math.round(t.visible * 100)}% visible` : t.inPicture}`);
  if (report.things.length > 60) shownThings.push(`… and ${report.things.length - 60} more`);
  const problems = [...new Set([...notes, ...report.problems])];
  return { ...more, things: shownThings, problems, ...(picture && host.ui && app.doc.scene.camera ? { dataUrl: host.ui.picture() } : {}) };
}

async function build(host: WandeskHost, a: Obj) {
  const app = host.app;
  only(a, BUILD, 'scene.build');
  const entries = list(a.things, 'things').map((e, i) => ({ e: only(e, ITEM_KEYS, `things[${i}]`), where: `things[${i}]${(e as Obj).name ? ` (${String((e as Obj).name)})` : ''}` }));
  if (!entries.length) fail(`things is empty. Each one is { "type": …, … }. Types: ${thingNames()}`);
  const room = readRoom(a.room);
  const ground = room ? null : readGround(a.ground ?? 'flat');
  if (room && a.ground !== undefined) fail('Give "room" or "ground", not both');
  const light = readLight(a.light, room ? 'indoor' : ground?.type === 'studio' ? 'studio' : 'day');
  const camera = readCamera(a.camera);
  if (a.name !== undefined && a.path !== undefined) fail('Give "name" (saved in this app\'s folder) or "path", not both');
  // all of it is worked out before the open scene is touched
  const layout = new Layout([], room);
  const items = layout.place(entries);
  const made = ground ? makeGround(ground, items) : null;
  setHeights(items, made?.height ?? (() => 0), layout.problems);
  const path = a.path === undefined ? null : await claimPath(a.path, '.blend', a.overwrite === true);

  idle(app);
  if (!(await flushScene())) fail('The scene that is open could not be saved, so no new one was started. Save it first with file.save');
  fileEvents.beforeReplace('Before New File');
  const doc = emptyDocument();
  const col = newCollection('Collection');
  doc.collections[col.id] = col;
  doc.collections[doc.scene.collection].children.push(col.id);
  fileEvents.saveTarget = null;
  fileEvents.keepOriginal = false;
  app.setDocument(doc);
  if (made) addPieces(app, [made.piece], 'ground');
  if (room) addPieces(app, makeRoom(room), 'wall', room);
  for (const p of items) writeItem(app.doc, p);
  setLight(app, light);
  app.changed('doc');
  frame(app, camera);
  app.pushUndo('Build scene');
  app.changed('doc', 'select');
  const saved = await saveNew(app, path, a.name === undefined ? 'Scene' : String(a.name));
  host.ui?.showCamera();
  return answer(host, { path: saved, ...(layout.moved.length ? { moved: layout.moved } : {}) }, layout.problems);
}

function edit(host: WandeskHost, a: Obj) {
  const app = host.app;
  only(a, EDIT, 'scene.edit');
  idle(app);
  const before = sceneItems(app);
  const names = before.map((o) => o.item.name);
  const known = (name: unknown, where: string) => before.find((o) => same(o.item.name, name)) ?? fail(`${where}: there is no thing named ${JSON.stringify(name)}. Things: ${names.join(', ') || 'none'}`);
  const gone = new Set(a.remove === undefined ? [] : list(a.remove, 'remove').map((n, i) => known(n, `remove[${i}]`).id));
  const sets = (a.set === undefined ? [] : list(a.set, 'set')).map((raw, i) => {
    const e = only(raw, ITEM_KEYS.filter((k) => k !== 'count'), `set[${i}]`);
    const old = known(e.name, `set[${i}].name`);
    if (gone.has(old.id)) fail(`set[${i}]: "${String(e.name)}" is also in "remove"`);
    const changes = LOOK_KEYS.some((k) => e[k] !== undefined);
    if (changes && !old.item.look) fail(`set[${i}]: "${old.item.name}" was not made by scene.build. It can be placed, turned and scaled here; use run_script to change its shape or material`);
    const look = { ...old.item.look };
    if (e.type !== undefined) delete look.parts, delete look.size, delete look.color, delete look.accent;
    if (e.parts !== undefined) delete look.type;
    return { old, changes, e: changes ? { ...look, ...e } : e, where: `set[${i}] (${String(e.name)})`, keep: old.item };
  });
  const adds = (a.add === undefined ? [] : list(a.add, 'add')).map((raw, i) => ({ e: only(raw, ITEM_KEYS, `add[${i}]`), where: `add[${i}]` }));
  const ground = a.ground === undefined ? null : readGround(a.ground);
  const light = a.light === undefined ? null : readLight(a.light, 'day');
  const camera = a.camera === undefined ? framing(app) : readCamera(a.camera);
  if (!sets.length && !adds.length && !gone.size && !ground && !light && a.camera === undefined) fail(`Nothing to do. Give one of: ${EDIT.join(', ')}`);

  const changed = new Set(sets.map((s) => s.old.id));
  const rest = before.filter((o) => !gone.has(o.id) && !changed.has(o.id));
  const shells = solids(app).filter((s) => s.shell);
  const floor = shells.map((s) => (s.ob.custom as Obj | undefined)?.wandesk_room).find((t) => typeof t === 'string') as string | undefined;
  const layout = new Layout(rest.map((o) => o.item), floor ? (JSON.parse(floor) as RoomSpec) : null, 7 + names.length);
  const was = new Map(before.map((o) => [o.item, { ...o.item }]));
  const placed = layout.place([...sets, ...adds]);
  const follow = [...layout.followed];
  for (const p of layout.items) if (p.on && before.some((o) => gone.has(o.id) && o.item === p.on)) (p.on = undefined), follow.push(p);
  const made = ground ? makeGround(ground, layout.items) : null;
  const surface = shells.filter((s) => ['ground', 'floor'].includes(roleOf(s.ob) ?? 'ground'));
  const height = made?.height ?? ((x: number, y: number) => { const hit = castRay(surface, new Vector3(x, y, 1000), new Vector3(0, 0, -1), 2000); return hit ? 1000 - hit.distance : 0; });
  setHeights(made ? layout.items : [...placed, ...follow], height, layout.problems);

  const doc = app.doc;
  for (const id of gone) removeThing(doc, id);
  if (made) {
    for (const s of shells) if (roleOf(s.ob) === 'ground') removeThing(doc, s.ob.id);
    addPieces(app, [made.piece], 'ground');
  }
  sets.forEach((s, i) => {
    if (s.changes) writeItem(doc, placed[i], s.old.id);
    else {
      const ob = doc.objects[s.old.id];
      const k = placed[i].look ? placed[i].scale / (ob.scale[0] || 1) : placed[i].scale / was.get(s.old.item)!.scale;
      ob.scale = ob.scale.map((x) => x * k) as [number, number, number];
      movePlain(app, ob, was.get(s.old.item)!, placed[i]);
    }
  });
  for (const p of placed.slice(sets.length)) writeItem(doc, p);
  for (const o of rest) if (follow.includes(o.item) || made) movePlain(app, doc.objects[o.id], was.get(o.item)!, o.item);
  if (light) setLight(app, light);
  app.changed('doc');
  if (camera) frame(app, camera);
  app.pushUndo('Edit scene');
  app.changed('doc', 'select');
  host.ui?.showCamera();
  return answer(host, layout.moved.length ? { moved: layout.moved } : {}, layout.problems);
}

/** Puts an object where its item is; one that was not made here keeps its tilt. */
function movePlain(app: App, ob: { id: string }, old: Item, p: Item) {
  const o = app.doc.objects[ob.id];
  if (p.look) return placeObject(o, p);
  const tilt = o.rotation_mode === 'XYZ' ? [o.rotation_euler[0], o.rotation_euler[1]] : null;
  const was = o.rotation_euler[2];
  placeObject(o, p);
  if (tilt) o.rotation_euler = [tilt[0], tilt[1], was + p.turn - old.turn];
}

const THING_ARG = { type: 'array', description: 'Things, each { type or parts, name, size, color, count, and one place: at / on / beside / around / against / scatter; turn or face }' };

/** Command definitions for the registry in commands.js. */
export function sceneCommands(host: WandeskHost) {
  const arg = (type: string, description: string, required = false) => ({ type, description, required });
  return [
    {
      id: 'scene.build',
      group: 'scene',
      summary: 'Build a whole new scene from a description, light it, frame it and save it; returns the path, what is wrong and a picture',
      args: {
        things: { ...THING_ARG, required: true },
        ground: arg('string|object', '"flat" (default), "hills" or "studio", or { type, material, bumps, hills, size }'),
        room: arg('object', 'Instead of ground: { size: [width, depth], height, floor, wall, walls: ["back", "left"] }'),
        light: arg('string|object', `${Object.keys(TIMES).join(', ')}, or { time, from, high, strength }`),
        camera: arg('string|object', '"auto" (default) or a side such as "front-right", or { look, high, include, margin, lens, ratio, size }'),
        name: arg('string', 'File name, saved in the app folder'),
        path: arg('string', 'Or the whole path, ending in .blend'),
        overwrite: arg('boolean', 'Replace an existing file at path'),
      },
      run: (a: Obj) => build(host, a),
    },
    {
      id: 'scene.edit',
      group: 'scene',
      summary: 'Change the open scene in one step: add, set (by name) and remove things, light, ground; refits the camera',
      args: { add: { ...THING_ARG, required: false }, set: arg('array', 'Things to change: { name, and only what changes }'), remove: arg('array', 'Names'), ground: arg('string|object', 'As in scene.build'), light: arg('string|object', 'As in scene.build'), camera: arg('string|object', 'As in scene.build') },
      run: (a: Obj) => edit(host, a),
    },
    {
      id: 'scene.check',
      group: 'scene',
      summary: 'Look the open scene over: what is cut off, hidden, floating, sunk, touching, too close, turned away or without a material; with a picture',
      args: { picture: arg('boolean', 'false leaves the picture out') },
      run: (a: Obj) => {
        only(a, ['picture'], 'scene.check');
        return answer(host, {}, [], a.picture !== false);
      },
    },
    {
      id: 'scene.camera',
      group: 'scene',
      summary: 'Point the camera so that everything, or the things named, is in the picture with a margin; any format',
      args: { look: arg('string|number', 'auto, front, front-right, right, back-right, back, back-left, left, front-left, or degrees (0 front, 90 right)'), high: arg('number', 'Degrees above the horizon'), include: arg('array', 'Names; default everything'), margin: arg('number', 'Share of the picture kept free on each side, default 0.05'), lens: arg('number', 'mm, default 35'), ratio: arg('string', '"16:9", "1:1", "9:16"…'), size: arg('array', 'Or [width, height] in pixels') },
      run: (a: Obj) => {
        const spec = readCamera(a);
        idle(host.app);
        frame(host.app, spec);
        host.app.pushUndo('Frame camera');
        host.app.changed('doc');
        host.ui?.showCamera();
        return answer(host, {});
      },
    },
    {
      id: 'scene.catalog',
      group: 'scene',
      summary: 'The ready-made things with their sizes, the materials and the kinds of light',
      args: {},
      run: () => ({ things: Object.fromEntries(Object.entries(THINGS).map(([k, t]) => [k, `${t.about}; ${t.size.join(' x ')} m`])), materials: Object.keys(MATERIALS), light: Object.keys(TIMES) }),
    },
  ];
}
