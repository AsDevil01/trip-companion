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

/** Next Friday to Sunday from today (or this weekend if it's Friday/Saturday). */
export function nextWeekend(from = new Date()): [string, string] {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const dow = d.getDay();
  const toFri = dow === 6 ? -1 : (5 - dow + 7) % 7;
  const fri = new Date(d.getFullYear(), d.getMonth(), d.getDate() + toFri);
  const sun = new Date(fri.getFullYear(), fri.getMonth(), fri.getDate() + 2);
  return [isoDay(fri), isoDay(sun)];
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
