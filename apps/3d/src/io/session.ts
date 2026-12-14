import { recentList } from '../../../../shared/recent';
import { openWandeskPath, wandeskSaveTarget } from './desktop-files';
import { app, onAppReady } from '../app/app';
import { prefs, formatDate } from '../app/prefs';
import { encodeDocument, decodeDocument, otherRecoveries, readRecovery } from './native';
import { projectUiState, fileEvents } from './files';

import { bumpRecent, MAX_RECENT, type RecentEntry } from './recentlist';

export { MAX_RECENT, type RecentEntry };

export interface Snapshot {
  key: string;
  name: string;
  time: number;
  size: number;
  /** why it was taken (e.g. "Before New File"); timed auto saves have none */
  reason?: string;
  /** the last auto save of another tab that was closed or crashed */
  recovery?: boolean;
}

const DB = 'p3d-session';
const FILES = 'files';
const KV = 'kv';
export const MAX_SNAPSHOTS = 5;
const MAX_SNAPSHOT_TOTAL = 512 * 1024 * 1024;

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!dbPromise)
    dbPromise = new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') return rej(new Error('IndexedDB unavailable'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(FILES);
        r.result.createObjectStore(KV);
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  return dbPromise;
}

async function idb<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T | undefined> {
  const d = await db();
  return new Promise((res, rej) => {
    const tx = d.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => res(req ? (req.result as T) : undefined);
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });
}

const get = <T>(store: string, key: string) => idb<T>(store, 'readonly', (s) => s.get(key)).catch(() => undefined);
const put = (store: string, key: string, value: unknown) => idb(store, 'readwrite', (s) => void s.put(value, key)).catch(() => undefined);
const del = (store: string, key: string) => idb(store, 'readwrite', (s) => void s.delete(key)).catch(() => undefined);

/** Small persistent key/value store for UI state (bookmarks, recent folders). */
export const kvGet = <T>(key: string) => get<T>(KV, `ui:${key}`);
/** Rejects when the value could not be stored (storage full or blocked); a no-op without IndexedDB. */
export const kvSet = (key: string, value: unknown): Promise<unknown> =>
  typeof indexedDB === 'undefined' ? Promise.resolve(undefined) : idb(KV, 'readwrite', (s) => void s.put(value, `ui:${key}`));

// ---------------------------------------------------------------------------
// recent files

let recent: RecentEntry[] = [];
const listeners = new Set<() => void>();
export function onSessionChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((f) => f());

/** Most recently used first. */
export function recentFiles(): readonly RecentEntry[] {
  return recent;
}

/** The stored list (other tabs may have changed it since this one read it), else this tab's. */
const records = recentList<RecentEntry>('recent');

export async function recordRecent(name: string, bytes: Uint8Array) {
  const path = openWandeskPath();
  if (!path) return;
  recent = bumpRecent(recent, { name, path, time: Date.now(), size: bytes.length }).list;
  notify();
  await records.write(recent);
}

export async function recentBytes(name: string): Promise<Uint8Array | null> {
  const path = recent.find(entry => entry.name === name)?.path;
  if (!path) return null;
  const sdk = (globalThis as typeof globalThis & { wandesk: { fs: { read(path: string): Promise<Blob> } } }).wandesk;
  return new Uint8Array(await (await sdk.fs.read(path)).arrayBuffer());
}

export async function clearRecent() {
  recent = [];
  await records.write(recent);
  notify();
}

/** Load a project from bytes into the application (as Open does). */
export function loadProjectBytes(bytes: Uint8Array, name: string, reason = 'Before Opening a File') {
  const { doc, extra } = decodeDocument(bytes);
  if (reason) fileEvents.beforeReplace(reason);
  app.setDocument(doc);
  app.filename = name;
  // Preferences ▸ Save & Load ▸ Load UI
  if (extra.ui && typeof extra.ui === 'object' && prefs.use_load_ui) projectUiState.load(extra.ui as Record<string, unknown>);
  app.dirty = false;
}

