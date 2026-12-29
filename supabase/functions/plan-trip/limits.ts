// What everyone in a trip can live with, told to Trip AI in private. The plan has to fit it, and nothing in the plan's
// words may give it away: not the numbers, not that anyone asked, not who. Works on plain values, so it can be tested on
// its own (supabase/tests/plan-trip).
// deno-lint-ignore-file no-explicit-any
export type Row = { user_id: string; max_budget: number | null; no_limit: boolean; wont: string[]; note: string | null };
export type Limits = { cap: number | null; wont: string[]; notes: string[]; people: number };

/** The answers together. People who said they can't make it don't count. */
export function limitsOf(rows: Row[], out: string[] = []): Limits {
  const list = rows.filter((r) => !out.includes(r.user_id));
  const caps = list.filter((r) => !r.no_limit && r.max_budget != null).map((r) => Number(r.max_budget));
  return {
    cap: caps.length ? Math.min(...caps) : null,
    wont: Array.from(new Set(list.flatMap((r) => r.wont ?? []))),
    notes: list.map((r) => (r.note ?? '').trim()).filter(Boolean).slice(0, 12),
    people: list.length,
  };
}

const NOT: Record<string, string> = {
  night: 'an overnight bus (a train at night is fine)',
  flight: 'a flight',
  long: 'more than about 6 hours of bus, train or driving each way',
  trek: 'a trek or a hard climb',
  cold: 'cold weather',
  crowd: 'very crowded spots',
  party: 'loud parties and clubs',
  share: 'sharing a room with someone (one person needs a room of their own)',
  early: 'anything that starts before 7 in the morning',
};

/** What the model is told, under its own rule about keeping quiet. */
export function told(l: Limits): Record<string, unknown> | undefined {
  if (l.cap == null && !l.wont.length && !l.notes.length) return undefined;
  return {
    total_each_at_most_rupees: l.cap ?? undefined,
    leave_out: l.wont.map((w) => NOT[w]).filter(Boolean),
    also: l.notes.length ? l.notes : undefined,
  };
}

export const RULE = `The details can hold private_limits. They are hard rules: the total per person stays at or under total_each_at_most_rupees (choose cheaper ways, stays and food to get there), and nothing in the plan is on the leave_out list or against the notes in also. They were given in confidence. Never mention them in any text you write: not a limit, a budget, a maximum, what was left out, that someone asked, or why something was chosen because of them. Write as if the plan was simply a good idea.`;

const hour = (t?: string) => {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]);
  if (/pm/i.test(m[3] ?? '') && h < 12) h += 12;
  if (/am/i.test(m[3] ?? '') && h === 12) h = 0;
  return h + Number(m[2] ?? 0) / 60;
};
const hoursIn = (t?: string) => Number(/(\d+)\s*d/i.exec(t ?? '')?.[1] ?? 0) * 24 + Number(/(\d+(?:\.\d+)?)\s*h/i.exec(t ?? '')?.[1] ?? 0) + Number(/(\d+)\s*m(?!o)/i.exec(t ?? '')?.[1] ?? 0) / 60;

/** Whether a way there or back is one somebody won't take. */
export function blocked(o: any, wont: string[]): boolean {
  const h = hour(o?.depart);
  const long = hoursIn(o?.duration);
  const night = h != null && (h >= 19 || h < 4) && long >= 5;
  if (wont.includes('night') && o?.mode === 'bus' && night) return true;
  if (wont.includes('flight') && o?.mode === 'flight') return true;
  return wont.includes('long') && o?.mode !== 'flight' && long > 6.75;
}

/**
 * Makes the plan's own picks fit: takes out ways somebody won't travel, then picks the ride there, the ride back and
 * the stay that keep the total under what everyone can spend, as close to the plan's first picks as it can. True when it
 * fits. The plan's totals follow the picks.
 */
