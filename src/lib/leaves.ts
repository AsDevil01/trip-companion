// Which days off go furthest. Holidays with the weekend around them, and the working days between them you'd take off:
// 15 to 19 April 2027 is five days for one leave.
import { rangeLabel } from './dates';
import { addDays, isoDay, parseDay } from './format';
import { type Ask, type Place, PLACES, reach, type Reach } from './reach';

export type Break = {
  start: string;
  end: string;
  days: number;
  leaves: number;
  /** The holidays in it, soonest first. Empty for a plain weekend. */
  holidays: string[];
  /** One of the holidays goes by the moon, so its date can move by a day. */
  moon: boolean;
};

type Holiday = { name: string; moon?: boolean };

// The same date every year.
const FIXED: Record<string, string> = { '01-01': 'New Year', '01-26': 'Republic Day', '08-15': 'Independence Day', '10-02': 'Gandhi Jayanti', '12-25': 'Christmas' };
// The rest, from the central government's list for 2027 (DoPT, 16 July 2026).
const LISTED: Record<string, Holiday> = {
  '2027-03-10': { name: 'Eid', moon: true },
  '2027-03-23': { name: 'Holi' },
  '2027-03-26': { name: 'Good Friday' },
  '2027-04-15': { name: 'Ram Navami' },
  '2027-04-19': { name: 'Mahavir Jayanti' },
  '2027-05-17': { name: 'Bakrid', moon: true },
  '2027-05-20': { name: 'Buddha Purnima' },
  '2027-06-16': { name: 'Muharram', moon: true },
  '2027-08-25': { name: 'Janmashtami' },
  '2027-10-09': { name: 'Dussehra' },
  '2027-10-29': { name: 'Diwali' },
  '2027-11-14': { name: 'Guru Nanak Jayanti' },
};

const weekday = (d: string) => (parseDay(d) ?? new Date()).getDay();
const isWeekend = (d: string) => weekday(d) === 0 || weekday(d) === 6;
export const holidayOn = (d: string): Holiday | null => LISTED[d] ?? (FIXED[d.slice(5)] ? { name: FIXED[d.slice(5)] } : null);
const free = (d: string) => isWeekend(d) || !!holidayOn(d);

export type DayKind = 'holiday' | 'weekend' | 'leave';
/** Each day of a break, for a calendar. */
export function breakDays(b: { start: string; end: string }): { date: string; kind: DayKind; name?: string }[] {
  const out: { date: string; kind: DayKind; name?: string }[] = [];
  for (let d = b.start; d <= b.end; d = addDays(d, 1)) {
    const h = holidayOn(d);
    out.push(h && !isWeekend(d) ? { date: d, kind: 'holiday', name: h.name } : { date: d, kind: isWeekend(d) ? 'weekend' : 'leave' });
  }
  return out;
}

/** What a stretch of days costs in leaves, and the holidays in it. */
export function measure(start: string, end: string): Break {
  const days = breakDays({ start, end });
  // A holiday that falls on the weekend gives nobody a day off, so it doesn't count.
  const hol = days.filter((d) => d.kind === 'holiday');
  return { start, end, days: days.length, leaves: days.filter((d) => d.kind === 'leave').length, holidays: hol.map((d) => d.name!), moon: hol.some((d) => holidayOn(d.date)?.moon) };
}

/** What a break is called: "Holi and Good Friday", or nothing for a plain weekend. */
export const breakName = (b: Break) => b.holidays.join(' and ');
export const breakLabel = (b: Break) => rangeLabel(b.start, b.end);

/**
 * The breaks this many leaves can buy in the coming months, soonest first: the ones a holiday makes longer, and the next
 * two plain weekends. A break never stops short of a free day next to it.
 */
