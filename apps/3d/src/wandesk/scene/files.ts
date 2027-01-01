// Files by path: open, save, import and export without dialogs. A file that is there is never
// replaced unless the caller says so, and a file that was only read is never written.
import type { App } from '../../app/app';
import { app } from '../../app/app';
import { emptyDocument } from '../../data/defaults';
import { ensureEvaluated } from '../../scripting/rna';
import { autosave, encodeProjectFile, fileEvents, flushScene, projectFileName } from '../../io/files';
import { openDriveFile, openWandeskPath, wandeskSaveTarget } from '../../io/desktop-files';
import { formatDefs, propsToOptions, ensureImagesReady, type FormatDef } from '../../io/formats/formatops';
import { baseOf, dirOf, extOf, joinPath, stemOf } from '../../io/vfs';
import type { WandeskHost } from '../tools';
import { fail, num, only, vec, type Obj } from './args';

interface Drive {
  stat(path: string): Promise<{ path: string }>;
  read(path: string): Promise<Blob>;
  write(path: string, data: Blob, options: Obj): Promise<{ path: string; name: string }>;
  rename(path: string, to: string): Promise<{ path: string; name: string }>;
}
const drive = (): Drive => (globalThis as unknown as { wandesk?: { fs?: Drive } }).wandesk?.fs ?? fail('Files are not available outside the Wandesk desktop');

async function exists(path: string): Promise<boolean> {
  try {
    await drive().stat(path);
    return true;
  } catch (e) {
    if ((e as { status?: number }).status === 404 || /not found|not exist|ENOENT/i.test((e as Error)?.message ?? '')) return false;
    throw e;
  }
}

/** A path that may be written: whole, with the right ending, and free unless it may be replaced. */
export async function claimPath(value: unknown, ending: string | null, overwrite: boolean): Promise<string> {
  if (typeof value !== 'string' || !value.startsWith('/') || value.endsWith('/')) fail(`path must be a whole file path such as "/Documents/scene${ending ?? '.png'}", got ${JSON.stringify(value)}`);
  if (ending && extOf(value) !== ending) fail(`path must end in ${ending} to save a scene, got ${JSON.stringify(value)}. For other formats use file.export`);
  if (!overwrite && (await exists(value))) fail(`There is already a file at ${value}. Use another name, or overwrite: true if the user wants it replaced`);
  return value;
}

const write = (path: string, data: Blob, overwrite: boolean) => drive().write(path, data, { overwrite, createMissingParents: true });
const bytesOf = (data: Uint8Array | string) => new Blob([data as Uint8Array<ArrayBuffer>]);

/** Writes the open scene to a path and goes on with that file. */
async function saveAs(target: App, path: string, overwrite: boolean) {
  const before = { filename: target.filename, target: fileEvents.saveTarget, keep: fileEvents.keepOriginal };
  for (const hook of fileEvents.beforeSave) hook();
  const bytes = encodeProjectFile();
  // named first, so that a save running by itself meanwhile goes to the same file
  target.filename = baseOf(path);
  target.dirty = false;
  try {
    const item = await write(path, bytesOf(bytes), overwrite);
    fileEvents.saveTarget = wandeskSaveTarget(item.path, item.name);
    fileEvents.keepOriginal = false;
    for (const hook of fileEvents.saved) hook(target.filename, bytes);
    target.changed('ui');
    return item.path;
  } catch (e) {
    Object.assign(target, { filename: before.filename, dirty: true });
    Object.assign(fileEvents, { saveTarget: before.target, keepOriginal: before.keep });
    throw e;
  }
}