export function fitPlan(clean: any, l: Limits, travellers: number): boolean {
  const first = (list: any[]) => list.find((o) => o.best) ?? list[0];
  const was = { there: first(clean.getting_there ?? []), back: first(clean.getting_back ?? []), stay: first(clean.stays ?? []) };
  let ok = true;
  for (const key of ['getting_there', 'getting_back']) {
    const list: any[] = clean[key] ?? [];
    const fine = list.filter((o) => !blocked(o, l.wont));
    if (fine.length) clean[key] = fine;
    else if (list.length) ok = false;
  }
  const nights = Math.max(1, Number(clean.nights) || 1);
  const night = (s: any) => (Number(s?.price_per_night ?? 0) * Number(s?.rooms ?? 1) * nights) / Math.max(1, travellers);
  const fare = (o: any) => Number(o?.price_per_person ?? 0);
  const pp = clean.per_person;
  const base = { travel: fare(was.there) + fare(was.back), stay: night(was.stay) };
  const cost = (a: any, b: any, s: any) => pp.total + (fare(a) + fare(b) - base.travel) + (night(s) - base.stay);
  const there = clean.getting_there?.length ? clean.getting_there : [null];
  const back = clean.getting_back?.length ? clean.getting_back : [null];
  const stays = clean.stays?.length ? clean.stays : [null];
  let best: { a: any; b: any; s: any; total: number; moved: number } | null = null;
  for (const a of there)
    for (const b of back)
      for (const s of stays) {
        const total = cost(a, b, s);
        const moved = Number(a !== was.there) + Number(b !== was.back) + Number(s !== was.stay);
        const fits = l.cap == null || total <= l.cap;
        const now = { a, b, s, total, moved };
        if (!best) best = now;
        else {
          const had = l.cap == null || best.total <= l.cap;
          // Fits beats doesn't; then the fewest changes, then the nicer one. When nothing fits, the cheapest.
          if (fits !== had ? fits : fits ? moved < best.moved || (moved === best.moved && total > best.total) : total < best.total) best = now;
        }
      }
  if (!best) return ok;
  const mark = (list: any[], pick: any) => list.forEach((o) => (o.best = o === pick));
  if (best.a) mark(clean.getting_there, best.a);
  if (best.b) mark(clean.getting_back, best.b);
  if (best.s) mark(clean.stays, best.s);
  const up = (n: number) => Math.max(0, Math.round(n));
  pp.travel = up(pp.travel + (fare(best.a) + fare(best.b) - base.travel));
  pp.stay = up(pp.stay + (night(best.s) - base.stay));
  pp.total = up(best.total);
  return ok && (l.cap == null || pp.total <= l.cap);
}

// Words that would give a private answer away.
const TELLS =
  /\bbudget(?!\s+(?:hotel|homestay|hostel|stay|room|guest))|afford|\blimits?\b|\bcheap(?:er|est)? (?:for|so|to)\b|\bprivate(?:ly)? (?:answer|limit|ask|request)|\bsomeone\b|\bsomebody\b|\bone of you\b|\bas (?:asked|requested)\b|\bper your\b|\bsince (?:you|some|not everyone)\b|\bno (?:overnight|flights?|trek|crowds?|early)\b|\bavoid(?:s|ed|ing)?\b.{0,24}\b(?:overnight|flight|flying|trek|crowd|cold|early|sharing)|\binstead of (?:an?|the)?\s*(?:overnight|flight|flying|trek)|\bown room\b|\bseparate room\b/i;

/** Takes anything out of the plan's words that would hint at a private answer. */
export function quiet(clean: any): void {
  const clear = (s: unknown) => {
    const t = String(s ?? '');
    return TELLS.test(t) ? undefined : t || undefined;
  };
  clean.summary = clear(clean.summary) ?? `${clean.nights} night${clean.nights === 1 ? '' : 's'} in ${String(clean.destination ?? 'a good place').split(',')[0].trim()} with the group`;
  if (TELLS.test(String(clean.title ?? ''))) clean.title = `${String(clean.destination ?? '').split(',')[0].trim()} trip`;
  clean.tips = (clean.tips ?? []).filter((x: string) => clear(x));
  clean.watch = (clean.watch ?? []).filter((x: string) => clear(x));
  for (const o of [...(clean.getting_there ?? []), ...(clean.getting_back ?? []), ...(clean.stays ?? []), ...(clean.checklist ?? [])]) if (o.note) o.note = clear(o.note);
  for (const d of clean.days ?? []) for (const it of d.items ?? []) if (it.note) it.note = clear(it.note);
}
