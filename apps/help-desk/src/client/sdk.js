/**
 * Access to the WanDesk SDK (loaded from js.wandesk.ai by index.html, or the
 * offline stand-in in demo mode) and the signed-in user.
 */
export function sdk() {
  return typeof window !== 'undefined' ? window.wandesk : undefined;
}

let userPromise = null;
export function currentUser({ refresh = false } = {}) {
  if (refresh) userPromise = null;
  userPromise ||= Promise.all([sdk().db.scope(), sdk().auth.getUser()]).then(([scope, user]) => ({
    uuid: scope.id, username: user?.username || '', email: user?.email || null,
  }));
  userPromise.catch(() => { userPromise = null; });
  return userPromise;
}

const pictureCache = new Map();
/** The user's profile picture as a data URL, or null. */
export function profilePicture(username) {
  const key = username || '';
  if (!pictureCache.has(key)) {
    const p = (async () => {
      try {
        const fn = sdk()?.auth?.getProfilePicture;
        if (typeof fn !== 'function') return null;
        const pic = username ? await fn.call(sdk().auth, username) : await fn.call(sdk().auth);
        return typeof pic === 'string' && pic.startsWith('data:image/') ? pic : null;
      } catch {
        return null;
      }
    })();
    pictureCache.set(key, p);
  }
  return pictureCache.get(key);
}
