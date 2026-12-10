/**
 * Where the app is running. Inside WanDesk (env 'app') the platform owns the
 * session, so the app must not offer sign-out; on the open web it must.
 * https://next.wandesk.ai
 */
export function isWandeskApp() {
  return typeof wandesk !== 'undefined' && wandesk.env === 'app';
}
