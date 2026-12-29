// What can be said about a group's private answers without saying whose they are. Everything here works on plain values,
// so it can be tested on its own (supabase/tests/fit).
import { type Reach, reachAll, type Wont } from './reach.ts';

export type Answer = {
  user_id: string;
  max_budget: number | null;
  no_limit: boolean;
  free: string[];
  dates_ok: boolean | null;
  dates_for: string | null;
  wont: string[];
  note: string | null;
};
export type Window = { start: string; end: string; label?: string };
type Ride = { mode?: string; title?: string; depart?: string; duration?: string; price_per_person?: number; best?: boolean };
type Stay = { name?: string; kind?: string; price_per_night?: number; rooms?: number; best?: boolean };
// deno-lint-ignore no-explicit-any
type Bk = { title: string; status: string; amount?: number | string | null; details?: Record<string, any> | null };
export type TripRow = {
  start_date: string | null;
  end_date: string | null;
  travellers: number;
  // deno-lint-ignore no-explicit-any
  plan: Record<string, any> | null;
};

export const keyOf = (w: Window) => `${w.start}/${w.end}`;
export const daysOf = (w: Window) => Math.round((Date.parse(`${w.end}T00:00:00Z`) - Date.parse(`${w.start}T00:00:00Z`)) / 86_400_000) + 1;

const inside = (w: Window, start: string, end: string) => w.start <= start && w.end >= end;
const rangeOf = (k: string): Window => ({ start: k.slice(0, 10), end: k.slice(11) });

/**
 * Whether the trip's dates work for someone: what they said about these very dates, or, when the trip got its dates from
 * the ones that were on offer, whether they ticked them. Null when they haven't said.
 */
export function datesOk(a: Answer, trip: TripRow, windows: Window[]): boolean | null {
  const [start, end] = [trip.start_date, trip.end_date];
  if (!start || !end) return null;
  if (a.dates_for === `${start}/${end}` && a.dates_ok != null) return a.dates_ok;
  if (a.free.some((k) => inside(rangeOf(k), start, end))) return true;
  return windows.some((w) => inside(w, start, end)) && (a.free.length > 0 || a.dates_ok === false) ? false : null;
}

/** Has this person answered what this trip needs: a budget, and dates (the ones on offer, or the trip's own)? */
export function answered(a: Answer | undefined, trip: TripRow, windows: Window[]): boolean {
  if (!a) return false;
  const budget = a.no_limit || a.max_budget != null;
  const dates = trip.start_date && trip.end_date ? datesOk(a, trip, windows) != null : !windows.length || a.free.length > 0 || a.dates_ok === false;
  return budget && dates;
}

/**
 * When something can be said at all: once three have answered. With fewer, "it doesn't fit" would point at someone. A trip
 * for two can't do without, so it needs both, and the app tells them that each can guess the other's answer.
 */
export const needed = (planned: number, members: number) => (Math.max(planned, members) <= 2 ? 2 : 3);
export const enough = (done: number, members: number, planned: number) => done >= needed(planned, members);

/** The most everyone can spend. Null when nobody has a limit. Never leaves the server. */
export function cap(answers: Answer[]): number | null {
  const all = answers.filter((a) => !a.no_limit && a.max_budget != null).map((a) => a.max_budget!);
  return all.length ? Math.min(...all) : null;
}

export const wontOf = (answers: Answer[]): Wont[] => Array.from(new Set(answers.flatMap((a) => a.wont))) as Wont[];

/** Each range on offer with how many can make it, best first: most people, then the one with fewer days off, then soonest. */
export function countWindows(windows: Window[], answers: Answer[]): (Window & { free: number })[] {
  return windows.map((w) => ({ ...w, free: answers.filter((a) => a.free.includes(keyOf(w))).length }));
}

// ---------- does a planned trip fit? ----------
const legOf = (bookings: Bk[], prefix: string) => bookings.find((b) => !b.details?.old && b.title.startsWith(`${prefix} ·`));
function pickOf<T extends Ride & Stay>(list: T[] | undefined, b?: Bk): T | undefined {
  const hand = b?.details?.option as T | undefined;
  const same = (o: T) => (o.name ?? o.title) === (hand!.name ?? hand!.title) && (o.depart ?? '') === (hand!.depart ?? '');
  return (hand && (list?.find(same) ?? hand)) || list?.find((o) => o.best) || list?.[0];
}

