import type { Expense, Settlement } from './types';

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Splits an amount equally in paise; the payer (if included) absorbs the leftover paise. */
export function equalSplit(amount: number, people: string[], payer?: string): { user_id: string; share: number }[] {
  if (!people.length) return [];
  const paise = Math.round(amount * 100);
  const base = Math.floor(paise / people.length);
  let left = paise - base * people.length;
  const order = payer && people.includes(payer) ? [payer, ...people.filter((p) => p !== payer)] : people;
  const extra = new Map<string, number>();
  for (const p of order) {
    if (left <= 0) break;
    extra.set(p, 1);
    left -= 1;
  }
  return people.map((p) => ({ user_id: p, share: (base + (extra.get(p) ?? 0)) / 100 }));
}

/** Net balance per person: positive = gets money back, negative = owes. */
export function balances(expenses: Expense[], settlements: Settlement[]): Map<string, number> {
  const bal = new Map<string, number>();
  const add = (u: string, v: number) => bal.set(u, r2((bal.get(u) ?? 0) + v));
  for (const e of expenses) {
    add(e.paid_by, Number(e.amount));
    for (const s of e.split ?? []) add(s.user_id, -Number(s.share));
  }
  for (const s of settlements) {
    add(s.from_user, Number(s.amount));
    add(s.to_user, -Number(s.amount));
  }
  return bal;
}

/** Fewest payments that clear everyone's balance. */
export function transfers(bal: Map<string, number>): { from: string; to: string; amount: number }[] {
  const debt = [...bal].filter(([, v]) => v < -0.004).map(([u, v]) => ({ u, v: -v })).sort((a, b) => b.v - a.v);
  const cred = [...bal].filter(([, v]) => v > 0.004).map(([u, v]) => ({ u, v })).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debt.length && j < cred.length) {
    const amt = r2(Math.min(debt[i].v, cred[j].v));
    if (amt > 0) out.push({ from: debt[i].u, to: cred[j].u, amount: amt });
    debt[i].v = r2(debt[i].v - amt);
    cred[j].v = r2(cred[j].v - amt);
    if (debt[i].v <= 0.004) i++;
    if (cred[j].v <= 0.004) j++;
  }
  return out;
}

export function myShare(expenses: Expense[], me: string): number {
  return r2(expenses.reduce((sum, e) => sum + Number((e.split ?? []).find((s) => s.user_id === me)?.share ?? 0), 0));
}

/** Splits by shares (2 for a couple, 1 each otherwise), in paise; the payer, then the biggest share, absorbs leftover paise. */
export function sharesSplit(amount: number, weights: { user_id: string; n: number }[], payer?: string): { user_id: string; share: number }[] {
  const on = weights.filter((w) => w.n > 0);
  const total = on.reduce((s, w) => s + w.n, 0);
  if (!total) return [];
  const paise = Math.round(amount * 100);
  const out = on.map((w) => ({ user_id: w.user_id, p: Math.floor((paise * w.n) / total) }));
  let left = paise - out.reduce((s, o) => s + o.p, 0);
  const order = [...out].sort((a, b) => (a.user_id === payer ? -1 : b.user_id === payer ? 1 : 0));
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) order[i].p += 1;
  return out.map((o) => ({ user_id: o.user_id, share: o.p / 100 }));
}

/** What the people who owe me, or whom I owe, come to: for the Money card's one line. */
export function myTransfers(bal: Map<string, number>, me: string) {
  const all = transfers(bal);
  return { owedToMe: all.filter((t) => t.to === me), iOwe: all.filter((t) => t.from === me) };
}
