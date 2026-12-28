import { addDays, isoDay, parseDay } from './format';

export type LongWeekend = {
  label: string;
  start: string;
  end: string;
  /** The holiday itself. */
  day: string;
};

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

const weekday = (s: string) => (parseDay(s) ?? new Date()).getDay();

/** Long weekends around national holidays with fixed dates (and Good Friday), soonest first. Same rules as the server. */
export function longWeekends(today = isoDay(new Date()), max = 6): LongWeekend[] {
  const y = Number(today.slice(0, 4));
  const out: LongWeekend[] = [];
  for (const yr of [y, y + 1]) {
    const hols: [string, string][] = [
      [`${yr}-01-01`, 'New Year'],
      [`${yr}-01-26`, 'Republic Day'],
      [addDays(easter(yr), -2), 'Good Friday'],
      [`${yr}-05-01`, 'May Day'],
      [`${yr}-08-15`, 'Independence Day'],
      [`${yr}-10-02`, 'Gandhi Jayanti'],
      [`${yr}-12-25`, 'Christmas'],
    ];
    for (const [d, label] of hols) {
      const wd = weekday(d);
      let start = '';
      let end = '';
      if (wd === 5) [start, end] = [d, addDays(d, 2)];
      else if (wd === 1) [start, end] = [addDays(d, -2), d];
      else if (wd === 4) [start, end] = [d, addDays(d, 3)];
      else if (wd === 2) [start, end] = [addDays(d, -3), d];
      else if (wd === 6) [start, end] = [addDays(d, -1), addDays(d, 1)];
      else if (wd === 0) [start, end] = [addDays(d, -2), d];
      else continue;
      // New Year is celebrated on the night of 31 December, so its trip starts there by the 31st.
      if (label === 'New Year' && start > `${yr - 1}-12-31`) start = `${yr - 1}-12-31`;
      if (start > today) out.push({ label, start, end, day: d });
    }
  }
  return out
    .sort((a, b) => a.start.localeCompare(b.start))
    .filter((w) => w.start <= addDays(today, 200))
    .slice(0, max);
}

/** What the example trips say: the next holiday weekend that still leaves time to plan, the one after it, and next month. */
export function exampleDates(today = isoDay(new Date())) {
  const all = longWeekends(today, 8);
  const ahead = all.filter((w) => w.start >= addDays(today, 10));
  const [a, b] = ahead.length ? ahead : all;
  const now = parseDay(today) ?? new Date();
  return {
    next: a?.label ?? 'New Year',
    later: (b ?? a)?.label ?? 'New Year',
    month: new Date(now.getFullYear(), now.getMonth() + 1, 1).toLocaleString('en-IN', { month: 'long' }),
  };
}

/** Each day of a long weekend, for a calendar: the holiday, days you'd need to take off, and the weekend. */
export function weekendDays(w: LongWeekend): { date: string; kind: 'holiday' | 'weekend' | 'leave' }[] {
  const out: { date: string; kind: 'holiday' | 'weekend' | 'leave' }[] = [];
  for (let d = w.start; d <= w.end; d = addDays(d, 1)) {
    const wd = weekday(d);
    out.push({ date: d, kind: d === w.day ? 'holiday' : wd === 0 || wd === 6 ? 'weekend' : 'leave' });
  }
  return out;
}

/** Days in a trip, counting both ends ("3 days"). */
export function daysIn(start: string, end: string) {
  const a = parseDay(start);
  const b = parseDay(end);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

export type DateChoice = { start: string; end: string; label: string; note?: string };

/**
 * Date ranges to offer in a date poll: the trip's own dates, the same days of the week for the next weeks,
 * and long weekends coming up. Soonest first, no repeats.
 */
export function dateChoices(start: string | null, end: string | null, today = isoDay(new Date()), weeks = 8): DateChoice[] {
  const len = start && end ? Math.max(1, daysIn(start, end)) : 3;
  // Keep the trip's start day of the week (a Fri–Sun trip gets Fri–Sun options); no dates yet means weekends.
  const startDay = start ? weekday(start) : 5;
  let first = addDays(today, 1);
  while (weekday(first) !== startDay) first = addDays(first, 1);
  const out: DateChoice[] = [];
  const add = (s: string, e: string, note?: string) => {
    if (s <= today && s !== start) return;
    if (out.some((x) => x.start === s && x.end === e)) return;
    out.push({ start: s, end: e, label: rangeLabel(s, e), note });
  };
  if (start && end) add(start, end, 'Current dates');
  for (const w of longWeekends(today, 6)) add(w.start, w.end, `${w.label} long weekend`);
  for (let i = 0; i < weeks; i++) add(addDays(first, i * 7), addDays(first, i * 7 + len - 1));
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Fri 18 – Sun 20 Dec", or "Wed 30 Dec – Fri 1 Jan" across months. */
export function rangeLabel(s: string, e: string) {
  const a = parseDay(s);
  const b = parseDay(e);
  if (!a || !b) return `${s} – ${e}`;
  if (s === e) return `${D[a.getDay()]} ${a.getDate()} ${M[a.getMonth()]}`;
  if (a.getMonth() === b.getMonth()) return `${D[a.getDay()]} ${a.getDate()} – ${D[b.getDay()]} ${b.getDate()} ${M[b.getMonth()]}`;
  return `${D[a.getDay()]} ${a.getDate()} ${M[a.getMonth()]} – ${D[b.getDay()]} ${b.getDate()} ${M[b.getMonth()]}`;
}
