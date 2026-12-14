import { database, model } from '../database.js';

export class KVConflictError extends Error {
  constructor(key) {
    super(`The value at ${key} changed during the write.`);
    this.name = 'KVConflictError';
    this.key = key;
  }
}

const INITIAL = 'initial';

export async function readKV(key) {
  const { value, stamp } = model.preference(key)
    ? { value: await database.get(key) }
    : await database.readVersion(key);
  return {
    raw: value == null ? null : JSON.stringify(value),
    revision: stamp ?? INITIAL,
    deleted: Boolean(stamp && value == null),
  };
}

export async function compareAndSetKV(key, expected, raw, { revision = crypto.randomUUID() } = {}) {
  const value = raw === null ? null : JSON.parse(raw);
  if (model.preference(key)) {
    if (value === null) await database.del(key);
    else await database.set(key, value);
    return { raw, revision: INITIAL };
  }
  try {
    await database.conditional(key, expected.revision === INITIAL ? null : expected.revision, value, revision);
    return { raw, revision };
  } catch (err) {
    if (err.status === 409) throw new KVConflictError(key);
    throw err;
  }
}

export async function getKV(key) {
  return (await readKV(key)).raw;
}

/**
 * Keep a tombstone so a delayed writer cannot resurrect a deleted value, and
 * resolve to the value removed, for the caller to clean up what stood behind
 * it. A key holding nothing - never written, or already deleted - is left
 * alone, since there is nothing a delayed writer could bring back. A delete
 * that a write overtakes is retried against that write: it was asked to
 * remove whatever is there.
 */
export async function deleteKV(key) {
  for (let attempt = 0; ; attempt++) {
    const expected = await readKV(key);
    if (expected.raw === null) return null;
    try {
      await compareAndSetKV(key, expected, null);
      return expected.raw;
    } catch (err) {
      if (!(err instanceof KVConflictError) || attempt >= 3) throw err;
    }
  }
}
