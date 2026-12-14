/**
 * Everything that touches WanDesk directly (besides KV inside the backend):
 * auth, environment, profile pictures.
 */
const PIC_KEY = 'fieldservice.profilePicture';

export function wandeskAvailable() {
  return typeof globalThis.wandesk !== 'undefined';
}

export function wandeskEnv() {
  try {
    return globalThis.wandesk?.env || 'web';
  } catch {
    return 'web';
  }
}

export async function getUser() {
  return wandesk.auth.getUser();
}

/**
 * Profile picture as a data URL, cached per user so the avatar appears
 * instantly on the next visit. Only data: images are accepted.
 */
export function cachedProfilePicture(username) {
  try {
    const raw = JSON.parse(localStorage.getItem(PIC_KEY) || 'null');
    return raw && raw.user === username ? raw.url : null;
  } catch {
    return null;
  }
}

export async function fetchProfilePicture(username) {
  try {
    const url = await wandesk.auth.getProfilePicture?.();
    if (typeof url === 'string' && url.startsWith('data:image/') && url.length < 2_000_000) {
      try {
        localStorage.setItem(PIC_KEY, JSON.stringify({ user: username, url }));
      } catch {}
      return url;
    }
  } catch {}
  return null;
}

export function clearProfilePicture() {
  try {
    localStorage.removeItem(PIC_KEY);
  } catch {}
}
