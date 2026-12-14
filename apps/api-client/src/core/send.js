import { buildBody, graphqlJson } from './prepare.js';
const MAX_TIMEOUT_MS = 2 ** 31 - 1;
import { isPrivateHost } from './url.js';

/** Request headers a page cannot set with fetch; the browser drops or overrides them. */
const FORBIDDEN = new Set([
  'accept-charset', 'accept-encoding', 'access-control-request-headers', 'access-control-request-method', 'connection',
  'content-length', 'cookie', 'cookie2', 'date', 'dnt', 'expect', 'host', 'keep-alive', 'origin', 'referer', 'set-cookie',
  'te', 'trailer', 'transfer-encoding', 'upgrade', 'via',
]);

export function forbiddenHeaders(headers) {
  return headers.filter((h) => FORBIDDEN.has(h.key.toLowerCase()) || /^(proxy-|sec-)/i.test(h.key)).map((h) => h.key);
}

const SAFE_CONTENT_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];
const SAFELISTED = new Set(['accept', 'accept-language', 'content-language', 'content-type']);

/**
 * True when the browser sends this request without asking the server first
 * (no CORS preflight). Such a request reaches the server even when the
 * response is then blocked, so it must not be retried automatically unless
 * it is also safe to repeat.
 */
export function isSimpleRequest(resolved) {
  if (!['GET', 'HEAD', 'POST'].includes(resolved.method)) return false;
  for (const h of resolved.headers) {
    const k = h.key.toLowerCase();
    if (!SAFELISTED.has(k)) return false;
    if (k === 'content-type' && !SAFE_CONTENT_TYPES.includes(h.value.split(';')[0].trim().toLowerCase())) return false;
  }
  return true;
}

/**
 * Requests that are safe to send again after the browser failed. A failed
 * browser request may still have reached the server (no preflight, or a
 * response that was only blocked on the way back), so only safe methods
 * qualify.
 */
export function canRetry(resolved) {
  return ['GET', 'HEAD', 'OPTIONS'].includes(resolved.method);
}

export class SendError extends Error {
  /** beforeConnect: no connection was opened, so nothing reached the server. */
  constructor(message, { code = 'network', hint = '', transport = 'browser', beforeConnect = false, cause } = {}) {
    super(message);
    this.name = 'SendError';
    this.code = code;
    this.hint = hint;
    this.transport = transport;
    if (beforeConnect) this.beforeConnect = true;
    if (cause) this.cause = cause;
  }
}

function abortError(signal) {
  const reason = signal?.reason;
  if (reason?.name === 'TimeoutError') return new SendError(reason.message || 'The request timed out.', { code: 'timeout' });
  return new SendError('The request was cancelled.', { code: 'aborted' });
}

/** Combines a caller's signal with an optional timeout. */
function withTimeout(signal, timeoutMs) {
  if (!timeoutMs) return { signal, done() {} };
  const ctl = new AbortController();
  const timer = setTimeout(() => {
    const err = new Error(`No response after ${formatSeconds(timeoutMs)}.`);
    err.name = 'TimeoutError';
    ctl.abort(err);
  }, Math.min(timeoutMs, MAX_TIMEOUT_MS));
  const onAbort = () => ctl.abort(signal.reason);
  if (signal?.aborted) onAbort(); // Cancelled before we got here: never send.
  else signal?.addEventListener('abort', onAbort, { once: true });
  return {
    signal: ctl.signal,
    done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    },
  };
}

