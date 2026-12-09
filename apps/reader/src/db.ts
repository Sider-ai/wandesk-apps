// Reader — native WanDesk KV storage for interactive books & pages.
import type { BookRow, Page } from './lib/types';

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

export async function loadBooks(_appId: string): Promise<BookRow[]> {
  const list = await readJson<BookRow[]>('books', []);
  return list.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) || b.id - a.id);
}

export async function loadCounts(_appId: string): Promise<Record<number, number>> {
  const books = await loadBooks(_appId);
  const map: Record<number, number> = {};
  for (const b of books) {
    const pages = await readJson<Page[]>(`pages:${b.id}`, []);
    map[b.id] = pages.length;
  }
  return map;
}

export async function insertBook(_appId: string, title: string, premise: string, status: string): Promise<number> {
  const list = await readJson<BookRow[]>('books', []);
  const id = list.reduce((m, b) => Math.max(m, b.id), 0) + 1;
  list.unshift({ id, title, premise, status, updated_at: new Date().toISOString() });
  await kv()?.set('books', list);
  return id;
}

export async function insertPage(_appId: string, bookId: number, idx: number, narrative: string, chosen: string, choices: string[]) {
  const pages = await readJson<Page[]>(`pages:${bookId}`, []);
  pages.push({ idx, narrative, chosen, choices });
  await kv()?.set(`pages:${bookId}`, pages);
}

export async function setPageChoice(_appId: string, bookId: number, idx: number, chosen: string, choices: string[]) {
  const pages = await readJson<Page[]>(`pages:${bookId}`, []);
  await kv()?.set(`pages:${bookId}`, pages.map((p) => (p.idx === idx ? { ...p, chosen, choices } : p)));
}

export async function setPageChoices(_appId: string, bookId: number, idx: number, choices: string[]) {
  const pages = await readJson<Page[]>(`pages:${bookId}`, []);
  await kv()?.set(`pages:${bookId}`, pages.map((p) => (p.idx === idx ? { ...p, choices } : p)));
}

export async function setBookState(_appId: string, bookId: number, status: string) {
  const list = await readJson<BookRow[]>('books', []);
  const now = new Date().toISOString();
  await kv()?.set('books', list.map((b) => (b.id === bookId ? { ...b, status, updated_at: now } : b)));
}

export async function loadPages(_appId: string, bookId: number): Promise<Page[]> {
  const pages = await readJson<Page[]>(`pages:${bookId}`, []);
  return pages.sort((a, b) => a.idx - b.idx);
}

export async function deleteBook(_appId: string, id: number) {
  const list = await readJson<BookRow[]>('books', []);
  await kv()?.set('books', list.filter((b) => b.id !== id));
  await kv()?.del(`pages:${id}`);
}
