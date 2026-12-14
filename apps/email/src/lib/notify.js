/**
 * The message a notification click is about, from `data` or from the
 * `target` the handler wrote. Null for a tap on a sensitive push, which
 * carries neither.
 */
export const clickedMessage = ({ target, data } = {}) => {
  if (typeof data?.id === 'string' && data.id) return data.id;
  const match = /[?&]message=([0-9a-f-]{36})(?:&|$)/i.exec(target ?? '');
  return match ? match[1].toLowerCase() : null;
};