/** What the trip costs each right now, worked out the way the app shows it (src/lib/picks.ts): picks and payments count. */
export function costEach(trip: TripRow, bookings: Bk[]): number | null {
  const p = trip.plan;
  const pp = p?.per_person;
  if (!p || !pp) return null;
  const people = Math.max(1, trip.travellers);
  const own = <T extends Ride & Stay>(l?: T[]) => l?.find((o) => o.best) ?? l?.[0];
  const nights = trip.start_date && trip.end_date ? Math.max(1, daysOf({ start: trip.start_date, end: trip.end_date }) - 1) : 1;
  const night = (o?: Stay) => ((o?.price_per_night ?? 0) * (o?.rooms ?? 1) * nights) / people;
  const paid = (b?: Bk) => (b?.status === 'booked' && Number(b.amount) > 0 ? Number(b.amount) / people : null);
  const leg = (list: (Ride & Stay)[] | undefined, name: string) => {
    const b = legOf(bookings, name);
    return (paid(b) ?? pickOf(list, b)?.price_per_person ?? 0) - (own(list)?.price_per_person ?? 0);
  };
  const up = (n: number) => Math.max(0, Math.round(n));
  const [t, s] = [pp.travel ?? 0, pp.stay ?? 0];
  const travel = up(t + leg(p.getting_there, 'Getting there') + leg(p.getting_back, 'Getting back'));
  const bed = legOf(bookings, 'Stay');
  const pick = pickOf(p.stays as (Ride & Stay)[] | undefined, bed);
  const stay = up(paid(bed) ?? (pick && pick !== own(p.stays) ? night(pick) : s));
  return up((pp.total ?? 0) - t - s + travel + stay);
}

const hour = (t?: string) => {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]);
  if (/pm/i.test(m[3] ?? '') && h < 12) h += 12;
  if (/am/i.test(m[3] ?? '') && h === 12) h = 0;
  return h + Number(m[2] ?? 0) / 60;
};
const hoursIn = (t?: string) => Number(/(\d+)\s*d/i.exec(t ?? '')?.[1] ?? 0) * 24 + Number(/(\d+(?:\.\d+)?)\s*h/i.exec(t ?? '')?.[1] ?? 0) + Number(/(\d+)\s*m(?!o)/i.exec(t ?? '')?.[1] ?? 0) / 60;

/** What in the plan someone said they won't do, in a few words each. It says what, never who. */
export function clashes(trip: TripRow, bookings: Bk[], wont: Wont[]): string[] {
  const p = trip.plan;
  if (!p) return [];
  const out: string[] = [];
  const rides = [pickOf(p.getting_there, legOf(bookings, 'Getting there')), pickOf(p.getting_back, legOf(bookings, 'Getting back'))].filter(Boolean) as Ride[];
  const night = (r: Ride) => {
    const h = hour(r.depart);
    return h != null && (h >= 19 || h < 4) && hoursIn(r.duration) >= 5;
  };
  if (wont.includes('night') && rides.some((r) => r.mode === 'bus' && night(r))) out.push('the overnight bus');
  if (wont.includes('flight') && rides.some((r) => r.mode === 'flight')) out.push('the flight');
  if (wont.includes('long') && rides.some((r) => r.mode !== 'flight' && hoursIn(r.duration) > 6.5)) out.push('the long journey');
  // deno-lint-ignore no-explicit-any
  const items = ((p.days ?? []) as any[]).flatMap((d) => (d.items ?? []) as { title?: string; note?: string; time?: string; kind?: string }[]);
  if (wont.includes('trek') && items.some((i) => /\b(trek|hike|hiking|climb)\b/i.test(`${i.title}`))) out.push('the trek');
  if (wont.includes('party') && items.some((i) => /\b(nightclub|club night|pub crawl|party)\b/i.test(`${i.title}`))) out.push('the party night');
  if (wont.includes('early') && items.some((i) => i.kind !== 'travel' && (hour(i.time) ?? 12) >= 3 && (hour(i.time) ?? 12) < 7)) out.push('an early morning');
  return out;
}

export type Status = {
  people: number;
  answered: number;
  /** Who hasn't answered yet, so the group can remind them. */
  waiting: string[];
  /** How many have to answer before anything is said. */
  need: number;
  ready: boolean;
  budget: 'fits' | 'over' | 'open' | null;
  dates: 'all' | 'some' | null;
  windows: { key: string; free: number }[] | null;
  clash: string[];
};

