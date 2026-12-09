// Poker — native WanDesk KV storage for chips & stats.
const kv = () => (window as any).wandesk?.kv;

type Bank = { chips: number; win: number; lose: number };

async function readBank(): Promise<Bank> {
  try {
    const raw = await kv()?.get('bank');
    if (!raw) return { chips: 1000, win: 0, lose: 0 };
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return { chips: Number(obj.chips) || 0, win: Number(obj.win) || 0, lose: Number(obj.lose) || 0 };
  } catch {
    return { chips: 1000, win: 0, lose: 0 };
  }
}

export const loadBank = (_appId: string) => readBank();

export async function saveChips(_appId: string, next: number) {
  const b = await readBank();
  await kv()?.set('bank', { ...b, chips: next });
}

export async function insertStat(_appId: string, result: 'win' | 'lose', _delta: number) {
  const b = await readBank();
  await kv()?.set('bank', {
    ...b,
    win: b.win + (result === 'win' ? 1 : 0),
    lose: b.lose + (result === 'lose' ? 1 : 0),
  });
}

export async function resetBank(_appId: string) {
  await kv()?.set('bank', { chips: 1000, win: 0, lose: 0 });
}
