// Dates written out plainly ("12 to 14 February", "Feb 12-14", "28 Jan to 2 Feb", "12/02 to 14/02", "from 5th March"),
// read exactly, without the AI: it is good at "the long weekend" but sometimes puts a plain date in the wrong year.
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const TO = '\\s*(?:-|–|—|to|till|until|through)\\s*';
const OF = '(?:\\s+of)?\\s*';
const YEAR = '(?:,?\\s*(20\\d{2}))?';
// "2 may join later" is not the 2nd of May.
const NOT_A_VERB = '(?!\\s+(?:join|come|be|go|need|want|also|not|have|get|take|stay|like|prefer|leave|drop|cancel|change|bring|add|or)\\b)';

const NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthOf = (s: string) => NAMES.indexOf(s.slice(0, 3));
const pad = (n: number) => String(n).padStart(2, '0');

function make(y: number, m: number, d: number): string | null {
  if (m < 0 || m > 11 || d < 1) return null;
  const t = new Date(Date.UTC(y, m, d));
  return t.getUTCMonth() === m && t.getUTCDate() === d ? `${y}-${pad(m + 1)}-${pad(d)}` : null;
}
const plus = (s: string, n: number) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** The next time this day comes round, from today on; a year they wrote is kept. */
function next(m: number, d: number, today: string, year?: string): string | null {
  if (year) return make(Number(year), m, d);
  const y = Number(today.slice(0, 4));
  for (const k of [0, 1, 2, 3, 4]) {
    const s = make(y + k, m, d);
    if (s && s >= today) return s;
  }
  return null;
}

/** A date that has already gone by, moved to the next year it comes round in. */
export function ahead(s: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s >= today) return s;
  return next(Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)), today) ?? s;
}

export type Exact = { start: string; end: string; range: boolean };

/** `days` is how long they said the trip is, when they did. */
export function exactDates(text: string, today: string, days = 0): Exact | null {
  const t = text.toLowerCase().replace(/\bbetween\s+(.{1,18}?)\s+and\s+/g, '$1 to ');
  const between = (a: string | null, b: string | null): Exact | null => {
    if (!a || !b) return null;
    // The last day is the first one of its kind after the first day: "28 Dec to 2 Jan" runs over the new year.
    const y = Number(a.slice(0, 4));
    const last = [y, y + 1].map((k) => make(k, Number(b.slice(5, 7)) - 1, Number(b.slice(8, 10)))).find((x) => x && x >= a);
    if (!last) return null;
    return (Date.parse(last) - Date.parse(a)) / 86_400_000 <= 45 ? { start: a, end: last, range: true } : null;
  };
  let m = new RegExp(`\\b${DAY}${OF}${MONTH}\\b${YEAR}${TO}${DAY}${OF}${MONTH}\\b${YEAR}`).exec(t);
  if (m) return between(next(monthOf(m[2]), Number(m[1]), today, m[3] ?? undefined), next(monthOf(m[5]), Number(m[4]), today, m[6] ?? m[3] ?? undefined));
  m = new RegExp(`\\b${MONTH}\\s+${DAY}${YEAR}${TO}${MONTH}\\s+${DAY}\\b${YEAR}`).exec(t);
  if (m) return between(next(monthOf(m[1]), Number(m[2]), today, m[3] ?? undefined), next(monthOf(m[4]), Number(m[5]), today, m[6] ?? m[3] ?? undefined));
  m = new RegExp(`\\b${DAY}${TO}${DAY}${OF}${MONTH}\\b${YEAR}`).exec(t);
  if (m) return between(next(monthOf(m[3]), Number(m[1]), today, m[4] ?? undefined), next(monthOf(m[3]), Number(m[2]), today, m[4] ?? undefined));
  m = new RegExp(`\\b${MONTH}\\s+${DAY}${TO}${DAY}\\b(?!\\s*(?:k|days?|nights?|people|of us|friends))${YEAR}`).exec(t);
  if (m) return between(next(monthOf(m[1]), Number(m[2]), today, m[4] ?? undefined), next(monthOf(m[1]), Number(m[3]), today, m[4] ?? undefined));
  const num = '(\\d{1,2})[/.](\\d{1,2})(?:[/.](?:20)?(\\d{2}))?';
  m = new RegExp(`\\b${num}${TO}${num}\\b`).exec(t);
  if (m) return between(next(Number(m[2]) - 1, Number(m[1]), today, m[3] ? `20${m[3]}` : undefined), next(Number(m[5]) - 1, Number(m[4]), today, m[6] ? `20${m[6]}` : undefined));

  // One date: the first day.
  let one: string | null = null;
  m = new RegExp(`\\b${DAY}${OF}${MONTH}\\b${NOT_A_VERB}${YEAR}`).exec(t);
  if (m) one = next(monthOf(m[2]), Number(m[1]), today, m[3] ?? undefined);
  if (!one) {
    m = new RegExp(`\\b${MONTH}\\s+${DAY}\\b(?!\\s*(?:k|days?|nights?|people|of us|friends|persons?|adults))${YEAR}`).exec(t);
    if (m && !(m[1] === 'may' && !/\b(?:on|from|in|this|next|by|starting)\s+may\b/.test(t))) one = next(monthOf(m[1]), Number(m[2]), today, m[3] ?? undefined);
  }
  return one ? { start: one, end: plus(one, Math.max(1, days || 3) - 1), range: false } : null;
}
