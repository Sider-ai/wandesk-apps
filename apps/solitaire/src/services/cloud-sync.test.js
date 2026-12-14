import { describe, it, expect, afterEach } from 'vitest';
import {
  wandeskAvailable, pullStats, pushStats, pullSave, pushSave, clearSave,
} from './cloud-sync.js';

// The save/stats arbitration in main.js depends on this module's contract
// exactly: a failed cloud read must be distinguishable from a key that has
// never been written, or a transient failure gets treated as "empty" and a
// worse local value silently overwrites a better remote one. This module is
// trivially fakeable by assigning a fake `wandesk` onto globalThis — vitest
// runs in the node environment, and wandesk-sync.js only ever references the
// bare global `wandesk`, so a plain `globalThis.wandesk = {...}` is enough.
const ORIGINAL_WANDESK = globalThis.wandesk;

afterEach(() => {
  if (ORIGINAL_WANDESK === undefined) delete globalThis.wandesk;
  else globalThis.wandesk = ORIGINAL_WANDESK;
});

function installFakeWandesk({ kvGet, kvSet, maxValueSize = 100000 } = {}) {
  globalThis.wandesk = {
    kv: {
      MAX_VALUE_SIZE: maxValueSize,
      get: kvGet || (async () => null),
      set: kvSet || (async () => {}),
      del: async () => {},
    },
  };
}

describe('wandeskAvailable', () => {
  it('uses the host KV service without an application identity', () => {
    delete globalThis.wandesk;
    expect(wandeskAvailable()).toBe(false);
    installFakeWandesk();
    expect(wandeskAvailable()).toBe(true);
  });
});

describe('pullStats / pullSave (read contract)', () => {
  it('yields { ok: false } on a read failure', async () => {
    installFakeWandesk({ kvGet: async () => { throw new Error('network'); } });
    const result = await pullStats();
    expect(result.ok).toBe(false);
  });

  it('yields { ok: true, value: null } for a key that has never been written — '
    + 'this is the distinction the original bug conflated', async () => {
    installFakeWandesk({ kvGet: async () => null });
    const result = await pullSave();
    expect(result).toEqual({ ok: true, value: null });
  });

  it('parses and returns a stored value', async () => {
    installFakeWandesk({ kvGet: async () => JSON.stringify({ played: 3 }) });
    const result = await pullStats();
    expect(result).toEqual({ ok: true, value: { played: 3 } });
  });

  it('nothing throws when wandesk is undefined entirely', async () => {
    delete globalThis.wandesk;
    await expect(pullStats()).resolves.toEqual({ ok: false, value: null });
    await expect(pullSave()).resolves.toEqual({ ok: false, value: null });
  });
});

describe('kvSet contract (pushStats / pushSave)', () => {
  it('refuses (returns false) when the payload exceeds MAX_VALUE_SIZE', async () => {
    installFakeWandesk({ maxValueSize: 4 });
    await expect(pushSave({ big: 'this is well over four bytes' })).resolves.toBe(false);
  });

  it('succeeds and writes the JSON payload within the size limit', async () => {
    let written = null;
    installFakeWandesk({
      maxValueSize: 1000,
      kvSet: async (key, value) => { written = { key, value }; },
    });
    await expect(pushStats({ played: 1 })).resolves.toBe(true);
    expect(written).toEqual({ key: 'stats', value: JSON.stringify({ played: 1 }) });
  });

  it('returns false rather than throwing when the underlying set call rejects', async () => {
    installFakeWandesk({ kvSet: async () => { throw new Error('boom'); } });
    await expect(pushSave({ v: 1 })).resolves.toBe(false);
  });

  it('nothing throws when wandesk is undefined entirely', async () => {
    delete globalThis.wandesk;
    await expect(pushStats({})).resolves.toBe(false);
    await expect(pushSave({})).resolves.toBe(false);
  });
});

describe('clearSave', () => {
  it('nothing throws when wandesk is undefined entirely', async () => {
    delete globalThis.wandesk;
    await expect(clearSave()).resolves.toBeUndefined();
  });

  it('deletes the saved game without an application identity', async () => {
    installFakeWandesk();
    let deleted;
    globalThis.wandesk.kv.del = async key => { deleted = key; };
    await clearSave();
    expect(deleted).toBe('savedGame');
  });

  it('nothing throws when the underlying del call rejects', async () => {
    globalThis.wandesk = {
      kv: { del: async () => { throw new Error('boom'); }, MAX_VALUE_SIZE: 100000, get: async () => null, set: async () => {} },
    };
    await expect(clearSave()).resolves.toBeUndefined();
  });
});
