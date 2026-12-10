/**
 * The owner's review worker: deploying it to their own Wandesk account,
 * keeping it up to date, and calling it (from any account).
 *
 * The worker's address and build are kept in the owner's private app KV.
 * A review link never authorizes deploying or updating anything: only the
 * worker this account created and recorded is ever touched.
 */
import { workerURL, COMMENT_DELIVERY_PENDING } from './protocol.js';
import { authorize, refuseCredential } from './auth.js';

export const WORKER_KEY = 'video-studio-review-worker-v1';
export const BUNDLE_PATH = 'worker/video-studio-review-worker.js';

const deployments = new WeakMap();

const unreachable = () => new Error('Could not reach the review server. Check your connection and try again.');

/**
 * Call an operation on a review worker. Errors carry .status from the
 * worker (401, 403, 404, 409, 429...).
 */
export async function call(wandesk, server, input, { timeout = 30_000 } = {}) {
  server = workerURL(server);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const body = JSON.stringify(input);
    let headers = await authorize(wandesk, server, body);
    const send = async () => {
      try {
        return await wandesk.workers.exec(`${server}/api`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body, signal: controller.signal, redirect: 'error' });
      } catch {
        throw unreachable();
      }
    };
    let res = await send();
    if (res.status === 401 && refuseCredential(wandesk, headers)) {
      headers = await authorize(wandesk, server, body);
      res = await send();
    }
    const data = await res.json().catch(() => null);
    if (res.ok && !data) throw unreachable();
    if (!res.ok) throw Object.assign(new Error(data?.message || 'The review server had a problem. Try again.'), {
      status: res.status,
      ...(data?.code === COMMENT_DELIVERY_PENDING ? { code: data.code } : {}),
    });
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** The recorded worker address for this account, or null. */
export async function ownWorker(wandesk) {
  const config = await wandesk.kv.get(WORKER_KEY);
  try {
    return config?.server ? workerURL(config.server) : null;
  } catch {
    return null;
  }
}

async function bundle(fetcher) {
  const res = await fetcher(new URL(BUNDLE_PATH, document.baseURI).href, { cache: 'no-cache' });
  if (!res.ok) throw new Error('The review server could not be prepared.');
  const source = await res.text();
  const build = /video-studio-review-worker build=([a-z0-9]+)/.exec(source)?.[1];
  const builtAt = Number(/ at=(\d+)/.exec(source.slice(0, 160))?.[1]) || 0;
  if (!build) throw new Error('The review server could not be prepared.');
  return { source, build, builtAt };
}

/**
 * Make sure this account's review worker exists and runs the current
 * build; returns its origin. Deploys it on first use. progress(text) gets
 * short status lines for the dialog.
 */
export async function deploy(wandesk, { progress = () => {}, fetcher = (...a) => fetch(...a), wait = (ms) => new Promise((r) => setTimeout(r, ms)), attempts = 20 } = {}) {
  const account = wandesk.authToken;
  const sameAccount = () => {
    if (wandesk.authToken !== account) throw new Error('Your Wandesk account changed. Reload the page.');
  };
  let config = await wandesk.kv.get(WORKER_KEY);
  progress('Preparing the review server...');
  const { source, build, builtAt } = await bundle(fetcher);
  sameAccount();
  if (!config) {
    const name = `video-review-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const file = await wandesk.fs.write('video-studio/worker/review-worker.js', source, { overwrite: true, dedupeName: false, createMissingParents: true });
    sameAccount();
    const created = await wandesk.workers.create(name, file.path);
    sameAccount();
    config = { name, server: workerURL(created?.url || `https://next.wandesk.ai`), path: file.path, build, builtAt };
    await wandesk.kv.set(WORKER_KEY, config);
  } else if (config.build !== build && !(config.builtAt > builtAt)) {
    // Updates only move forward, so an old cached copy of the app never rolls a worker back.
    await wandesk.fs.write(config.path, source, { overwrite: true, dedupeName: false });
    sameAccount();
    config = { ...config, build, builtAt };
    await wandesk.kv.set(WORKER_KEY, config);
  }
  progress('Starting the review server...');
  const server = workerURL(config.server);
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await wandesk.workers.exec(`${server}/health`, { headers: { 'x-wandesk-no-auth': '1' }, redirect: 'error' });
      if (res.ok) {
        const h = await res.json();
        if (h.build === config.build || (config.builtAt && h.builtAt > config.builtAt)) return server;
      }
    } catch {
      /* still starting */
    }
    sameAccount();
    await wait(1000);
  }
  throw new Error('The review server is still starting. Try again in a moment.');
}

/** deploy() once per page and account; later calls reuse the result. */
export function ensureWorker(wandesk, opts) {
  let entry = deployments.get(wandesk);
  if (!entry || entry.account !== wandesk.authToken) {
    entry = { account: wandesk.authToken, pending: deploy(wandesk, opts) };
    deployments.set(wandesk, entry);
    entry.pending.catch(() => {
      if (deployments.get(wandesk) === entry) deployments.delete(wandesk);
    });
  }
  return entry.pending;
}
