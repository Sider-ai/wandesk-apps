// The parts of WanDesk SDK collaboration uses (the real SDK or a test fake).
import type { PeerApi } from './peers';

export interface CollabWandesk {
  authToken?: string;
  APIOrigin: string;
  appID?: string;
  perms?: {
    request(resource: string, details?: Record<string, unknown>): Promise<unknown>;
    Resource?: { KV_SHARE?: string };
  };
  auth: {
    isSignedIn(): boolean;
    signIn(): Promise<unknown>;
    getUser(): Promise<{ uuid: string; username: string }>;
  };
  kv: {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown, options?: unknown): Promise<unknown>;
  };
  fs: {
    write(path: string, data: string | Blob, options?: Record<string, unknown>): Promise<{ path: string }>;
    getReadURL(path: string, expiresIn?: string): Promise<string>;
  };
  workers: {
    create(name: string, path: string): Promise<{ url?: string }>;
    exec(url: string, init: { method?: string; headers?: Record<string, string>; body?: string; signal?: AbortSignal; redirect?: RequestRedirect }): Promise<Response>;
  };
  events?: {
    onLocal(subject: string, fn: (payload: { event?: { key?: string; ts?: number; value?: unknown } }) => void, options?: { includeValue?: boolean }): Promise<{ off(): void }>;
  };
  peer?: PeerApi;
}

/** The page's WanDesk SDK, when it offers what collaboration needs. */
export function collabWandesk(): CollabWandesk {
  const p = (globalThis as { wandesk?: Partial<CollabWandesk> }).wandesk;
  if (!p?.workers?.exec || !p.workers.create || !p.kv?.get || !p.fs?.getReadURL || !p.auth?.getUser)
    throw new Error('Shared documents need WanDesk. Open Photo Studio from Wandesk or check your connection, then try again.');
  return p as CollabWandesk;
}
