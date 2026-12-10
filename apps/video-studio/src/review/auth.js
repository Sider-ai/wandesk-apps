/**
 * Restricted credentials for talking to review workers (yours or someone
 * else's). Instead of the WanDesk session, each request carries:
 *   - an access token that can only read one small file in your own drive,
 *     holding this device's public key (made with wandesk.fs.getReadURL), and
 *   - a proof header: the private key's signature over [worker origin, that
 *     file's path, SHA-256 of the request body].
 * The worker learns who you are from the file's owner and nothing more.
 *
 * Minting tokens is rate limited by WanDesk, so a credential is kept in your
 * private app KV and reused for up to a day; one the worker refuses is
 * replaced at most once a minute.
 */
import { hash, keyPair, sign, tokenClaims } from './protocol.js';

export const PROOF_HEADER = 'x-video-review-proof';
const KV_PREFIX = 'video-studio-review-auth-v1';
const LIFETIME = 24 * 60 * 60 * 1000;

const credentials = new WeakMap();
const replaced = new WeakMap();

async function loadCredential(wandesk, parent, refused) {
  const context = (await hash(parent)).slice(0, 32);
  const key = `${KV_PREFIX}:${context}`;
  const saved = await wandesk.kv.get(key);
  if (saved?.expires > Date.now() + 60_000 && (!refused || saved.token !== refused.token)) return saved;
  const keys = saved?.keys || (await keyPair());
  // Each key pair gets its own file, so two tabs starting at once never overwrite each other's proof.
  const fingerprint = (await hash(JSON.stringify(keys.publicKey))).slice(0, 32);
  const file = await wandesk.fs.write(`video-studio/review-identity/${context}-${fingerprint}.json`, JSON.stringify({ version: 1, publicKey: keys.publicKey }), { overwrite: true, dedupeName: false, createMissingParents: true });
  const issued = Date.now();
  const url = new URL(await wandesk.fs.getReadURL(file.path, '24h'));
  const token = url.searchParams.get('token');
  const claims = tokenClaims(token);
  if (url.origin !== new URL(wandesk.APIOrigin).origin || url.pathname !== '/token-read' || !token || token === parent || claims.type !== 'access-token' || claims.full_access || !Number.isFinite(claims.exp)) {
    throw new Error('Could not create a review credential.');
  }
  const credential = { keys, path: file.path, token, expires: Math.min(issued + LIFETIME, claims.exp * 1000) };
  if (wandesk.authToken !== parent) throw new Error('Your Wandesk account changed. Reload the page.');
  await wandesk.kv.set(key, credential);
  return credential;
}

/**
 * Note that a worker refused a credential. Returns true when it is worth
 * sending the request again with a fresh one.
 */
export function refuseCredential(wandesk, headers) {
  const entry = credentials.get(wandesk);
  const value = entry?.value;
  if (entry && (entry.stale || !value || value.token !== headers?.['wandesk-auth'])) return true;
  if (!value) return false;
  if (Date.now() - (replaced.get(wandesk) || 0) < 60_000) return false;
  replaced.set(wandesk, Date.now());
  credentials.set(wandesk, { parent: entry.parent, stale: true, refused: value });
  return true;
}

/** Headers that authenticate one request body to one worker. */
export async function authorize(wandesk, server, body) {
  const parent = wandesk.authToken;
  if (!parent) throw new Error('Sign in with Wandesk to continue.');
  let entry = credentials.get(wandesk);
  if (entry?.parent !== parent || entry.stale || (entry.value && entry.value.expires <= Date.now() + 60_000)) {
    const refused = entry?.stale && entry.parent === parent && entry.refused;
    entry = { parent };
    credentials.set(wandesk, entry);
    entry.pending = loadCredential(wandesk, parent, refused).then(
      (value) => (entry.value = value),
      (error) => {
        if (credentials.get(wandesk) === entry) credentials.delete(wandesk);
        throw error;
      },
    );
  }
  const credential = await entry.pending;
  const signature = await sign(credential.keys.privateKey, [server, credential.path, await hash(body)]);
  if (wandesk.authToken !== parent) throw new Error('Your Wandesk account changed. Reload the page.');
  return {
    'wandesk-auth': credential.token,
    [PROOF_HEADER]: JSON.stringify({ version: 1, path: credential.path, signature }),
  };
}
