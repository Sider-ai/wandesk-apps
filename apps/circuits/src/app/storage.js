import { recentList } from '../../../../shared/recent';
import { createFile } from '../../../../shared/cloud.ts';
import { wandesk, cloudAvailable, isMissing, toMs } from './cloud.js';

export const EXT = '.circuits';
export const CLOUD_DIR = 'Projects';
const RECENT_KEY = 'circuits:recent';
export const recent = recentList(RECENT_KEY);

const safeName = (name) => (name || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';


async function cloudWrite(path, text) {
  const fs = wandesk()?.fs;
  if (!fs) throw new Error('WanDesk storage is not available.');
  return fs.write(path, new Blob([text], { type: 'application/json' }), { overwrite: true, createMissingParents: true });
}

async function cloudRead(path) {
  const blob = await wandesk().fs.read(path);
  return blob.text();
}

/** A free file path for a new cloud project named name. */
export async function uniqueCloudPath(name) {
  const fs = wandesk()?.fs;
  const base = safeName(name);
  let existing = new Set();
  try {
    const items = await fs.readdir(CLOUD_DIR);
    existing = new Set(items.map((i) => i.name.toLowerCase()));
  } catch (err) { if (!isMissing(err)) throw err; }
  let n = 1, file = `${base}${EXT}`;
  while (existing.has(file.toLowerCase())) file = `${base} (${++n})${EXT}`;
  return `${CLOUD_DIR}/${file}`;
}

// ---- Public API ----

export async function newLocation(name) {
  return { type: 'cloud', path: await uniqueCloudPath(name) };
}

/** Writes a project's JSON text to its location. Returns the (possibly updated) location. */
export async function saveText(location, name, text) {
  if (!location) {
    const item = await createFile(CLOUD_DIR, safeName(name) + EXT, text);
    const created = { type: 'cloud', path: item.path };
    rememberRecent({ location: created, name });
    return created;
  }
  {
    const item = await cloudWrite(location.path, text);
    rememberRecent({ location: { type: 'cloud', path: item?.path || location.path }, name });
    return { type: 'cloud', path: item?.path || location.path };
  }
}

export async function loadText(location) {
  return cloudRead(location.path);
}

export async function deleteProject(location) {
  await wandesk().fs.delete(location.path);
  forgetRecent(location);
}

export async function renameCloud(location, newName) {
  const item = await wandesk().fs.rename(location.path, `${safeName(newName)}${EXT}`);
  return { type: 'cloud', path: item?.path || location.path.replace(/[^/]+$/, `${safeName(newName)}${EXT}`) };
}

export async function listProjects() {
  const out = [];
  if (cloudAvailable()) {
    try {
      const items = await wandesk().fs.readdir(CLOUD_DIR);
      for (const it of items) {
        if (it.is_dir || it.isDir || !it.name.endsWith(EXT)) continue;
        out.push({ name: it.name.slice(0, -EXT.length), location: { type: 'cloud', path: it.path }, modified: toMs(it.modified), size: it.size });
      }
    } catch (err) { if (!isMissing(err)) console.warn('Could not list projects', err); }
  }
  out.sort((a, b) => (b.modified || 0) - (a.modified || 0));
  return out;
}

export const sameLocation = (a, b) => !!a && !!b && a.path === b.path;

/** A stored location in a usable shape (the stored lists may be damaged or from another version). */
const validLocation = (l) => l?.type === 'cloud' && !!l.path && typeof l.path === 'string';

export function recentProjects() {
  try {
    const v = recent.read();
    return Array.isArray(v) ? v.filter((r) => r && validLocation(r.location)).map((r) => ({ ...r, name: String(r.name ?? 'Untitled') })) : [];
  } catch { return []; }
}

export function rememberRecent({ location, name }) {
  const list = recentProjects().filter((r) => !sameLocation(r.location, location));
  list.unshift({ location, name, opened: Date.now() });
  try { recent.write(list.slice(0, 12)); } catch { /* storage unavailable */ }
}

export function forgetRecent(location) {
  const list = recentProjects().filter((r) => !sameLocation(r.location, location));
  try { recent.write(list); } catch { /* storage unavailable */ }
}

export const locationLabel = (loc) => loc?.path || 'Wandesk';

/** Opens a .circuits file chosen from Wandesk storage. Returns { text, location, name } or null. */
export async function pickCloudFile() {
  const p = wandesk();
  if (!p?.ui?.showOpenFilePicker) return null;
  const pick = p.ui.showOpenFilePicker({ accept: [EXT, '.json'], path: `%appdata%/${CLOUD_DIR}` });
  const item = await (pick?.undefinedOnCancel ?? pick);
  if (!item) return null;
  const file = Array.isArray(item) ? item[0] : item;
  const text = await (await file.read()).text();
  return { text, location: { type: 'cloud', path: file.path }, name: file.name.replace(/\.(circuits|json)$/i, '') };
}

/** Save As into a user-chosen WanDesk folder. Returns the new location or null. */
export async function pickCloudSave(text, name) {
  const p = wandesk();
  if (!p?.ui?.showSaveFilePicker) return null;
  const pick = p.ui.showSaveFilePicker(new Blob([text], { type: 'application/json' }), `${safeName(name)}${EXT}`);
  const item = await (pick?.undefinedOnCancel ?? pick);
  if (!item) return null;
  return { type: 'cloud', path: item.path };
}

/** Reads a file from the user's device. */
export function pickDeviceFile(accept = `${EXT},.json`) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      resolve(f ? { text: await f.text(), name: f.name.replace(/\.(circuits|json)$/i, ''), file: f } : null);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/** Saves bytes or text to the user's device through a download. */
export function download(data, filename, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export { safeName };