const cleanName = (name: string) => name.replace(/\.blend$/i, '').replace(/[\\/:*?"<>|]/g, ' ').trim();

/** Saves a scene that has no file yet: at a path, or under a name in the app's folder (never replacing one). */
export async function saveNew(target: App, path: string | null, name: string): Promise<string> {
  if (path) return saveAs(target, path, true);
  target.filename = projectFileName(cleanName(name) || 'Scene');
  if (!(await autosave())) fail('The scene was built, but could not be saved. Try file.save');
  return openWandeskPath() ?? fail('The scene was built, but could not be saved. Try file.save');
}

async function save(host: WandeskHost, a: Obj) {
  only(a, ['name', 'path', 'overwrite'], 'file.save');
  if (a.name !== undefined && a.path !== undefined) fail('Give "name" or "path", not both');
  const target = host.app;
  if (a.path !== undefined && a.path !== openWandeskPath()) {
    const path = await claimPath(a.path, '.blend', a.overwrite === true);
    const old = openWandeskPath();
    // a scene the app saved by itself as "untitled" moves; a file of the user stays as it is
    if (old?.startsWith('/Apps/3d/') && /^untitled( \(\d+\))?\.blend$/.test(baseOf(old)) && !(await exists(path))) {
      if (!(await autosave())) fail('Could not save the scene');
      const moved = await drive().rename(old, path);
      target.filename = moved.name;
      fileEvents.saveTarget = wandeskSaveTarget(moved.path, moved.name);
      return { path: moved.path };
    }
    return { path: await saveAs(target, path, a.overwrite === true) };
  }
  const saveNow = async () => {
    target.dirty = true;
    if (!(await autosave())) fail('Could not save the scene. If a file with this name exists, use another one');
  };
  const name = a.name === undefined ? '' : cleanName(String(a.name));
  if (!openWandeskPath() && name) target.filename = `${name}.blend`;
  // a save running by itself marks the scene as saved when it ends, so rename only after it
  if (!(await autosave())) fail('Could not save the scene');
  if (name && openWandeskPath() && baseOf(openWandeskPath()!) !== `${name}.blend`) {
    const path = joinPath(dirOf(openWandeskPath()!), `${name}.blend`);
    if (await exists(path)) fail(`There is already a file at ${path}. Use another name`);
    target.filename = `${name}.blend`;
    await saveNow();
  } else if (!openWandeskPath()) await saveNow();
  return { path: openWandeskPath() };
}

async function open(host: WandeskHost, a: Obj) {
  only(a, ['path', 'add'], 'file.open');
  const path = String(a.path ?? '');
  if (!path.startsWith('/')) fail('path must be a whole file path such as "/Documents/scene.blend"');
  if (!(await exists(path))) fail(`No file at ${path}`);
  const ending = extOf(path);
  const scene = ending === '.blend' || ending === '.p3d';
  const def = [...formatDefs.values()].find((f) => f.importData && f.extensions.includes(ending));
  if (!scene && !def) fail(`${baseOf(path)} is not a file this app opens. It opens .blend, ${[...formatDefs.values()].flatMap((f) => (f.importData ? f.extensions : [])).join(', ')}`);
  if (scene && a.add === true) fail('Only models (.glb, .obj, .stl, .fbx …) can be added to the open scene; a .blend file is opened');
  if (!(await flushScene())) fail('The scene that is open could not be saved, so nothing was opened');
  if (scene) {
    const reports = app.reports.length;
    await openDriveFile({ path, name: baseOf(path) });
    const wrong = app.reports.slice(reports).find((r) => r.type === 'ERROR');
    if (wrong) fail(wrong.message);
    // a file of the user is only read: changes go to a copy in the app's folder until file.save names it
    if (!path.startsWith('/Apps/3d/')) fileEvents.saveTarget = null;
    app.flush();
  } else {
    const bytes = new Uint8Array(await (await drive().read(path)).arrayBuffer());
    const resources = await companions(def!, path, bytes);
    if (a.add !== true) {
      fileEvents.beforeReplace('Before Opening a File');
      fileEvents.saveTarget = null;
      fileEvents.keepOriginal = false;
      app.setDocument(emptyDocument());
      app.filename = `${stemOf(path)}.blend`;
    }
    await def!.importData!({ path, name: baseOf(path), bytes, resources }, propsToOptions(def!.importOptions ?? [], {}));
    app.pushUndo(`Open ${baseOf(path)}`);
    app.changed('doc', 'select');
    app.flush();
  }
  const objects = Object.values(app.doc.objects).filter((o) => !o.parent).map((o) => o.name);
  host.ui?.setView({ frame: 'ALL' });
  return { path, objects: objects.slice(0, 60), ...(objects.length > 60 ? { more: objects.length - 60 } : {}) };
}

/** Files a model refers to (materials, textures, buffers), read from its folder. */
async function companions(def: FormatDef, path: string, bytes: Uint8Array) {
  const have = new Map<string, Uint8Array>();
  for (let i = 0; i < 6; i++) {
    const wanted = (def.companions?.({ name: baseOf(path), bytes }, have)?.names ?? []).filter((n) => !have.has(baseOf(n)));
    let found = 0;
    for (const n of wanted) {
      const p = joinPath(dirOf(path), n);
      if (await exists(p)) have.set(baseOf(n), new Uint8Array(await (await drive().read(p)).arrayBuffer())), found++;
    }
    if (!found) break;
  }
  return have;
}

const PICTURES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

async function exportFile(host: WandeskHost, a: Obj) {
  only(a, ['path', 'overwrite', 'size'], 'file.export');
  const overwrite = a.overwrite === true;
  const ending = extOf(String(a.path ?? ''));
  const def = [...formatDefs.values()].find((f) => f.exportData && f.extensions.includes(ending));
  if (!PICTURES[ending] && !def && ending !== '.blend') fail(`path must end in one of: ${[...Object.keys(PICTURES), '.blend', ...[...formatDefs.values()].flatMap((f) => (f.exportData ? f.extensions : []))].join(', ')}; got ${JSON.stringify(a.path)}`);
  if (a.path === openWandeskPath()) fail('That is the file that is open. Use file.save');
  const path = await claimPath(a.path, null, overwrite);
  if (a.size !== undefined && !PICTURES[ending]) fail('size is for pictures only');
  if (host.app.hasPending) host.app.flush();
  await ensureImagesReady(host.app.doc);
  if (PICTURES[ending]) {
    if (!host.ui) fail('No picture can be made here');
    if (!host.app.doc.scene.camera) fail('The scene has no camera. Run scene.camera first');
    const r = host.app.doc.scene.render;
    const size = a.size === undefined ? [r.resolution_x, r.resolution_y] : vec(a.size, 2, 'size').map((x, i) => Math.round(num(x, `size[${i}]`, 16, 8192)));
    const blob = await (await fetch(host.ui.picture({ width: size[0], height: size[1], type: PICTURES[ending] }))).blob();
    const item = await write(path, blob, overwrite);
    return { path: item.path, bytes: blob.size, size };
  }
  if (ending === '.blend') {
    const data = bytesOf(encodeProjectFile());
    return { path: (await write(path, data, overwrite)).path, bytes: data.size };
  }
  ensureEvaluated();
  const out = def!.exportData!({ ...propsToOptions(def!.exportOptions ?? [], {}), selectedOnly: false }, { base: stemOf(path), path, toFiles: true });
  const extra: string[] = [];
  for (const e of out.extra ?? []) extra.push(await claimPath(joinPath(dirOf(path), e.name), null, overwrite));
  const data = bytesOf(out.bytes);
  const item = await write(path, data, overwrite);
  for (const [i, e] of (out.extra ?? []).entries()) await write(extra[i], bytesOf(e.bytes), overwrite);
  return { path: item.path, bytes: data.size, ...(extra.length ? { alsoWritten: extra } : {}) };
}

export function fileCommands(host: WandeskHost) {
  const arg = (type: string, description: string, required = false) => ({ type, description, required });
  const overwrite = arg('boolean', 'Replace the file that is there; without it that is an error');
  return [
    { id: 'file.open', group: 'file', summary: 'Open a .blend scene by path, or a model (.glb, .obj, .stl, .fbx, .dae, .ply, .usdz) as a new scene; add: true puts the model into the open scene. The file itself is not changed', args: { path: arg('string', 'Whole path', true), add: arg('boolean', 'Add the model to the open scene') }, run: (a: Obj) => open(host, a) },
    { id: 'file.save', group: 'file', summary: 'Save the scene now and return its path; name renames its file, path saves it as another file and leaves the old one as it was', args: { name: arg('string', 'File name without folder, e.g. "Lakeside cafe"'), path: arg('string', 'Whole path ending in .blend'), overwrite }, run: (a: Obj) => save(host, a) },
    { id: 'file.export', group: 'file', summary: 'Write a picture of the camera view (.png, .jpg, .webp) or the model (.glb, .gltf, .obj, .stl, .fbx, .dae, .ply, .usdz, .blend copy) to a path', args: { path: arg('string', 'Whole path; its ending chooses the format', true), size: arg('array', 'Pictures: [width, height] in pixels'), overwrite }, run: (a: Obj) => exportFile(host, a) },
  ];
}
