// The desktop SDK. index.html loads it with the page (unless online access is off), so the top bar
// can show its account menu (src/ui/usermenu.ts); the rest of the app works without it, offline
// included, so a load that failed is not an error. Features load it again here when needed and say
// so (WANDESK_LOADED) for listeners such as the top bar and file integration.

const SDK_URL = '/apps/wandesk-sdk.js';

interface WandeskSDK {
  env?: string;
}

const sdk = () => (globalThis as unknown as { wandesk?: WandeskSDK }).wandesk ?? null;
/** Fired on window when the SDK arrived after the page had started without it. */
export const WANDESK_LOADED = 'wandesk-loaded';
let loading: Promise<WandeskSDK | null> | null = null;

/** The SDK, loading it once; null when it cannot be reached. */
export function loadWandesk(timeoutMs = 15000): Promise<WandeskSDK | null> {
  if (sdk()) return Promise.resolve(sdk());
  if (loading) return loading;
  loading = new Promise<WandeskSDK | null>((resolve) => {
    if (typeof document === 'undefined') return resolve(null);
    const done = () => {
      clearTimeout(timer);
      resolve(sdk());
      if (!sdk()) loading = null;
      else if (typeof dispatchEvent === 'function') dispatchEvent(new Event(WANDESK_LOADED));
    };
    const timer = setTimeout(done, timeoutMs);
    // index.html may still be loading it: wait for that copy instead of fetching it twice
    const pending = (globalThis as unknown as { __wandeskFailed?: boolean }).__wandeskFailed ? null : document.querySelector(`script[src="${SDK_URL}"]`);
    if (pending) {
      pending.addEventListener('load', done, { once: true });
      pending.addEventListener('error', done, { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.async = true;
    s.onload = done;
    s.onerror = () => {
      s.remove();
      done();
    };
    document.head.append(s);
  });
  return loading;
}