export function breaksFor(leaves: number, today = isoDay(new Date()), ahead = 300): Break[] {
  const last = addDays(today, ahead);
  const plain = leaves + 2;
  const all: Break[] = [];
  for (let s = addDays(today, 1); s <= last; s = addDays(s, 1)) {
    if (free(addDays(s, -1)) && addDays(s, -1) > today) continue;
    let left = leaves;
    let e = addDays(s, -1);
    for (;;) {
      const next = addDays(e, 1);
      if (free(next)) e = next;
      else if (left > 0) {
        left--;
        e = next;
      } else break;
    }
    // Leave taken at the end, before nothing: the days are better used elsewhere.
    if (e >= s && left === 0) all.push(measure(s, e));
  }
  const better = all.filter((b) => b.days > plain && b.holidays.length);
  // Several ways to take the same holiday: the longest, and of equals the one that starts first.
  const kept: Break[] = [];
  for (const b of [...better].sort((x, y) => y.days - x.days || x.start.localeCompare(y.start))) if (!kept.some((k) => b.start <= k.end && b.end >= k.start)) kept.push(b);
  // Plain ones start on the leave and end on Sunday: Friday to Sunday for one.
  const usual: Break[] = [];
  for (let sat = addDays(today, 1); usual.length < 2 && sat <= last; sat = addDays(sat, 1)) {
    if (weekday(sat) !== 6) continue;
    const early = Math.min(leaves, 4);
    // More than a working week: the weekend before counts as well.
    const start = leaves >= 5 ? addDays(sat, -7) : addDays(sat, -early);
    const b = measure(start, leaves >= 5 ? addDays(sat, 1 + (leaves - 5)) : addDays(sat, 1));
    if (b.start <= addDays(today, 1) || kept.some((k) => b.start <= k.end && b.end >= k.start) || b.holidays.length) continue;
    usual.push(b);
  }
  return [...kept, ...usual].sort((a, b) => a.start.localeCompare(b.start));
}

/** Holiday breaks worth showing by themselves: three days or more, each with the fewest leaves that make it long. */
export function holidayBreaks(today = isoDay(new Date()), max = 6): Break[] {
  const out: Break[] = [];
  for (const n of [0, 1, 2, 3])
    for (const b of breaksFor(n, today, 200)) {
      if (!b.holidays.length || b.days < 3) continue;
      const at = out.findIndex((x) => b.start <= x.end && b.end >= x.start);
      if (at < 0) out.push(b);
      // One more leave is worth it when it brings at least two more days than it costs.
      else if (b.days - out[at].days >= (b.leaves - out[at].leaves) * 2 && b.leaves <= 1) out[at] = b;
    }
  return out.sort((a, b) => a.start.localeCompare(b.start)).slice(0, max);
}

/** What a place takes out of a break: how many of its days, and whether that is within the budget. */
export type Trip = Reach & { place: Place; uses: number; fits: boolean };

/**
 * The longest trip to each place that fits both the days and the money. Six days off still allow a long weekend, so more
 * leave or more money never takes a place away. Where nothing fits the money, the cheapest way to do it.
 */
export function tripsFor(ask: Ask, budget: number, places: Place[] = PLACES): Trip[] {
  const out: Trip[] = [];
  for (const p of places) {
    let cheapest: Trip | null = null;
    let fit: Trip | null = null;
    for (let days = ask.days; days >= 1 && !fit; days--) {
      const r = reach(p, { ...ask, days });
      if (!r || !r.season) continue;
      const t: Trip = { ...r, uses: days, fits: r.cost <= budget };
      if (t.fits) fit = t;
      else if (!cheapest || t.cost < cheapest.cost) cheapest = t;
    }
    const t = fit ?? cheapest;
    if (t) out.push(t);
  }
  return out;
}

/** The break to show first: long for the leave it takes, and not too far off. */
export function bestBreak(list: Break[], today = isoDay(new Date())): Break | null {
  const off = (b: Break) => ((parseDay(b.start)?.getTime() ?? 0) - (parseDay(today)?.getTime() ?? 0)) / 86_400_000;
  const score = (b: Break) => b.days - off(b) / 45;
  const good = list.filter((b) => b.holidays.length && off(b) >= 7 && off(b) <= 140).sort((x, y) => score(y) - score(x));
  return good[0] ?? list.find((b) => off(b) >= 5) ?? list[0] ?? null;
}
