/** Access to the wandesk.js global, with a friendly failure mode. */

export function hasWandesk() {
  return typeof window !== 'undefined' && !!window.wandesk;
}

export function getWandesk() {
  if (!hasWandesk()) {
    throw new Error(
      'WanDesk SDK is not loaded. Check your connection to /apps/wandesk-sdk.js and reload the page.'
    );
  }
  return window.wandesk;
}
