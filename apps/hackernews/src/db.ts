// Hacker News — native WanDesk KV storage for AI analyses & favorites.
const kv = () => (window as any).wandesk?.kv;

export type Hit = {
  objectID: string; title: string; url: string | null; points: number;
  author: string; num_comments: number; created_at: string;
};
export type HistoryRow = { story_id: string; title: string; analysis: string; created_at: string };

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await kv()?.get(key);
    if (raw == null) return fallback;
    return (typeof raw === 'string' ? JSON.parse(raw) : raw) as T;
  } catch {
    return fallback;
  }
}

export async function cachedAnalyses(ids: string[]): Promise<Record<string, string>> {
  if (!ids.length) return {};
  const list = await readJson<HistoryRow[]>('analyses', []);
  const set = new Set(ids);
  const out: Record<string, string> = {};
  for (const row of list) if (set.has(row.story_id)) out[row.story_id] = row.analysis;
  return out;
}

export async function saveAnalysis(id: string, title: string, analysis: string) {
  const list = await readJson<HistoryRow[]>('analyses', []);
  const next: HistoryRow[] = [
    { story_id: id, title, analysis, created_at: new Date().toISOString() },
    ...list.filter((r) => r.story_id !== id),
  ].slice(0, 100);
  await kv()?.set('analyses', next);
}

export const listHistory = () => readJson<HistoryRow[]>('analyses', []);

export async function favSet(): Promise<Set<string>> {
  const list = await readJson<Hit[]>('favorites', []);
  return new Set(list.map((h) => h.objectID));
}

export const listFavs = () => readJson<Hit[]>('favorites', []);

export async function addFav(h: Hit) {
  const list = await readJson<Hit[]>('favorites', []);
  const next = [h, ...list.filter((x) => x.objectID !== h.objectID)].slice(0, 200);
  await kv()?.set('favorites', next);
}

export async function removeFav(id: string) {
  const list = await readJson<Hit[]>('favorites', []);
  await kv()?.set('favorites', list.filter((x) => x.objectID !== id));
}
