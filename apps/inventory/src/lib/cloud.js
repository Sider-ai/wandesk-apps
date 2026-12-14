import { database } from '../database.js';
import { apply } from './changes.js';
import {
  cachePut, cacheGet, queuePut, queueGet, queueAll, queueClear, queueCount,
  clearOffline, getOwner, setOwner,
} from './offline.js';

export const syncEvents = new EventTarget();
let syncError = null;
export const lastSyncError = () => syncError;

let pending = 0;
let flushing = null;
let retryTimer = null;
let retryDelay = 4000;
const RETRY_MAX = 60000;

/**
 * Try the queue again soon, backing off up to a minute. The 'online'
 * event replays after a real offline stretch, but a write that died on
 * the wire while the browser still claimed to be online has no event
 * to wake it — without this, "Syncing 1 change…" would sit in the
 * banner until a reload.
 */
function scheduleRetry() {
  if (retryTimer || isOffline()) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    flushQueue().catch(() => {});
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX);
}

/** Writes waiting for a connection (mirrored count, kept fresh). */
export function pendingWrites() {
  return pending;
}

async function refreshPending() {
  pending = await queueCount().catch(() => pending);
  syncEvents.dispatchEvent(new Event('change'));
}

/** Explicitly offline — not "unknown", which test and server runtimes are. */
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * A failure worth queueing over: the browser says offline, or the
 * request itself died on the wire. Anything else is a real error.
 */
const isNetworkError = (err) => isOffline() || err instanceof TypeError || /failed to fetch|network|RPC timeout/i.test(err.message);

// KV values are JSON. Detach them at the persistence boundary so the
// memory fallback and delayed writes have the same snapshot semantics
// as IndexedDB and the server, even when callers mutate their objects.
const copyValue = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));

/** A safety copy must reach the cloud, not just the offline queue. */
export async function kvSetConfirmed(key, value) {
  if (isOffline()) throw new Error('Connect to save a safety snapshot');
  const before = await queueGet(key);
  await chainWrite(key, async () => {
    await database.set(key, copyValue(value));
    await cachePut(key, copyValue(value));
    const current = await queueGet(key);
    if (current && current.id === before?.id) await queueClear([key]);
    await refreshPending();
  });
}

/* ---------- Reads ---------- */

export async function kvGet(key) {
  const local = (await queueAll()).flatMap(row => row.value.changes ?? []).filter(item => item.key === key);
  if (local.length) return copyValue(local.at(-1).value);
  try {
    const value = await database.get(key);
    await cachePut(key, value).catch(() => {});
    return value;
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = await cacheGet(key);
    if (!cached) throw err;
    return copyValue(cached.value);
  }
}

/* ---------- Writes ---------- */

/**
 * Direct writes to one key go out one at a time, in call order. Two on
 * the wire at once can land on the server in either order — typing "12"
 * into a stocktake row fires a write per keystroke, and HTTP/2 happily
 * finishes the "12" before the "1" — leaving the cloud holding the
 * older value while the mirror shows the newer, a loss that surfaces
 * only on the next reload or another device.
 */
const writeChains = new Map();

function chainWrite(key, run) {
  const chain = writeChains.get(key) ?? { tail: Promise.resolve(), queuedId: null };
  const next = chain.tail.then(() => run(chain));
  // The stored tail never rejects, so one failed write can't poison
  // every write after it.
  const tail = next.catch(() => {});
  chain.tail = tail;
  writeChains.set(key, chain);
  tail.then(() => {
    if (chain.tail === tail) writeChains.delete(key);
  });
  return next;
}

// A preceding request in this chain can fail and queue itself after a
// later caller took its snapshot. That row is older too; an offline
// edit made in the meantime has a different id and remains protected.
const supersedes = (current, before, chain) => current
  && (current.id === before?.id || current.id === chain.queuedId);

// One immutable receipt per operation. Retrying after a lost reply cannot
// apply a stock delta twice. Changes are rebased against the latest rows.
async function sendBatch(key, { changes, at }) {
  if (await database.get(key)) return;
  const writes = [];
  for (const item of changes) {
    const value = apply(await database.get(item.key), item.patch);
    writes.push({ key:item.key, value:item.remove ? undefined : value });
  }
  await database.set([...writes, {key,value:{at}}]);
  await Promise.all(writes.map(row => cachePut(row.key,row.value ?? null).catch(() => {})));
}

export async function commitChanges(changes) {
  const key = 'inv:op:' + crypto.randomUUID();
  const payload = {changes, at:Date.now()};
  if (!isOffline() && !pending) {
    try { await sendBatch(key, payload); return; }
    catch (err) { if (!isNetworkError(err)) throw err; }
  }
  await queuePut(key,payload);
  await refreshPending();
  scheduleRetry();
}

export const kvDel = key => database.del(key);

export function flushQueue() {
  if (flushing) return flushing;
  flushing = (async () => {
    let sent = 0;
    syncError = null;
    try {
      for (const row of await queueAll()) {
        await sendBatch(row.key, row.value);
        await queueClear([row.key]);
        sent++;
      }
    } catch (error) {
      if (!isNetworkError(error)) {
        syncError = error;
        syncEvents.dispatchEvent(new Event('error'));
      }
    } finally {
      await refreshPending();
      flushing = null;
    }
    if (pending) scheduleRetry();
    else if (sent) syncEvents.dispatchEvent(new Event('flushed'));
    return sent;
  })();
  return flushing;
}

/** Prime the mirrored pending count (call once at boot). */
export async function initSync() {
  syncError = null;
  clearTimeout(retryTimer);
  retryTimer = null;
  await refreshPending();
}

/* ---------- Account scoping ---------- */

/**
 * Bind the mirror and queue to the account that owns them. On a shared
 * browser, a different user signing in must not be shown the previous
 * user's mirrored data when a read falls back to the cache — or worse,
 * have the previous user's queued writes replayed into their account
 * by the boot-time flush. An unknown id (an offline boot, where
 * getUser can't answer) means "same as before": signing in as someone
 * else can't have happened without a connection.
 *
 * A wipe that fails rethrows and fails the boot: showing this account
 * the previous one's data is the worse outcome, and the marker stays
 * with the data so the next boot retries.
 */
export async function adoptAccount(userId) {
  const id = userId ? String(userId) : '';
  if (!id) return;
  let prev = await getOwner().catch(() => null);
  if (prev && prev !== id) {
    await clearOffline();
    await refreshPending();
  }
  await setOwner(id).catch(() => {});
}

/**
 * Forget the mirror on sign-out, so the next user starts clean. The
 * owner marker lives with the mirror and leaves with it; if the wipe
 * fails it stays put, and the next sign-in retries the wipe before
 * trusting anything left behind — which is why nothing here may remove
 * the marker on its own.
 */
export async function releaseAccount() {
  try {
    await clearOffline();
  } catch (err) {
    console.error('Sign-out could not clear the offline mirror', err);
  }
  await refreshPending();
}