export function statusOf(o: { trip: TripRow; members: string[]; out: string[]; answers: Answer[]; windows: Window[]; bookings: Bk[] }): Status {
  // Someone who said they can't make it doesn't count: their answers don't hold the others back.
  const going = o.members.filter((m) => !o.out.includes(m));
  const mine = new Map(o.answers.map((a) => [a.user_id, a]));
  const done = going.filter((m) => answered(mine.get(m), o.trip, o.windows));
  const list = done.map((m) => mine.get(m)!);
  const need = needed(o.trip.travellers, going.length);
  const ready = done.length >= need;
  const none: Status = { people: going.length, answered: done.length, waiting: going.filter((m) => !done.includes(m)), need, ready, budget: null, dates: null, windows: null, clash: [] };
  if (!ready) return none;
  const limit = cap(list);
  const cost = costEach(o.trip, o.bookings);
  const fixed = !!(o.trip.start_date && o.trip.end_date);
  return {
    ...none,
    // A little over an estimate isn't over: prices move more than that.
    budget: cost == null ? null : limit == null ? 'open' : cost <= limit * 1.03 ? 'fits' : 'over',
    dates: fixed ? (list.every((a) => datesOk(a, o.trip, o.windows)) ? 'all' : 'some') : null,
    windows: fixed ? null : countWindows(o.windows, list).map((w) => ({ key: keyOf(w), free: w.free })),
    clash: clashes(o.trip, o.bookings, wontOf(list)),
  };
}

// ---------- finding a trip that fits everyone ----------
const KNOWN = new Set('Coorg Ooty Munnar Gokarna Pondicherry Goa Andaman Alleppey Hampi Udaipur Jaipur Agra Varanasi Jaisalmer Lonavala Mahabaleshwar Rishikesh Manali Ladakh Darjeeling Shillong Kashmir Bali Phuket Bangkok Vietnam'.split(' '));
export type Candidate = { r: Reach; w: Window & { free: number }; score: number };

/** Trips the whole group can make and afford, best first. */
export function candidates(o: { from: [number, number]; windows: (Window & { free: number })[]; answers: Answer[]; people: number; wish?: string | null }): Candidate[] {
  const limit = cap(o.answers);
  const wont = wontOf(o.answers);
  const most = Math.max(0, ...o.windows.map((w) => w.free));
  // Only the ranges the most people can make; three at most, or every place shows up once for each weekend.
  const open = o.windows.filter((w) => w.free === most && most > 0).slice(0, 3);
  const wish = (o.wish ?? '').toLowerCase();
  const out: Candidate[] = [];
  const back = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  // When a long weekend costs more than everyone can spend, a day less often does it.
  for (let less = 0; less <= 2 && new Set(out.map((x) => x.r.place.place)).size < 3; less++)
    for (const full of open) {
      const days = daysOf(full) - less;
      if (days < 2) continue;
      const w = less ? { ...full, end: back(full.end, less) } : full;
      for (const r of reachAll({ from: o.from, days, month: Number(w.start.slice(5, 7)), people: o.people, wont })) {
        if (limit != null && r.cost > limit) continue;
        const p = r.place;
        let score = r.season * 2 + (KNOWN.has(p.place) ? 1.2 : 0) - (r.ride.hours > 9 ? 0.6 : 0) - (p.abroad ? 0.5 : 0) - less;
        // The best trip people can afford beats the cheapest one, up to about four fifths of what they can spend.
        if (limit != null) score += Math.min(1, r.cost / (limit * 0.8)) * 1.6;
        if (wish && [p.theme, ...p.tags, p.place.toLowerCase()].some((t) => wish.includes(t))) score += 2.5;
        out.push({ r, w, score });
      }
    }
  const best = new Map<string, Candidate>();
  for (const x of out.sort((a, b) => b.score - a.score || a.r.cost - b.r.cost)) if (!best.has(x.r.place.place)) best.set(x.r.place.place, x);
  return [...best.values()];
}

/** Three that differ: the best one, then others of another kind. */
export function three(list: Candidate[]): Candidate[] {
  const out: Candidate[] = [];
  for (const x of list) if (out.length < 3 && !out.some((y) => y.r.place.theme === x.r.place.theme)) out.push(x);
  for (const x of list) if (out.length < 3 && !out.includes(x)) out.push(x);
  return out;
}

/** Drops a line that talks about money limits or about someone: those stay private whatever the model writes. */
export function safeWhy(s: unknown, fallback: string): string {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if (t.length < 12 || t.length > 170) return fallback;
  if (/budget|afford|cheap|limit|₹|rupee|\brs\b|someone|somebody|one of you|anyone who|doesn'?t want|won'?t|avoid|no overnight|without (the|an) overnight|private/i.test(t)) return fallback;
  return t;
}

const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "23–26 Jan", "30 Jan – 1 Feb". */
export function rangeText(start: string, end: string): string {
  const [a, b] = [start, end].map((d) => ({ d: Number(d.slice(8, 10)), m: M[Number(d.slice(5, 7)) - 1] }));
  return a.m === b.m ? `${a.d}–${b.d} ${b.m}` : `${a.d} ${a.m} – ${b.d} ${b.m}`;
}
