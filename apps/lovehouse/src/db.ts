// Love House — native WanDesk KV storage.
import { MAX_MEMORIES, type CmtItem, type Moment, type Msg } from './lib/persona';

const kv = () => (window as any).wandesk?.kv;
async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await kv()?.get(key);
    if (raw == null) return fallback;
    return (typeof raw === 'string' ? JSON.parse(raw) : raw) as T;
  } catch {
    return fallback;
  }
}

export const ensureMomentsTable = async (_appId: string) => {};

export const loadMessages = (_appId: string) => readJson<Msg[]>('messages', []);

export async function insertMessage(_appId: string, role: 'user' | 'bot', content: string): Promise<number> {
  const list = await loadMessages(_appId);
  const id = list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  list.push({ id, role, content, created_at: new Date().toISOString() });
  await kv()?.set('messages', list.slice(-200));
  return id;
}

export const loadMemories = (_appId: string) => readJson<string[]>('memories', []);

export async function addMemory(_appId: string, text: string): Promise<void> {
  const list = await loadMemories(_appId);
  list.push(text);
  await kv()?.set('memories', list.slice(-MAX_MEMORIES));
}

export const loadState = (_appId: string) => readJson<Record<string, string>>('state', {});

export async function saveState(_appId: string, key: string, value: string) {
  const map = await loadState(_appId);
  map[key] = value;
  await kv()?.set('state', map);
}

export const loadMoments = (_appId: string) => readJson<Moment[]>('moments', []);

export async function insertMoment(_appId: string, emoji: string, content: string, likes: number) {
  const list = await loadMoments(_appId);
  const id = list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const next: Moment = { id, emoji, content: content.slice(0, 80), likes, liked: 0, comments: [], created_at: new Date().toISOString() };
  await kv()?.set('moments', [next, ...list].slice(0, 20));
}

export async function updateMomentLiked(_appId: string, id: number, liked: number) {
  const list = await loadMoments(_appId);
  await kv()?.set('moments', list.map((m) => (m.id === id ? { ...m, liked } : m)));
}

export async function updateMomentComments(_appId: string, id: number, comments: CmtItem[]) {
  const list = await loadMoments(_appId);
  await kv()?.set('moments', list.map((m) => (m.id === id ? { ...m, comments } : m)));
}
