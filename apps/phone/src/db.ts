// Phone — native WanDesk KV storage for last screen.
import type { Screen } from './lib/screen';

const kv = () => (window as any).wandesk?.kv;

export async function saveScreen(_appId: string, s: Screen) {
  await kv()?.set('lastScreen', { content: s.content, options: s.options || [] });
}

export async function loadLastScreen(_appId: string): Promise<Screen | null> {
  try {
    const raw = await kv()?.get('lastScreen');
    if (!raw) return null;
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!obj?.content) return null;
    return { content: String(obj.content), options: Array.isArray(obj.options) ? obj.options : [] };
  } catch {
    return null;
  }
}
