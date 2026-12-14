export const MAX_TOTAL_RECIPIENTS = 200;
export const MAX_SUBJECT_CHARS = 200;
export const MAX_BODY_CHARS = 20_000;
export const isEmail = (s) => {
  const v = String(s || '').trim();
  return v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
};

export function mailtoHref({ to = [], subject = '', body = '' }) {
  const addrs = to.map((r) => (typeof r === 'string' ? r : r.email)).filter(Boolean);
  const q = new URLSearchParams();
  if (subject) q.set('subject', subject);
  if (body) q.set('body', body);
  // URLSearchParams encodes spaces as "+", which mail apps show literally.
  return `mailto:${addrs.map(encodeURIComponent).join(',')}?${q.toString().replace(/\+/g, '%20')}`;
}
