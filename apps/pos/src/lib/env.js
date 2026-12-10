/**
 * Where WanDesk SDK is running: 'app' (inside a WanDesk app window), 'web', or
 * 'gui'. Inside a WanDesk app the platform owns the session, so the app never
 * offers sign-out there.
 */
export function wandeskEnv() {
  return typeof wandesk !== 'undefined' ? wandesk.env : 'web';
}

export function isWandeskApp() {
  return wandeskEnv() === 'app';
}
