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

/** The answer reports a change as made ("I've updated the rooms", "Moved lunch to 2 PM"), not one from before ("already"). */
export const claimsDone = (answer: string): boolean =>
  answer
    .replace(/’/g, "'")
    .split(/(?<=[.!?])\s+|\n+/)
    .some(
      (x) =>
        /^(?:(?:ok|okay|sure|great|done|got it)[,.!]?\s+)?(?:(?:I've|I have)\s+(?:now\s+|just\s+)?(?:updated|changed|switched|set|moved|added|removed|dropped|replaced|swapped|extended|shortened|reduced|increased|cut|made|put|noted down|undone|reverted|restored|cancelled|canceled|deleted|booked)\b|(?:Updated|Changed|Switched|Moved|Added|Removed|Dropped|Replaced|Swapped|Extended|Shortened|Reduced|Increased|Undone|Reverted|Restored|Cancelled|Canceled|Deleted)\b)/i.test(x.trim()) &&
        !/\b(already|earlier|before|suggest\w*)\b/i.test(x),
    );
/** "Thanks!", "ok great": nothing is being asked. */
export const isThanks = (text: string): boolean => /^(?:(?:ok|okay|great|nice|cool|super|perfect|good|awesome|thanks?|thank you|thx|ty|theek hai|accha|shukriya|dhanyavaad|👍|🙏|❤️)[\s,.!]*)+$/iu.test(text.trim());

const WAYS: [string, RegExp][] = [
  ['train', /\b(trains?|rail(way)?)\b/],
  ['flight', /\b(flights?|fly(ing)?|plane|by air)\b/],
  ['cab', /\b(cabs?|taxis?)\b/],
  ['drive', /\b(drive|driving|cars?|self[- ]drive)\b/],
  ['bus', /\b(bus(es)?)\b/],
];
/** The one way to travel these words name ("by train", "our own car"), if they name exactly one. */
export function wayIn(words: unknown): string | null {
  const t = String(words ?? '').toLowerCase();
  const found = WAYS.filter(([, re]) => re.test(t));
  return found.length === 1 ? found[0][0] : null;
}

export type Leg = { mode: string; which: 'there' | 'back' | 'both' };
const RIDE = '(?:(?:a|an|the|our|my|own|overnight|night|sleeper|early|late|morning|evening|direct|first|last|ac|volvo)\\s+)*(?:trains?|bus|flights?|plane|cabs?|taxis?|cars?)\\b';
const BY = new RegExp(`\\bby\\s+${RIDE}`);
const TAKE = new RegExp(`\\b(?:take|taking|catch|catching|get|want|prefer|use|via|switch(?:ing)? to|change (?:it )?to)\\s+${RIDE}`);
const GO = /\b(?:let'?s|lets|we'?ll|we will|we want to|can we|could we|i'?ll|we should|rather)\s+(?:just\s+|all\s+|both\s+)?(?:fly|drive)\b|\b(?:flights?|fly)\s+(?:instead|back|there|home|both ways|to)\b/;
const TURN = /\b(?:trains?|bus|cab|taxi|car|drive)\s+(?:instead|back|there|home|both ways)\b/;
const JOURNEY = /\b(?:back|return|returning|home|both ways|instead|rather|switch(?:ing)?|change|let'?s|lets|we'?ll|we will|we want to|we should)\b/;
// A ride on one day or to one spot ("a cab to the fort on day 1") is part of the plan, not the way to the trip or back.
const ONE_SPOT =
  /\b(?:day|d)\s*\d|\b(?:from|till|until|at)\s+\d|\b(?:hotel|resort|homestay|hostel|stay|room|station|airport|stand|stop|beach|fort|falls|waterfall|temple|church|market|museum|cafe|restaurant|breakfast|lunch|dinner|trek|scuba|explor\w*|roam\w*|visit\w*|tour|reach\w*|sightsee\w*|local\w*|around|nearby|daily|tomorrow|today|tonight)\b/;
const ON_THE_WAY = new Set('go come get return travel drive fly take catch be have save way journey trip both there back home train trains bus flight flights plane cab taxi car own sleeper overnight night morning evening early late direct first last ac volvo'.split(' '));
type Ride = Leg & { asked: boolean; nearby: boolean };
/** Every ride a message names, one per part of it: whether the wording asks for it, and whether it is only a ride nearby. */
function rides(text: string, places: string): Ride[] {
  const ours = new Set(places.toLowerCase().match(/[a-z]{3,}/g) ?? []);
  const known = (w?: string) => !!w && (ON_THE_WAY.has(w) || ours.has(w));
  const elsewhere = (part: string) => [...part.matchAll(/\b(?:to|from|till|until|for|at|near)\s+([a-z']+)(?=(?:\s+([a-z']+))?)/g)].some(([, a, b]) => !known(a) && !(/^(?:the|a|an|our|my)$/.test(a) && known(b)));
  return text
    .toLowerCase()
    .replace(/’/g, "'")
    .split(/[,;.!?\n]+|\b(?:and|but|then)\b/)
    .flatMap((part) => {
      const mode = wayIn(part);
      if (!mode) return [];
      const back = /\b(back|return|returning|home)\b/.test(part);
      const there = /\b(there|going|onward|up)\b/.test(part);
      return [
        {
          mode,
          which: back === there ? 'both' : back ? 'back' : 'there',
          asked: BY.test(part) || GO.test(part) || ((TAKE.test(part) || TURN.test(part)) && JOURNEY.test(part)),
          nearby: ONE_SPOT.test(part) || elsewhere(part),
        } as Ride,
      ];
    });
}
/** True when a message names this way to travel only for a ride nearby: "take a cab to the fort". */
export const nearbyRide = (text: string, places: string, mode: string): boolean => rides(text, places).some((r) => r.mode === mode && r.nearby);
/**
 * Ways to travel to the trip and back that a message plainly asks for: "let's come back by train" is a train back, "go by
 * bus and return by train" is one of each. Only wording that asks counts ("the train was late last time" gives nothing),
 * and only about the journey itself. `places` are the trip's place and starting city, so "fly to Goa" can count.
 */
export function travelAsked(text: string, places = ''): Leg[] {
  const out: Leg[] = rides(text, places)
    .filter((r) => r.asked && !r.nearby)
    .map(({ mode, which }) => ({ mode, which }));
  // One leg named and the other way left open: "go by bus and come back by train".
  if (out.length === 2 && out[0].mode !== out[1].mode) {
    if (out[1].which === 'back' && out[0].which === 'both') out[0].which = 'there';
    if (out[0].which === 'back' && out[1].which === 'both') out[1].which = 'there';
  }
  return out;
}

const HEADS = '(?:people|persons|pax|travell?ers|adults|of us)';
const ALL = '(?=\\s*(?:now\\b|in all\\b|in total\\b|[,.;!?]|$|and\\b))';
const GROUP = [
  new RegExp(`\\b(?:we are|we're|we'll be|we will be)\\s+(?:now\\s+|only\\s+|just\\s+)?(\\d{1,2})(?:\\s*${HEADS})?${ALL}`),
  new RegExp(`\\b(?:make it|make us|now it's|it's now|there are|there will be|there'll be)\\s+(?:now\\s+|only\\s+|just\\s+)?(\\d{1,2})\\s*${HEADS}${ALL}`),
  new RegExp(`\\b(\\d{1,2})\\s+${HEADS}\\s+(?:are\\s+)?(?:now|in all|in total)\\b`),
  new RegExp(`\\bnow\\s+(?:only\\s+|just\\s+)?(\\d{1,2})\\s+${HEADS}(?=\\s*(?:going\\s*)?(?:[,.;!?]|$|and\\b))`),
];
const ANY_HEADS = new RegExp(`\\b(\\d{1,2})\\s+${HEADS}(?=\\s*(?:[,.;!?]|$|(?:and|now|going|in all|in total|by|from)\\b))`);
/**
 * How many people a message says are going in all ("we are 5 now", "make it 6 people"), or null. "Make it 8" on its own is
 * more often a time, and "2 of us going for scuba" is not the whole group. In a message that moves the whole trip
 * ("Gokarna instead, 5 of us"), any number of people is.
 */
export function peopleAsked(text: string, newPlace = false): number | null {
  const t = text.toLowerCase().replace(/’/g, "'");
  const m = [...GROUP, ...(newPlace ? [ANY_HEADS] : [])].map((re) => re.exec(t)).find(Boolean);
  const n = m ? Number(m[1]) : 0;
  return n >= 1 && n <= 30 ? n : null;
}