const formatSeconds = (ms) => (ms % 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms / 1000} s`);

async function readBody(res, signal, maxBytes) {
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    if (signal?.aborted) {
      reader.cancel().catch(() => {});
      throw abortError(signal);
    }
    let chunk;
    try {
      chunk = await reader.read();
    } catch (err) {
      if (signal?.aborted) throw abortError(signal);
      throw new SendError('The connection closed before the response finished.', { code: 'network', cause: err });
    }
    const { done, value } = chunk;
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (total > maxBytes) {
      reader.cancel().catch(() => {});
      throw new SendError(`The response is larger than ${Math.round(maxBytes / 1048576)} MB.`, { code: 'too-large' });
    }
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function headerBytes(list) {
  let n = 0;
  for (const [k, v] of list) n += k.length + v.length + 4;
  return n;
}

export async function sendBrowser(resolved, { files, signal, timeoutMs = 0, followRedirects: follow = true, maxBytes = 100 * 1048576 } = {}) {
  const t = withTimeout(signal, timeoutMs);
  const headers = new Headers();
  for (const h of resolved.headers) {
    if (FORBIDDEN.has(h.key.toLowerCase())) continue;
    try {
      headers.append(h.key, h.value);
    } catch {
      t.done();
      throw new SendError(`Header "${h.key}" has a name or value the browser does not accept.`, { code: 'bad-header' });
    }
  }
  let body;
  try {
    body = buildBody(resolved.body, files);
  } catch (err) {
    t.done();
    throw new SendError(err.message, { code: 'body' });
  }
  if (body instanceof FormData) headers.delete('content-type');
  const start = performance.now();
  let res;
  try {
    res = await fetch(resolved.url, {
      method: resolved.method,
      headers,
      body,
      redirect: follow ? 'follow' : 'manual',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: t.signal,
    });
  } catch (err) {
    t.done();
    if (t.signal?.aborted) throw abortError(t.signal);
    throw classifyFetchError(resolved, err);
  }
  const firstByte = performance.now() - start;
  try {
    if (res.type === 'opaqueredirect') {
      return {
        status: 0,
        statusText: 'Redirect not followed',
        headers: [],
        body: new Uint8Array(),
        size: { body: 0, headers: 0 },
        timings: { total: performance.now() - start, firstByte },
        transport: 'browser',
        url: resolved.url,
        redirects: [],
        warnings: ['The server sent a redirect. Browsers hide redirect details from pages; turn on following redirects to see it.'],
      };
    }
    const bytes = await readBody(res, t.signal, maxBytes);
    const list = [...res.headers];
    return {
      status: res.status,
      statusText: res.statusText,
      headers: list,
      body: bytes,
      size: { body: bytes.length, headers: headerBytes(list) },
      timings: { total: performance.now() - start, firstByte, download: performance.now() - start - firstByte },
      transport: 'browser',
      url: res.url || resolved.url,
      redirects: res.redirected ? [{ url: resolved.url, status: 0 }] : [],
      warnings: [],
    };
  } finally {
    t.done();
  }
}

function classifyFetchError(resolved, err) {
  let target;
  try {
    target = new URL(resolved.url);
  } catch {
    return new SendError('The URL is not valid.', { code: 'bad-url', cause: err });
  }
  if (!/^https?:$/.test(target.protocol)) return new SendError(`${target.protocol.replace(':', '')} URLs are not supported.`, { code: 'bad-url' });
  if (typeof location !== 'undefined' && location.protocol === 'https:' && target.protocol === 'http:' && !isPrivateHost(target.hostname)) {
    return new SendError('The browser blocked a plain http:// request from this secure page.', {
      code: 'mixed-content',
      hint: 'Use https://.',
      cause: err,
    });
  }
  return new SendError('Could not get a response.', {
    code: 'network',
    hint: isPrivateHost(target.hostname)
      ? 'Check that the server is running and allows cross-origin requests (CORS) from this page.'
      : 'The server may not allow requests from web pages (CORS), or it may be unreachable.',
    cause: err,
  });
}

export async function send(resolved, options = {}) {
  try {
    new URL(resolved.url);
  } catch {
    throw new SendError('Enter a valid URL, for example https://api.example.com/items.', { code: 'bad-url' });
  }
  const res = await sendBrowser(resolved, options);
  const dropped = forbiddenHeaders(resolved.headers);
  if (dropped.length) res.warnings.unshift(`The browser does not let pages set ${dropped.join(', ')}.`);
  return res;
}

/** The charset parameter of a response's Content-Type, lowercased, or ''. */
export function charsetOf(headers) {
  const h = headers.find(([k]) => k.toLowerCase() === 'content-type');
  return h?.[1].match(/;\s*charset\s*=\s*"?([^";\s]+)/i)?.[1].toLowerCase() || '';
}

/** Content type of a response without parameters, lowercased. */
export function contentTypeOf(headers) {
  const h = headers.find(([k]) => k.toLowerCase() === 'content-type');
  return h ? h[1].split(';')[0].trim().toLowerCase() : '';
}

export { graphqlJson };
