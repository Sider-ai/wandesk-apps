// Every WanDesk SDK call goes through this module so the rest of the app works
// the same with or without WanDesk (signed out, offline, or in tests).

let sdk = null;

/**
 * Waits briefly for the SDK script (loaded async) and returns it or null.
 * Stops at once when the script failed to load (offline, or blocked), which
 * index.html records in window.__wandeskFailed.
 */
export async function loadWandesk(timeoutMs = 5000) {
  if (sdk) return sdk;
  const start = Date.now();
  const waiting = () => !window.wandesk && !window.__wandeskFailed && Date.now() - start < timeoutMs;
  while (typeof window !== 'undefined' && waiting()) {
    await new Promise((r) => setTimeout(r, 50));
  }
  sdk = typeof window !== 'undefined' && window.wandesk ? window.wandesk : null;
  return sdk;
}

/**
 * After loadWandesk() gave up waiting: calls `fn` if the SDK script still
 * arrives (a slow connection), so the session is not left without an account
 * and cloud storage.
 */
export function onWandeskArrived(fn) {
  if (sdk || typeof document === 'undefined') return;
  const script = document.querySelector('script[src*="/apps/wandesk-sdk.js"]');
  script?.addEventListener('load', () => {
    if (sdk || !window.wandesk) return;
    sdk = window.wandesk;
    fn(sdk);
  }, { once: true });
}

export const wandesk = () => sdk;
export function setWandeskForTests(p) { sdk = p; }

/** 'app' inside the Wandesk desktop, 'web' on a normal website, or 'none'. */
export function env() {
  return sdk?.env || 'none';
}

export function isSignedIn() {
  try { return !!sdk?.auth?.isSignedIn?.(); } catch { return false; }
}

/** Cloud storage is available when running as a WanDesk app or signed in. */
export const cloudAvailable = () => !!sdk?.fs && (env() === 'app' || isSignedIn());

const pictureCache = new Map();

export async function getUser() {
  if (!sdk) return null;
  try { return await sdk.auth.getUser(); } catch { return null; }
}

/** Profile picture as a data URL, or null. Cached briefly in memory only. */
export async function getProfilePicture() {
  if (!sdk?.auth?.getProfilePicture) return null;
  const hit = pictureCache.get('me');
  if (hit && Date.now() - hit.at < (hit.value ? 300_000 : 60_000)) return hit.value;
  let value = null;
  try {
    const pic = await sdk.auth.getProfilePicture();
    value = typeof pic === 'string' && pic.startsWith('data:image/') ? pic : null;
  } catch { value = null; }
  pictureCache.set('me', { value, at: Date.now() });
  return value;
}

export async function signIn() {
  if (!sdk) throw new Error('WanDesk is not available');
  const res = await sdk.auth.signIn();
  pictureCache.clear();
  return res;
}

/** The account changed without signIn or signOut here (wandesk.js's <wandesk-user-menu>): drops the previous one's picture. */
export function accountChanged() {
  pictureCache.clear();
}

export async function signOut() {
  if (!sdk) return;
  pictureCache.clear();
  await sdk.auth.signOut();
}

/** True when an error from wandesk.fs means the path does not exist. */
export function isMissing(err) {
  const code = err?.code || err?.error?.code || err?.message || '';
  // NotFoundError: the browser's own file storage (OPFS) has no such file.
  if (err?.name === 'NotFoundError') return true;
  return /subject_does_not_exist|not_found|does not exist|404/i.test(String(code)) || err?.status === 404;
}

/** WanDesk timestamps are Unix seconds; normalise to milliseconds. */
export const toMs = (t) => (!t ? 0 : t < 1e12 ? t * 1000 : t);

// Settings live in one small KV entry (a single item read on load and written
// on change), never in a per-setting key, to keep reads and writes minimal.
export const KV_SETTINGS_KEY = 'circuits:settings:v1';

export async function kvGet(key) {
  if (!sdk?.kv || !cloudAvailable()) return undefined;
  try { return await sdk.kv.get(key); } catch { return undefined; }
}

export async function kvSet(key, value) {
  if (!sdk?.kv || !cloudAvailable()) return false;
  try { await sdk.kv.set(key, value); return true; } catch { return false; }
}
