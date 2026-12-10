// Every WanDesk SDK call goes through this module so the app works the same
// with or without WanDesk (signed out, offline, or in tests).

export interface WandeskFSItem {
  id?: string;
  uid?: string;
  name: string;
  path: string;
  is_dir?: boolean;
  isDir?: boolean;
  size?: number | null;
  modified?: number;
  read?: () => Promise<Blob>;
}

export interface WandeskSDK {
  env?: string;
  appID?: string;
  /** Closes the app's window (inside the Wandesk desktop). */
  exit?(): void;
  auth: {
    isSignedIn(): boolean;
    signIn(opts?: Record<string, unknown>): Promise<unknown>;
    signOut(): Promise<void> | void;
    getUser(): Promise<{ username: string; uuid: string }>;
    getProfilePicture?(): Promise<string | null>;
  };
  fs: {
    write(path: string, data: Blob | string, opts?: Record<string, unknown>): Promise<WandeskFSItem>;
    read(path: string): Promise<Blob>;
    readdir(path: string, opts?: Record<string, unknown>): Promise<WandeskFSItem[]>;
    delete(path: string, opts?: Record<string, unknown>): Promise<void>;
    rename(path: string, name: string): Promise<WandeskFSItem>;
    move?(source: string, destination: string, opts?: Record<string, unknown>): Promise<WandeskFSItem>;
    stat(path: string): Promise<WandeskFSItem>;
    mkdir(path: string, opts?: Record<string, unknown>): Promise<WandeskFSItem>;
  };
  kv: {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown): Promise<boolean>;
    del(key: string): Promise<boolean>;
  };
  ui?: {
    showOpenFilePicker?(opts?: Record<string, unknown>): Promise<WandeskFSItem | WandeskFSItem[]> & { undefinedOnCancel?: Promise<WandeskFSItem | WandeskFSItem[] | undefined> };
    showSaveFilePicker?(data?: Blob | string, name?: string): Promise<WandeskFSItem> & { undefinedOnCancel?: Promise<WandeskFSItem | undefined> };
    onLaunchedWithItems?(fn: (items: WandeskFSItem[]) => void): void;
    wasLaunchedWithItems?(): boolean;
    setWindowTitle?(title: string): void;
    onWindowClose?(fn: () => void): void;
  };
}

declare global {
  interface Window {
    wandesk?: WandeskSDK;
  }
}

let sdk: WandeskSDK | null = null;
let accountGeneration = 0;
const kvWrites = new Map<string, Promise<boolean>>();

function invalidateQueuedKVWrites() {
  accountGeneration++;
}

/** Waits briefly for the SDK script (loaded with defer) and returns it or null. */
export async function loadWandesk(timeoutMs = 5000): Promise<WandeskSDK | null> {
  if (sdk) return sdk;
  const start = Date.now();
  // index.html marks a script that could not be loaded (offline, blocked): nothing will arrive.
  const failed = () => !!(window as { __wandeskFailed?: boolean }).__wandeskFailed;
  while (typeof window !== 'undefined' && !window.wandesk && !failed() && Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 40));
  }
  sdk = typeof window !== 'undefined' && window.wandesk ? window.wandesk : null;
  return sdk;
}

export const wandesk = () => sdk;
export function setWandeskForTests(p: WandeskSDK | null) {
  invalidateQueuedKVWrites();
  kvWrites.clear();
  sdk = p;
}

/** 'app' inside the Wandesk desktop, 'web' on a normal website, 'none' without the SDK. */
export function env(): string {
  return sdk?.env || 'none';
}

let windowTitle = '';
/**
 * Inside the Wandesk desktop the window and its taskbar entry show the app's
 * own title, not the page's: they name the part (and its unsaved changes) too.
 */
export function setWindowTitle(title: string) {
  if (env() !== 'app' || title === windowTitle || typeof sdk?.ui?.setWindowTitle !== 'function') return;
  windowTitle = title;
  try {
    sdk.ui.setWindowTitle(title);
  } catch {
    /* the desktop keeps its title */
  }
}

/** Inside the Wandesk desktop the session belongs to the desktop: no sign-out. */
export const canSignOut = () => env() !== 'app' && isSignedIn();

export function isSignedIn(): boolean {
  try {
    return !!sdk?.auth?.isSignedIn?.();
  } catch {
    return false;
  }
}

/** Cloud storage is usable without triggering a sign-in prompt. */
export const cloudAvailable = () => !!sdk?.fs && (env() === 'app' || isSignedIn());

let pictureCache: { value: string | null; at: number } | null = null;

export async function getUser(): Promise<{ username: string } | null> {
  if (!sdk || !cloudAvailable()) return null;
  try {
    return await sdk.auth.getUser();
  } catch {
    return null;
  }
}

/** Profile picture as a data URL, or null. Cached briefly in memory only. */
export async function getProfilePicture(): Promise<string | null> {
  if (!sdk?.auth?.getProfilePicture || !cloudAvailable()) return null;
  if (pictureCache && Date.now() - pictureCache.at < (pictureCache.value ? 300_000 : 60_000)) return pictureCache.value;
  let value: string | null = null;
  try {
    const pic = await sdk.auth.getProfilePicture();
    value = typeof pic === 'string' && pic.startsWith('data:image/') && pic.length < 2_000_000 ? pic : null;
  } catch {
    value = null;
  }
  pictureCache = { value, at: Date.now() };
  return value;
}

