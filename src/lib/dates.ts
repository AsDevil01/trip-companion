import { addDays, isoDay, parseDay } from './format';

export type LongWeekend = { label: string; start: string; end: string };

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
      if (start > today) out.push({ label, start, end });
    }
  }
  return out
    .sort((a, b) => a.start.localeCompare(b.start))
    .filter((w) => w.start <= addDays(today, 200))
    .slice(0, max);
}

/** Days in a trip, counting both ends ("3 days"). */
export function daysIn(start: string, end: string) {
  const a = parseDay(start);
  const b = parseDay(end);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
}
