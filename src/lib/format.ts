const inrWhole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inrExact = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹1,25,000 style. Shows paise only when the amount has them. */
export function inr(n: number | null | undefined, exact = false): string {
  if (n == null || Number.isNaN(Number(n))) return '₹–';
  const v = Number(n);
  const hasPaise = Math.round(v * 100) % 100 !== 0;
  return '₹' + (exact || hasPaise ? inrExact.format(v) : inrWhole.format(Math.round(v)));
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Parses YYYY-MM-DD as a calendar date (no timezone shifts). */
export function parseDay(s?: string | null): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function day(s?: string | null): string {
  const d = parseDay(s);
  return d ? `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}` : '';
}

/** Any 2027-01-01 inside a sentence, written the way people say it. */
export const niceDates = (s?: string | null): string => (s ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => day(d) || d);

export function shortDay(s?: string | null): string {
  const d = parseDay(s);
  return d ? `${DAYS[d.getDay()]} ${d.getDate()}` : '';
}

export function range(a?: string | null, b?: string | null): string {
  const s = parseDay(a);
  const e = parseDay(b);
  if (!s) return '';
  if (!e || isoDay(s) === isoDay(e)) return day(a);
  if (s.getMonth() === e.getMonth()) return `${DAYS[s.getDay()]} ${s.getDate()} – ${DAYS[e.getDay()]} ${e.getDate()} ${MONTHS[e.getMonth()]}`;
  return `${day(a)} – ${day(b)}`;
}

export function compactRange(a?: string | null, b?: string | null): string {
  const s = parseDay(a);
  const e = parseDay(b);
  if (!s) return '';
  if (!e) return `${s.getDate()} ${MONTHS[s.getMonth()]}`;
  if (s.getMonth() === e.getMonth()) return `${s.getDate()}–${e.getDate()} ${MONTHS[e.getMonth()]}`;
  return `${s.getDate()} ${MONTHS[s.getMonth()]} – ${e.getDate()} ${MONTHS[e.getMonth()]}`;
}

export function nightsBetween(a?: string | null, b?: string | null): number {
  const s = parseDay(a);
  const e = parseDay(b);
  if (!s || !e) return 0;
  return Math.max(0, Math.round((e.getTime() - s.getTime()) / 86400000));
}

export function ago(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function clock(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${((h + 11) % 12) + 1}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * The next Friday to Sunday that is still ahead: this one from Monday to Friday, next week's on Saturday and
 * Sunday (a weekend that is half over is too late to plan for). Matches the planner's reading of "next weekend".
 */
export function nextWeekend(from = new Date()): [string, string] {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const dow = d.getDay();
  const toFri = (5 - dow + 7) % 7;
  const fri = new Date(d.getFullYear(), d.getMonth(), d.getDate() + toFri);
  const sun = new Date(fri.getFullYear(), fri.getMonth(), fri.getDate() + 2);
  return [isoDay(fri), isoDay(sun)];
}

/** Tidies an AI duration: "1h 0m" -> "1h", "0h 45m" -> "45 min", "2h 30m" stays. */
export function duration(s?: string | null): string {
  const t = (s ?? '').trim();
  const m = /^(\d+)\s*h(?:ours?)?\s*(\d+)\s*m(?:in(?:utes?)?)?$/i.exec(t);
  if (!m) return t;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!h) return `${min} min`;
  return min ? `${h}h ${min}m` : `${h}h`;
}

export function addDays(s: string, n: number): string {
  const d = parseDay(s) ?? new Date();
  return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

/** "Madikeri, Coorg, Karnataka" → "Madikeri" for titles. */
export function placeName(s?: string | null): string {
  return (s ?? '').split(',')[0].replace(/\(.*?\)/g, '').trim();
}

export function firstName(name?: string | null): string {
  return (name ?? '').trim().split(/\s+/)[0] || 'Someone';
}

/** "10:00 PM" -> minutes after midnight, or null. */
export function clockMinutes(t?: string | null): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(t ?? '');
  if (!m) return null;
  return (Number(m[1]) % 12) * 60 + (m[3].toLowerCase() === 'pm' ? 720 : 0) + Number(m[2] ?? 0);
}

type Leg = { title: string; depart: string; arrive: string; depart_date?: string; best?: boolean } | undefined;

/**
 * When the journey there leaves before the first day, or the way back gets home after the last day (overnight
 * buses and trains), so the trip can say so plainly. Each part is null when it falls on the trip's own days.
 */
export function awayTimes(plan?: { start_date?: string; end_date?: string; getting_there?: Leg[]; getting_back?: Leg[] } | null, start?: string | null, end?: string | null) {
  const s = start ?? plan?.start_date ?? null;
  const e = end ?? plan?.end_date ?? null;
  const pick = (l?: Leg[]) => (l ?? []).find((o) => o?.best) ?? l?.[0];
  const there = pick(plan?.getting_there);
  const back = pick(plan?.getting_back);
  const leave = there?.depart_date && s && there.depart_date < s ? { date: there.depart_date, time: there.depart, title: there.title } : null;
  let home: { date: string; time: string; title: string } | null = null;
  if (back && e) {
    const dep = clockMinutes(back.depart);
    const arr = clockMinutes(back.arrive);
    const left = back.depart_date ?? e;
    const arrives = dep != null && arr != null && arr < dep ? addDays(left, 1) : left;
    if (arrives > e) home = { date: arrives, time: back.arrive, title: back.title };
  }
  return { leave, home };
}
