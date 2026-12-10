/**
 * Where the app is running. Inside WanDesk (env 'app') the platform owns the
 * session, so the app must not offer sign-out.
 * https://next.wandesk.ai
 */
export function isWandeskApp() {
  return typeof wandesk !== 'undefined' && wandesk.env === 'app';
}
