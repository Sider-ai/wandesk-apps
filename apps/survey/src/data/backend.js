import { model } from '../database.js';
import { openSpace } from '../../../../shared/space.js';
import { createLocalKv } from './local-kv.js';

export function wandeskBackend(wandesk) {
  const kv = openSpace(model, () => wandesk);
  return {
    mode: 'wandesk',
    env: wandesk.env,
    kv,
    fs: {
      write: (path, data) => kv.set(path, JSON.parse(data)),
      async readText(path) {
        const doc = await kv.get(path);
        if (!doc) throw Object.assign(new Error('Survey not found'), { status: 404 });
        return JSON.stringify(doc);
      },
      delete: path => kv.del(path),
    },
    auth: {
      getUser: () => wandesk.auth.getUser(),
      getProfilePicture: () =>
        typeof wandesk.auth?.getProfilePicture === 'function' ? wandesk.auth.getProfilePicture() : Promise.resolve(null),
    },
    ai: wandesk.ai,
  };
}

function localBackend(storage = globalThis.localStorage) {
  const kv = createLocalKv({ storage, namespace: 'sv-local-kv:' });
  const fsKey = (path) => `sv-local-fs:${String(path).replace(/^\/+/, '')}`;
  const fs = {
    async write(path, data) {
      const text = typeof data === 'string' ? data : await new Response(data).text();
      storage.setItem(fsKey(path), JSON.stringify(text));
      return { path };
    },
    async readText(path) {
      const raw = storage.getItem(fsKey(path));
      if (raw == null) {
        const err = new Error('File not found');
        err.code = 'subject_does_not_exist';
        throw err;
      }
      return JSON.parse(raw);
    },
    async delete(path) {
      storage.removeItem(fsKey(path));
    },
  };
  const user = { username: 'local', uuid: 'local' };
  return {
    mode: 'local',
    env: 'web',
    kv,
    fs,
    auth: {
      getUser: async () => user,
      getProfilePicture: async () => null,
    },
    ai: null,
  };
}

export function isLocalMode(loc = globalThis.location) {
  try {
    return new URLSearchParams(loc.search).has('local');
  } catch {
    return false;
  }
}

/** Wait for the WanDesk SDK (loaded with `defer`) for up to `ms`. */
export function waitForWandesk(ms = 8000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = () => {
      if (globalThis.wandesk && globalThis.wandesk.kv) return resolve(globalThis.wandesk);
      if (Date.now() - start > ms) return resolve(null);
      setTimeout(tick, 50);
    };
    tick();
  });
}

export async function createBackend({ local = isLocalMode() } = {}) {
  if (local) return localBackend();
  const wandesk = await waitForWandesk();
  if (!wandesk) return null;
  return wandeskBackend(wandesk);
}

export { localBackend as createLocalBackend };