export async function openRecent(name: string): Promise<boolean> {
  try {
    const bytes = await recentBytes(name);
    if (!bytes) return false;
    loadProjectBytes(bytes, name);
    const path = recent.find(entry => entry.name === name)?.path;
    if (path) fileEvents.saveTarget = wandeskSaveTarget(path, name);
    void recordRecent(name, bytes);
    app.report('INFO', `Opened "${name}"`);
    return true;
  } catch (e) {
    app.report('ERROR', `Cannot open "${name}": ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

// ---------------------------------------------------------------------------
// startup file

let startup: Uint8Array | null = null;

export function hasStartupFile() {
  return !!startup;
}

export async function saveStartupFile() {
  const bytes = encodeDocument(app.doc, { ui: projectUiState.save() });
  // a failed write (storage full or unavailable) is reported, not taken for saved
  await idb(KV, 'readwrite', (s) => void s.put(bytes, 'startup'));
  startup = bytes;
  notify();
}

export async function clearStartupFile() {
  startup = null;
  await del(KV, 'startup');
  notify();
}

/** Load the saved startup file; false when there is none (or it cannot be read). */
export function loadStartupFile(): boolean {
  if (!startup) return false;
  try {
    loadProjectBytes(startup, 'untitled.blend', '');
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// timed autosave snapshots

let lastSnapshotRevision = -1;
let lastSnapshotTime = Date.now();

const storedSnapshots = async () => (await get<Snapshot[]>(KV, 'snapshots')) ?? [];

/** Auto saves to offer, newest first (with the sessions other closed or crashed tabs left). */
export async function listSnapshots(): Promise<Snapshot[]> {
  const tabs = (await otherRecoveries()).map((e): Snapshot => ({ key: e.key, name: e.name, time: e.time, size: e.bytes.length, reason: 'Another tab', recovery: true }));
  return [...(await storedSnapshots()), ...tabs].sort((a, b) => b.time - a.time);
}

export async function takeSnapshot(reason?: string) {
  const bytes = encodeDocument(app.doc, { ui: projectUiState.save() });
  const name = app.filename;
  const list = (await storedSnapshots()).sort((a, b) => b.time - a.time);
  const key = `snapshot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const next: Snapshot[] = [{ key, name, time: Date.now(), size: bytes.length, reason }, ...list];
  // at most MAX_SNAPSHOTS, and within the size budget (the newest always stays)
  let total = 0;
  const keep = next.filter((sn, i) => (total += sn.size) && (i === 0 || (i < MAX_SNAPSHOTS && total <= MAX_SNAPSHOT_TOTAL)));
  // the copy must be stored before it is listed (a full disk would leave an entry without data)
  await idb(FILES, 'readwrite', (s) => void s.put(bytes, key));
  for (const old of next) if (!keep.includes(old)) await del(FILES, old.key);
  await put(KV, 'snapshots', keep);
  lastSnapshotRevision = app.revision;
  lastSnapshotTime = Date.now();
}

export async function openSnapshot(s: Snapshot): Promise<boolean> {
  const bytes = s.recovery ? (await readRecovery(s.key))?.bytes : await get<Uint8Array>(FILES, s.key);
  if (!bytes) {
    app.report('ERROR', 'This auto save is no longer available');
    return false;
  }
  try {
    loadProjectBytes(bytes, s.name);
    app.dirty = true;
    app.report('INFO', `Recovered the auto save from ${formatDate(s.time)}`);
    return true;
  } catch (e) {
    app.report('ERROR', `The auto save could not be opened: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

function snapshotTick() {
  if ((prefs as unknown as { use_auto_save_temporary_files?: boolean }).use_auto_save_temporary_files === false) return;
  const minutes = Math.max(1, prefs.autosave_interval || 2);
  if (app.revision === lastSnapshotRevision || !app.dirty) return;
  if (Date.now() - lastSnapshotTime < minutes * 60_000) return;
  void takeSnapshot().catch(() => {});
}

// ---------------------------------------------------------------------------
// startup

async function init() {
  await records.load();
  recent = records.read();
  startup = (await get<Uint8Array>(KV, 'startup')) ?? null;
  notify();
}

export const sessionReady = typeof window === 'undefined' ? Promise.resolve() : init().catch(() => {});

/** Read the recent files list again (another tab may have changed it). */
export async function reloadRecent() {
  await records.load();
  recent = records.read();
  notify();
}

fileEvents.opened.push((name, bytes) => void recordRecent(name, bytes));
fileEvents.saved.push((name, bytes) => void recordRecent(name, bytes));
fileEvents.loadStartup = loadStartupFile;
// unsaved work is kept as an auto save before it is replaced (New, Open, Revert, …)
fileEvents.beforeReplace = (reason: string) => {
  if (!app.dirty || !app.undo.canUndo) return;
  void takeSnapshot(reason).catch(() => {});
};
fileEvents.openRecent = openRecent;

let resolveFresh: (fresh: boolean) => void = () => {};
/**
 * Resolves once startup settled: true for a fresh start (no session recovered, nothing edited,
 * not ?factory-startup). A fresh start begins from the user's startup file.
 */
export const freshStart = new Promise<boolean>((res) => (resolveFresh = res));

onAppReady((a) => {
  if (typeof window === 'undefined') return resolveFresh(false);
  setInterval(snapshotTick, 30_000);
  const initialDoc = a.doc;
  const factory = new URLSearchParams(location.search).has('factory-startup');
  setTimeout(() => {
    const ready = (window as unknown as { appReady?: Promise<void> }).appReady ?? Promise.resolve();
    void Promise.all([ready, sessionReady]).then(() => {
      const fresh = !factory && a.doc === initialDoc && !a.undo.canUndo;
      if (fresh && startup && loadStartupFile()) a.dirty = false;
      resolveFresh(fresh);
    });
  }, 0);
});
