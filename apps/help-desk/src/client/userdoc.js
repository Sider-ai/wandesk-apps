import { database } from '../database.js';
import { USER_DOC_KEY } from '../shared/keys.js';

const preferences = 'hdu:preferences';
export const deskRef = (server, desk) => `${server}/${desk}`;

export async function loadUserDoc() {
  const [desks, doc] = await Promise.all([database.get(USER_DOC_KEY), database.get(preferences)]);
  return { desks: desks || {}, last: doc?.last || null, prefs: doc?.prefs || {} };
}

export async function rememberDesk({server, desk, name, role}) {
  const ref = deskRef(server, desk);
  await database.update(USER_DOC_KEY, { [ref]: { server, desk, name, role, at:Date.now() } });
  await setLast(ref);
  return ref;
}

export function forgetDesk(ref) {
  return database.remove(USER_DOC_KEY, ref);
}

export function setLast(ref) {
  return database.update(preferences, { last: ref });
}

export function savePref(name, value) {
  return database.update(preferences, { [`prefs.${name}`]: value });
}
