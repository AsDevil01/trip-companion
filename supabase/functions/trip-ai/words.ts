// The plain words and small sums Trip AI works with: times, dates, rupees, one stop, an equal split, and whether a
// message asks for advice or for a change.
export const ITEM_KINDS = ['travel', 'stay', 'food', 'sight', 'activity', 'free'] as const;
export type Item = {
  time: string;
  title: string;
  kind: string;
  place?: string;
  duration?: string;
  cost_per_person?: number;
  note?: string;
};

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Minutes after midnight for "9:30 AM", "21:15" or "9 pm"; null if not a time. */
export function minutes(t?: string): number | null {
  if (!t) return null;
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}
/** What changed about one stop, in words: the name, the time, or else the place, cost or length. Null when nothing did. */
export function itemChange(was: Item, now: Item): string | null {
  if (was.title !== now.title) return `${was.time} ${was.title} → ${now.time} ${now.title}`.replace(/ {2,}/g, ' ').trim();
  if (was.time !== now.time) return `${now.title} moved to ${now.time}`;
  const cost = Number(now.cost_per_person ?? 0);
  const rest = [
    now.place && now.place !== was.place ? `now at ${now.place}` : '',
    cost !== Number(was.cost_per_person ?? 0) ? (cost ? `about ${inr(cost)} each` : 'free') : '',
    now.duration && now.duration !== was.duration ? `takes ${now.duration}` : '',
  ].filter(Boolean);
  if (rest.length) return `${now.time} ${now.title}, ${rest.join(', ')}`;
  return now.note && now.note !== was.note ? `${now.time} ${now.title}, ${now.note.slice(0, 90)}` : null;
}

/** "14:00" or "2 pm" → "2:00 PM". Text that isn't a time ("Evening") is kept. */
export function niceTime(t?: string): string {
  const m = minutes(t);
  if (m == null) return String(t ?? '').slice(0, 20);
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export const str = (v: unknown, n = 120) =>
  String(v ?? '')
    .trim()
    .slice(0, n);

export function cleanItem(x: Partial<Item>): Item {
  const out: Item = {
    time: niceTime(x.time) || '',
    title: str(x.title, 120),
    kind: (ITEM_KINDS as readonly string[]).includes(String(x.kind)) ? String(x.kind) : 'sight',
  };
  if (x.place) out.place = str(x.place, 120);
  if (x.duration) out.duration = str(x.duration, 30);
  if (x.cost_per_person && Number(x.cost_per_person) > 0) out.cost_per_person = Math.round(Number(x.cost_per_person));
  if (x.note) out.note = str(x.note, 240);
  return out;
}

export const iso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
export const shift = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
export const dayName = (d?: string) => {
  if (!d) return '';
  const x = new Date(`${d}T00:00:00Z`);
  return Number.isNaN(x.getTime())
    ? d
    : x.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      });
};

/** Equal split in paise, extra paise going to the payer first. */
export function equalSplit(amount: number, people: string[], payer?: string) {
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
  return people.map((p) => ({
    user_id: p,
    share: (base + (extra.get(p) ?? 0)) / 100,
  }));
}

/**
 * A chat line as Trip AI reads it. A suggestion nobody applied, or a change that was undone, is not in the plan, and the
 * line says so: without that it reads like something the person asked for.
 */
export function chatLine(m: { kind: string; body: string | null; status?: string | null }, name: string): string {
  const what = str(m.body, 300);
  if (m.kind === 'ai') return `Trip AI: ${what}`;
  if (m.kind === 'proposal') return `App: suggested but not applied, so not in the plan: ${what}`;
  if (m.kind === 'action') return `App: ${m.status === 'undone' ? 'changed, then undone, so not in the plan' : 'changed the plan'}: ${what}`;
  if (m.kind === 'system') return `App: ${what}`;
  return `${name}${m.kind === 'poll' ? ' asked the group to vote' : ''}: ${what}`;
}

/**
 * Asking for advice ("what should we drop?", "suggest a lunch place near the falls"), not for a change ("can you drop
 * X?", "suggest a cafe and add it to day 2").
 */
export function isQuestion(text: string): boolean {
  const t = text.trim().toLowerCase().replace(/^(hey|hi|ok|okay|so|hmm|also|and|btw)[,!.\s]+/, '');
  if (/^(?:(?:can|could|would|will) (?:you|u) |pl(?:ea)?se? |pls )?(suggest|recommend|tell (me|us)|explain|compare|list|(any |give (me|us) |share )?(some |a few )?(ideas|suggestions|recommendations|options)\b)/.test(t))
    return !/\b(and|then|,)\s*(add|put|swap|replace|change|move|make|include|drop|remove|update|book)\b/.test(t);
  if (/^(can|could|would|will) (you|u)\b|^pl(ea)?s(e)?\b|^pls\b|^let'?s\b|^go ahead\b|^do it\b|^yes\b|^yeah\b|^sure\b|^ok\b/.test(t)) return false;
  if (/^(what|which|should|shall|is|are|was|do|does|did|how|why|where|when|who|any|anything|would it|will it|isn'?t|aren'?t|kya|kaun|kitna)\b/.test(t)) return true;
  return /\?\s*$/.test(t) && !/\b(please|pls)\b/.test(t);
}