export async function signIn(): Promise<boolean> {
  if (!sdk) throw new Error('WanDesk is not available right now. Check your connection and try again.');
  invalidateQueuedKVWrites();
  pictureCache = null;
  try {
    await sdk.auth.signIn();
  } catch (e) {
    const code = (e as { error?: string })?.error;
    if (code === 'auth_window_closed') return false;
    if (code === 'popup_blocked') throw new Error('The sign-in window was blocked. Allow pop-ups for this site and try again.');
    throw e;
  }
  return isSignedIn();
}

/** The account changed without signIn or signOut (wandesk.js's <wandesk-user-menu>): drops what belonged to the previous one. */
export function accountChanged() {
  invalidateQueuedKVWrites();
  pictureCache = null;
}

export async function signOut(): Promise<void> {
  if (!sdk) return;
  invalidateQueuedKVWrites();
  pictureCache = null;
  await sdk.auth.signOut();
}

/** True when an error from wandesk.fs means the path does not exist. */
export function isMissing(err: unknown): boolean {
  const e = err as { code?: string; error?: { code?: string }; message?: string; status?: number; name?: string };
  const code = e?.code || e?.error?.code || e?.message || '';
  // NotFoundError: a file missing from browser storage (OPFS).
  return /subject_does_not_exist|not_found|does not exist|404/i.test(String(code)) || e?.status === 404 || e?.name === 'NotFoundError';
}

/** True when WanDesk refused a change for lack of permission (a share made view only, say). */
export function isPermissionError(err: unknown): boolean {
  const e = err as { code?: string; status?: number } | null;
  return e?.status === 403 || /^(forbidden|access_denied|permission_denied|not_authorized)$/.test(String(e?.code ?? ''));
}

/**
 * True when WanDesk could not be reached: a fetch() failure (Chrome, Firefox and
 * Safari wording), a request the SDK rejects with its XMLHttpRequest because it
 * got no answer, or one that timed out.
 */
export function isNetworkError(err: unknown): boolean {
  const e = err as { code?: string; message?: string; status?: number; readyState?: unknown } | null;
  if (!e) return false;
  if (typeof e.readyState === 'number' && e.status === 0) return true;
  if (e.code === 'request_timeout') return true;
  return err instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(e.message ?? '');
}

/** Human readable error text for storage failures. */
export function storageError(err: unknown): string {
  const e = err as { code?: string; message?: string; status?: number; name?: string };
  if (e?.code === 'storage_limit_reached' || e?.status === 413) return 'Your WanDesk storage is full. Free up space or upgrade your plan, then save again.';
  if (e?.status === 429 || e?.code === 'too_many_requests') return 'Too many requests right now. Wait a moment and try again.';
  if (isPermissionError(err)) return 'You do not have permission to change this file (it may be shared with you as view only). Save your own copy with Save As.';
  if (e?.code === 'request_timeout') return 'WanDesk took too long to answer. Check your connection and try again.';
  if (isNetworkError(err)) return 'WanDesk could not be reached. Check your connection and try again.';
  if (e?.status === 401) return 'Your WanDesk session has ended. Sign in again, then try again.';
  if (e?.name === 'QuotaExceededError') return 'This browser has run out of storage space for parts. Delete parts you no longer need, download this one, or sign in to save it to your Wandesk cloud.';
  return e?.message || 'Something went wrong while talking to Wandesk.';
}

/** WanDesk timestamps are Unix seconds; normalise to milliseconds. */
export const toMs = (t?: number) => (!t ? 0 : t < 1e12 ? t * 1000 : t);

// Settings live in one small KV entry read on load and written on change:
// never one key per setting, to keep reads and writes minimal.
export const KV_SETTINGS_KEY = 'parametric:settings:v1';

export async function kvGet<T>(key: string): Promise<T | undefined> {
  if (!sdk?.kv || !cloudAvailable()) return undefined;
  try {
    const v = await sdk.kv.get(key);
    return (v ?? undefined) as T | undefined;
  } catch {
    return undefined;
  }
}

export async function kvSet(key: string, value: unknown): Promise<boolean> {
  if (!sdk?.kv || !cloudAvailable()) return false;
  const target = sdk, generation = accountGeneration;
  let snapshot: unknown;
  try {
    snapshot = structuredClone(value);
  } catch {
    return false;
  }
  const write = async () => {
    // A queued preference belongs to the session that requested it.
    if (target !== sdk || generation !== accountGeneration || !cloudAvailable()) return false;
    try {
      await target.kv.set(key, snapshot);
      return true;
    } catch {
      return false;
    }
  };
  // Different keys are independent; writes to one key must reach storage in
  // request order, even when an earlier call is slow or fails.
  const previous = kvWrites.get(key);
  const result = previous ? previous.then(write) : write();
  kvWrites.set(key, result);
  void result.then(() => { if (kvWrites.get(key) === result) kvWrites.delete(key); });
  return result;
}
