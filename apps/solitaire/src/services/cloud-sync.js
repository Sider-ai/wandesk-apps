const KV_STATS_KEY = 'stats';
const KV_SAVE_KEY = 'savedGame';

export function wandeskAvailable() {
  return typeof wandesk !== 'undefined' && !!wandesk?.kv;
}

// Reports both whether the read succeeded and what it found, because a key
// that has never been written (value: null) is not the same situation as a
// read that failed (ok: false) — callers must not merge/push on the latter,
// or a transient fetch failure can clobber better remote data with stale
// local data that only looks newer because the remote was unreachable.
async function kvGet(key) {
  if (!wandeskAvailable()) return { ok: false, value: null };
  try {
    const raw = await wandesk.kv.get(key);
    return { ok: true, value: raw ? JSON.parse(raw) : null };
  } catch {
    return { ok: false, value: null };
  }
}

async function kvSet(key, value) {
  if (!wandeskAvailable()) return false;
  try {
    const payload = JSON.stringify(value);
    const limit = wandesk.kv.MAX_VALUE_SIZE;
    // The docs do not publish this as a number, so read it rather than assume.
    if (typeof limit === 'number' && payload.length > limit) return false;
    await wandesk.kv.set(key, payload);
    return true;
  } catch {
    return false;
  }
}

// pullStats/pullSave resolve to { ok, value }. ok is false when the fetch
// itself failed or KV is unavailable — callers must treat that as
// "unknown", not "empty", and must not merge or push on top of it. ok is
// true with value: null when the key legitimately has never been written.
export const pullStats = () => kvGet(KV_STATS_KEY);
export const pushStats = stats => kvSet(KV_STATS_KEY, stats);
export const pullSave = () => kvGet(KV_SAVE_KEY);
export const pushSave = save => kvSet(KV_SAVE_KEY, save);

export async function clearSave() {
  if (!wandeskAvailable()) return;
  try {
    await wandesk.kv.del(KV_SAVE_KEY);
  } catch {
    // Ignore.
  }
}
