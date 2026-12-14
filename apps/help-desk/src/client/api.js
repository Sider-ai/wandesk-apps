import { database } from '../database.js';
import { sdk, currentUser } from './sdk.js';

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.error || 'error';
    this.field = body?.field;
    this.current = body?.current;
  }
}

/**
 * Whether an error says this person can no longer use the desk: it was
 * deleted, or they were removed. Other 403s and 404s (a worker that is being
 * redeployed, a proxy page) are passing trouble, not a reason to forget it.
 */
export function accessRevoked(e) {
  return (e?.status === 404 && e.code === 'no_desk') || (e?.status === 403 && e.code === 'not_member');
}

export const LOCAL = 'local';

function articlePath(key) {
  const match = /^hd:([\w-]+):kb:(\d+)$/.exec(key);
  return match && `knowledge/${match[1]}/${match[2]}.html`;
}

let localBackend = null;
/** The backend code is only needed in local mode, so it loads on demand. */
async function local() {
  if (!localBackend) {
    const { createBackend } = await import('../server/backend.js');
    const p = sdk();
    localBackend = createBackend({
      kv: {
        ...database,
        async get(key) {
          const path = articlePath(key);
          if (!path) return database.get(key);
          try { return { html: await (await p.fs.read(path)).text() }; }
          catch (e) { if (e.status === 404) return null; throw e; }
        },
        set(key, value, expiry) {
          const path = articlePath(key);
          return path ? p.fs.write(path, value.html, { createMissingParents:true }) : database.set(key, value, expiry);
        },
        del(key) {
          const path = articlePath(key);
          return path ? p.fs.delete(path) : database.del(key);
        },
      },
      fs: p.fs,
      ownerUuid: async () => (await currentUser()).uuid,
      log: (e) => console.error(e),
    });
  }
  return localBackend;
}

/** For tests and the offline demo. */
export function resetLocalBackend() {
  localBackend = null;
}

async function request(method, path, { body = null, raw = null, headers = {} } = {}) {
  const [p, q] = path.split('?');
  const res = await (await local()).handle({
    method,
    path: p,
    query: Object.fromEntries(new URLSearchParams(q || '')),
    body: body === null ? null : structuredClone(body),
    raw,
    headers,
    who: async () => {
      const u = await currentUser();
      return { uuid: u.uuid, username: u.username };
    },
  });
  if (res.response) return res.response;
  if (res.status >= 400) throw new ApiError(res.status, res.body);
  return res.body;
}

/** A client bound to one desk. */
export class DeskApi {
  constructor(server, desk) {
    this.server = server;
    this.desk = desk;
    this.base = `/api/d/${desk}`;
  }

  get(path, opts) { return request('GET', `${this.base}${path}`, opts); }
  post(path, body, opts) { return request('POST', `${this.base}${path}`, { ...opts, body: body ?? {} }); }
  put(path, body, opts) { return request('PUT', `${this.base}${path}`, { ...opts, body: body ?? {} }); }
  del(path, opts) { return request('DELETE', `${this.base}${path}`, opts); }

  upload(file) {
    return request('POST', `${this.base}/files`, {
      raw: file,
      headers: { 'x-file-name': encodeURIComponent(file.name || 'file'), 'content-type': file.type || 'application/octet-stream' },
    });
  }

  /** An attachment as a Blob. */
  async fileBlob(id) {
    const res = await request('GET', `${this.base}/files/${id}`);
    return res.blob();
  }
}

/** Calls that are not bound to a desk. */
export const serverApi = {
  createDesk: (body) => request('POST', '/api/desks', { body }),
};
