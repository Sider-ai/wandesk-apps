/**
 * Each user's own record of the help desks they belong to, kept in their
 * own key-value store (`hdu:me`) so it follows them across devices:
 *
 *   desks:  { "<server>/<desk>": { server, desk, name, role, at } }
 *   last:   the desk they used most recently
 */
import { sdk } from './sdk.js';
import { USER_DOC_KEY } from '../shared/keys.js';

export const deskRef = (server, desk) => `${server}/${desk}`;

export async function loadUserDoc() {
  const doc = (await sdk().kv.get(USER_DOC_KEY)) || {};
  return { desks: doc.desks || {}, last: doc.last || null, prefs: doc.prefs || {} };
}

export async function rememberDesk(entry) {
  const ref = deskRef(entry.server, entry.desk);
  await sdk().kv.update(USER_DOC_KEY, {
    [`desks.${ref}`]: { server: entry.server, desk: entry.desk, name: entry.name, role: entry.role, at: Date.now() },
    last: ref,
  });
  return ref;
}

export async function forgetDesk(ref) {
  await sdk().kv.remove(USER_DOC_KEY, `desks.${ref}`);
}

export async function setLast(ref) {
  await sdk().kv.update(USER_DOC_KEY, { last: ref });
}

export async function savePref(name, value) {
  await sdk().kv.update(USER_DOC_KEY, { [`prefs.${name}`]: value });
}
