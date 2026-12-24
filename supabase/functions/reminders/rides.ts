// When the group's ride leaves, worked out the way the app does it (src/lib/journey.ts): the ticket's time if someone
// added one, then the option the group chose, then the plan's own pick. And which nudges are due before it goes.
export type Item = { time?: string; title: string; kind: string };
export type Opt = { title: string; mode?: string; depart?: string; arrive?: string; depart_date?: string; best?: boolean };
export type Plan = { days?: { date: string; items: Item[] }[]; getting_there?: Opt[]; getting_back?: Opt[] };
export type Bk = { kind: string; title: string; status: string; details: { option?: Opt; ticket?: { operator?: string; date?: string; depart?: string } } | null };
export type TripDates = { start_date: string | null; end_date: string | null; plan: Plan | null };
export type Ride = { title: string; mode: string; date: string; at: number; booked: boolean };
export type Now = { date: string; mins: number };

export function addDays(d: string, n: number): string {
  const t = new Date(d + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}
export const dayGap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
export function minutes(t?: string | null): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}
export function clock(mins: number): string {
  const h = Math.floor(mins / 60);
  return `${h % 12 || 12}:${String(mins % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "Fri, 11 Dec 2026" on a ticket, when it falls within a few days of `near`; a misread date is ignored. */
export function ticketDay(text: string | undefined, near: string): string | null {
  const s = (text ?? '').toLowerCase();
  let d = 0;
  let m = 0;
  const words = /(\d{1,2})(?:st|nd|rd|th)?[\s,\-/]*([a-z]{3})[a-z]*/.exec(s);
  const flipped = /([a-z]{3})[a-z]*[\s,\-/]+(\d{1,2})(?!\d)/.exec(s);
  const digits = /\b(\d{1,2})[/\-.](\d{1,2})[/\-.]\d{2,4}\b/.exec(s);
  const iso = /\b\d{4}-(\d{2})-(\d{2})\b/.exec(s);
  if (iso) [m, d] = [Number(iso[1]), Number(iso[2])];
  else if (words && MONTHS.includes(words[2])) [d, m] = [Number(words[1]), MONTHS.indexOf(words[2]) + 1];
  else if (flipped && MONTHS.includes(flipped[1])) [d, m] = [Number(flipped[2]), MONTHS.indexOf(flipped[1]) + 1];
  else if (digits) [d, m] = [Number(digits[1]), Number(digits[2])];
  if (!d || !m || d > 31 || m > 12) return null;
  const y = Number(near.slice(0, 4));
  for (const year of [y, y + 1, y - 1]) {
    const day = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (Math.abs(dayGap(near, day)) <= 3) return day;
  }
  return null;
}

const moves = (i: Item) => i.kind === 'travel' || /arriv|reach|land|depart|leave|board/i.test(i.title);
/** An overnight bus that arrives on the first morning leaves the evening before. */
function departDay(trip: TripDates, back: boolean, o?: Opt): string | null {
  const base = back ? trip.end_date : trip.start_date;
  if (!base || !o) return base;
  if (o.depart_date && /^\d{4}-\d{2}-\d{2}$/.test(o.depart_date)) return o.depart_date;
  const dep = minutes(o.depart);
  const arr = minutes(o.arrive);
  if (dep == null || arr == null || arr >= dep) return base;
  const days = trip.plan?.days ?? [];
  const items = (days.find((x) => x.date === base) ?? (back ? days[days.length - 1] : days[0]))?.items ?? [];
  const near = (t: number, within: number, morning: boolean) =>
    items.some((i) => {
      const x = minutes(i.time);
      return x != null && moves(i) && Math.abs(x - t) <= within && (!morning || x < 720);
    });
  if (near(dep, 60, false)) return base;
  return near(arr, 90, true) ? addDays(base, -1) : base;
}

const RIDES = ['bus', 'train', 'flight', 'cab', 'drive'];
const BACK = /\b(back|return|home)\b/i;

/** The main journey one way, or null when there's no time to go by. */
export function rideOf(trip: TripDates, bookings: Bk[], back: boolean): Ride | null {
  const list = bookings.filter((b) => RIDES.includes(b.kind) && b.status !== 'not_needed');
  const b = back
    ? (list.find((x) => /^getting back\b/i.test(x.title)) ?? list.find((x) => BACK.test(x.title)))
    : (list.find((x) => /^getting there\b/i.test(x.title)) ?? list.find((x) => !BACK.test(x.title) && ['bus', 'train', 'flight'].includes(x.kind)));
  const legs = (back ? trip.plan?.getting_back : trip.plan?.getting_there) ?? [];
  // One picked by hand wins, read from the plan's list so its day is right after the trip's dates move.
  const hand = b?.details?.option?.depart ? b.details.option : null;
  const o = (hand && (legs.find((l) => l.title === hand.title && l.depart === hand.depart) ?? hand)) || (legs.find((l) => l.best) ?? legs[0]);
  const ticket = b?.status === 'booked' ? b.details?.ticket : undefined;
  const at = minutes(ticket?.depart) ?? minutes(o?.depart);
  const planned = departDay(trip, back, o);
  if (at == null || !planned) return null;
  const same = !ticket?.operator || !o?.title || o.title.toLowerCase().includes(ticket.operator.toLowerCase().split(/\s+/)[0]);
  return { title: same ? (o?.title ?? b!.title) : ticket!.operator!, mode: o?.mode ?? b?.kind ?? 'bus', date: ticketDay(ticket?.date, planned) ?? planned, at, booked: b?.status === 'booked' };
}

export type Nudge = { slot: 'eve' | 'early' | 'last'; title: string; body: string };

/**
 * What to say now about a ride: with time to get to the stop (three hours for a flight, two for a bus or train), and
 * again in the last 45 minutes, which is the only one for a car. For a ride so early that the first nudge would wake
 * people up, it comes at eight the evening before instead.
 */
export function nudge(r: Ride, now: Now): Nudge | null {
  const until = dayGap(now.date, r.date) * 1440 + r.at - now.mins;
  const lead = r.mode === 'flight' ? 180 : r.mode === 'bus' || r.mode === 'train' ? 120 : 0;
  const name = ({ bus: 'Bus', train: 'Train', flight: 'Flight' } as Record<string, string>)[r.mode] ?? 'You leave';
  const more = r.booked ? 'Your ticket is on the trip.' : 'Times and directions are on the trip.';
  if (until > 5 && until <= 45) return { slot: 'last', title: `${name} at ${clock(r.at)}`, body: `${r.title}, in about ${Math.max(5, Math.round(until / 5) * 5)} min. ${more}` };
  if (r.at - (lead || 60) < 390) {
    if (dayGap(now.date, r.date) === 1 && now.mins >= 1200 && now.mins < 1260) return { slot: 'eve', title: `${name} at ${clock(r.at)} tomorrow`, body: `${r.title}. ${more}` };
    return null;
  }
  if (lead && until <= lead && until > lead - 30) return { slot: 'early', title: `${name} at ${clock(r.at)}`, body: `${r.title}, in about ${lead / 60} hours. ${more}` };
  return null;
}
