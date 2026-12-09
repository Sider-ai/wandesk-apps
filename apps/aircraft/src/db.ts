// Aircraft — native WanDesk KV storage for high score.
const kv = () => (window as any).wandesk?.kv;

export async function loadHiScore(_appId: string): Promise<number> {
  try {
    const v = await kv()?.get('hiScore');
    return Number(v) || 0;
  } catch {
    return 0;
  }
}

export async function saveScore(_appId: string, score: number, _wave: number) {
  if (score <= 0) return;
  try {
    const prev = await loadHiScore(_appId);
    if (score > prev) await kv()?.set('hiScore', score);
  } catch { /* ignore */ }
}
