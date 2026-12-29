// Trip AI's edits: the operations it may ask for, checked and applied to a working copy of the trip, with a
// plain-English line per change. Pure functions (no database), so they are easy to test.
import { rideName } from './kinds.ts';
import { cleanItem, dayName, daysBetween, equalSplit, inr, iso, type Item, itemChange, minutes, nearbyRide, niceTime, peopleAsked, shift, str, travelAsked, wayIn } from './words.ts';

export { equalSplit, type Item, itemChange, ITEM_KINDS, minutes, niceTime } from './words.ts';

export const OPS = ['add_item', 'update_item', 'move_item', 'remove_item', 'replace_day', 'set_trip', 'choose_option', 'set_booking', 'add_expense', 'remove_expense', 'set_travel', 'set_stay_filters', 'change_place'] as const;
export type OpName = (typeof OPS)[number];

/** One edit as the model writes it. Refs come from the snapshot: D2 (day 2), D2.3 (its 3rd item), T1/B1 (ways there/back), S1, K1, E1, M1. */
export type Op = {
  op: OpName;
  day?: number;
  item?: string;
  to_day?: number;
  time?: string;
  title?: string;
  kind?: string;
  place?: string;
  duration?: string;
  cost_per_person?: number;
  note?: string;
  items?: Item[];
  label?: string;
  start_date?: string;
  end_date?: string;
  travellers?: number;
  /** set_trip: rooms to stay in, all together */
  rooms?: number;
  budget_per_person?: number;
  trip_title?: string;
  option?: string;
  booking?: string;
  status?: string;
  expense?: string;
  amount?: number;
  paid_by?: string;
  split_with?: string[];
  category?: string;
  /** set_travel: bus, train, flight, drive or cab; which = there, back or both (default both). */
  mode?: string;
  which?: string;
  /** set_trip: food and pace for the rest of the planning. */
  food?: string;
  pace?: string;
  /** set_stay_filters */
  max_price_per_night?: number;
  breakfast?: boolean;
  free_cancellation?: boolean;
  sort?: string;
  /** change_place: a new destination and/or starting city; the trip is planned again. */
  destination?: string;
  start_city?: string;
};

type Day = { date: string; label: string; items: Item[] };
type Option = {
  mode?: string;
  title: string;
  depart?: string;
  arrive?: string;
  duration?: string;
  price_per_person: number;
  /** What this kind of ride usually costs each, from low to high. */
  price_low?: number;
  price_high?: number;
  /** Set for a real train from the timetable. */
  rail?: unknown;
  best?: boolean;
  depart_date?: string;
  name?: string;
  kind?: string;
  area?: string;
  price_per_night?: number;
  rooms?: number;
  /** People to a room, kept from when the stay was planned (set the first time the group changes). */
  sleeps?: number;
};
// deno-lint-ignore no-explicit-any
export type Plan = Record<string, any> & {
  days: Day[];
  getting_there: Option[];
  getting_back: Option[];
  stays: Option[];
  per_person: Record<string, number>;
};
// deno-lint-ignore no-explicit-any
export type TripRow = {
  title: string;
  start_date: string | null;
  end_date: string | null;
  travellers: number;
  budget_per_person: number | null;
  plan: Plan;
  request?: Record<string, any>;
};
export type BookingRow = {
  id: string;
  kind: string;
  title: string;
  status: string;
  status_source: string | null;
  details: Record<string, unknown>;
  amount: number | null;
  paid_by: string | null;
};
export type ExpenseRow = {
  id: string;
  title: string;
  category: string;
  amount: number;
  paid_by: string;
  split: { user_id: string; share: number }[];
  created_by?: string;
};
export type Member = { user_id: string; role: string; name: string };

export type State = {
  trip: TripRow;
  bookings: BookingRow[];
  expenses: ExpenseRow[];
  addExpenses: Omit<ExpenseRow, 'id'>[];
  removeExpenses: ExpenseRow[];
};

export type Outcome = {
  state: State;
  /** One plain line per change, e.g. "Day 2: Lunch moved to 2:00 PM". */
  changes: string[];
  /** Changes that need a confirm tap even for planners: deleting expenses, changing booked things. */
  big: boolean;
  /** Why it needs the tap, in a few words each ("the way back is already booked"). */
  why: string[];
  /** Only expense adds by the person themself: fine for any member to apply. */
  memberSafe: boolean;
  problems: string[];
  /** How many edits asked for what the plan already says. */
  unchanged: number;
  /** Ways to travel by a mode the plan has no option for yet: fetch some, then apply again. */
  needMore: { which: 'there' | 'back'; mode: string }[];
  /** A new place or starting city: the trip is planned again. */
  replan: { destination?: string; start_city?: string } | null;
};

const MODES = ['bus', 'train', 'flight', 'drive', 'cab'];
const MODE_WORD: Record<string, string> = {
  bus: 'bus',
  train: 'train',
  flight: 'flight',
  drive: 'own car',
  cab: 'cab',
};

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

const modeOf = (v: unknown) => {
  const m = String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/^(own )?car$/, 'drive')
    .replace(/^plane$/, 'flight');
  return MODES.includes(m) ? m : null;
};

const WHEN = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december|christmas|new year|diwali|holi|day|today|tomorrow|breakfast|lunch|dinner)\b/i;
/** Wording that moves the trip itself: "go to X instead", "starting from X", "ab X chalte hain". */
const MOVES = /\b(?:go(?:ing)? to|instead|rather|(?:change|switch|move|shift)\b.*\bto|start(?:ing)?|leav(?:e|ing) from|from|chal(?:te|o|ein|enge|na)?|jaa?(?:na|te|enge|yenge))\b/;
const TRIP_WIDE = ['travellers', 'rooms', 'budget_per_person', 'food', 'pace', 'start_date', 'end_date'] as const;
/**
 * A new place (or starting city) written in the wrong field or on another change goes where it belongs, and what came
 * along with it ({ op: 'change_place', destination: 'Gokarna', travellers: 5, mode: 'train' }) becomes changes of its own.
 * Only a name the person typed counts, and not the place the trip already goes to.
 */
function withPlace(ops: Op[], asked: string, answer: string, places: string): Op[] {
  const said = asked.toLowerCase();
  const old = places.toLowerCase();
  const typed = (v: unknown) => {
    const t = str(v, 60);
    return t.length > 2 && said.includes(t.toLowerCase()) && !old.includes(t.toLowerCase()) ? t : undefined;
  };
  const from = (name: string) => new RegExp(`\\b(?:from|start(?:ing)?(?: in| at| from)?)\\s+${name.toLowerCase().replace(/[^\\p{L}\\p{N} ]/gu, '.')}`, 'u').test(said);
  const out: Op[] = [];
  for (const o of ops) {
    if (o.op === 'change_place') {
      let { destination, start_city } = o;
      if (!str(destination) && !str(start_city)) {
        const name = [o.place, o.title, o.label, o.option, o.note].map(typed).find(Boolean);
        if (name && from(name)) start_city = name;
        else destination = name;
      }
      const wide = Object.fromEntries(TRIP_WIDE.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
      out.push({ op: 'change_place', destination, start_city });
      if (Object.keys(wide).length && !ops.some((x) => x.op === 'set_trip')) out.push({ op: 'set_trip', ...wide });
      if (modeOf(o.mode) && !ops.some((x) => x.op === 'set_travel')) out.push({ op: 'set_travel', mode: o.mode, which: o.which ?? 'both' });
    } else if (o.op === 'set_trip' && !o.trip_title && MOVES.test(said) && !ops.some((x) => x.op === 'change_place') && (typed(o.destination) || typed(o.start_city))) {
      const { destination, start_city, ...rest } = o;
      out.push(rest, { op: 'change_place', destination: typed(destination), start_city: typed(start_city) });
    } else out.push(o);
  }
  // "Making a new plan for Gokarna", with nothing in the list: it is made.
  const claim = ops.length ? null : /\bnew plan\b[^.!?\n]*?\b(?:for|from|to|in)\s+(\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*)*)/u.exec(answer);
  const name = claim && !/\bday\s*\d/i.test(`${asked} ${claim[0]}`) && !WHEN.test(claim[1]) ? typed(claim[1]) : undefined;
  if (name) out.push({ op: 'change_place', ...(from(name) ? { start_city: name } : { destination: name }) });
  return out;
}

/**
 * Puts right where the model slipped, going by the person's own words: a way to travel written in the wrong field
 * ({ op: 'set_travel', which: 'back', destination: 'train' }), or a change its answer reports as made but left out of
 * the list. `asked` is empty for a question, where nothing is added. `places` are the trip's place and starting city.
 */
export function mend(ops: Op[], asked: string, answer: string, travellers: number, places = ''): Op[] {
  const moved = withPlace(ops, asked, answer, places);
  const place = moved.find((o) => o.op === 'change_place');
  const legs = travelAsked(asked, place ? `${places} ${place.destination ?? ''} ${place.start_city ?? ''}` : places);
  const out = moved.map((o): Op => {
    if (o.op !== 'set_travel') return o;
    const which = ['there', 'back', 'both'].includes(String(o.which)) ? o.which : legs.length === 1 ? legs[0].which : o.which;
    const said = legs.find((l) => l.which === which) ?? (legs.length === 1 ? legs[0] : undefined);
    const stray = [o.mode, o.destination, o.title, o.option, o.label, o.note, o.kind, o.place].map(wayIn).find(Boolean);
    const mode = modeOf(o.mode) ?? (stray && !nearbyRide(asked, places, stray) ? stray : null) ?? said?.mode ?? o.mode;
    return { op: 'set_travel', mode, which };
  });
  // A sentence that says it is done: "Switched the way back to train.", not "I couldn't find a train." or "Shall I switch to train?".
  const claims = (what: RegExp, not?: RegExp) =>
    answer
      .replace(/’/g, "'")
      .split(/(?<=[.!?])\s+|\n+/)
      .some((x) => what.test(x) && !not?.test(x) && /\b(switched|changed|updated|moved|set|made|picked|swapped|planned|now|done)\b/i.test(x) && !/\b(can'?t|cannot|couldn'?t|could not|unable|unfortunately|isn'?t|aren'?t|not available|no (direct|trains?|bus(es)?|flights?|cabs?))\b|\bthere('s| is| are) no\b|\?\s*$/i.test(x));
  const NAMED: Record<string, RegExp> = { train: /\btrain/i, bus: /\bbus/i, flight: /\b(fl(y|ight)|plane)/i, drive: /\b(driv|car\b)/i, cab: /\b(cab|taxi)/i };
  // "Gokarna instead, 5 of us, by train": the new plan is made from what the trip says, so the rest of the message has to be
  // in it first. Left out without a word is enough here; the answer only has to not say no.
  const refuses = (what: RegExp) => answer.split(/(?<=[.!?])\s+|\n+/).some((x) => what.test(x) && /\b(can['’]?t|cannot|couldn['’]?t|unable|unfortunately|no|not|isn['’]?t|aren['’]?t)\b|\?\s*$/i.test(x));
  const missed = (what: RegExp, not?: RegExp) => (place ? !refuses(what) : claims(what, not));
  const travelDone = out.some((o) => o.op === 'set_travel' || (o.op === 'choose_option' && /^[TB]/i.test(String(o.option).trim())));
  // A ride the AI put into a day ("a cab to the caves on day 2") is where those words went: it isn't the journey as well.
  const inDays = JSON.stringify(out.filter((o) => /_item$|^replace_day$/.test(o.op)));
  if (!travelDone)
    for (const l of legs) {
      const elsewhere = NAMED[l.mode].test(inDays) || (l.which === 'there' && inDays !== '[]');
      if (!elsewhere && missed(NAMED[l.mode], /\bday\s*\d/i)) out.push({ op: 'set_travel', mode: l.mode, which: l.which });
    }
  const n = peopleAsked(asked, !!place);
  const peopleDone = out.some((o) => o.op === 'set_trip' && o.travellers);
  if (n && n !== travellers && !peopleDone && missed(new RegExp(`\\b${n}\\b(?!\\s*(?:am|pm|a\\.m|p\\.m|:|o'?clock|days?|nights?|k\\b|%|stars?|hours?|hrs?|min|rooms?|km))`, 'i'))) out.push({ op: 'set_trip', travellers: n });
  return out;
}

/** Booked for the place before this one: kept so it can be cancelled, no longer part of the trip. */
const oldPlace = (b: BookingRow) => (b.details as { old?: { label?: string; cancelled?: boolean } }).old;
const legOf = (bookings: BookingRow[], prefix: string) => bookings.find((b) => !oldPlace(b) && b.title.startsWith(`${prefix} ·`));
/** The option a journey or stay is on now: one picked by hand on its booking, else the plan's own pick. */
export function current(list: Option[] | undefined, b?: BookingRow): Option | undefined {
  const o = b?.details.option as Option | undefined;
  const hand = o && list?.find((x) => (x.name ?? x.title) === (o.name ?? o.title) && x.depart === o.depart);
  return hand ?? list?.find((x) => x.best) ?? list?.[0];
}
const LEGS = [
  ['T', 'Getting there', 'getting_there'],
  ['B', 'Getting back', 'getting_back'],
  ['S', 'Stay', 'stays'],
] as const;
const stayShare = (o: Option | undefined, nights: number, people: number) => ((o?.price_per_night ?? 0) * (o?.rooms ?? 1) * nights) / Math.max(1, people);
/**
 * People to a room as the stay was planned: two, more when it was planned that way (three to a room, a villa), or one
 * bed each in a hostel. Kept on the stay: working it out again from rooms already rounded up drifts to a room each.
 */
const sleeps = (o: Option, people: number) => o.sleeps ?? Math.max(/hostel|dorm|bunk/i.test(`${o.kind} ${o.name}`) ? 1 : 2, Math.ceil(people / Math.max(1, o.rooms ?? 1)));
const nightsOf = (t: TripRow) => Math.max(1, t.start_date && t.end_date ? daysBetween(t.start_date, t.end_date) : (t.plan.nights ?? 1));

const sortDay = (d: Day) => d.items.sort((a, b) => (minutes(a.time) ?? 9999) - (minutes(b.time) ?? 9999));

export type Go = { need: number; by: string; state: string; yes: { user_id: string; yes: boolean }[] };
/** "Who's in: 2 of the 4 needed have said yes (Asha, Ben), by Thu 31 Dec, 9:00 PM. No answer yet: Chitra." */
function whoIsIn(g: Go, members: Member[]): string {
  const said = new Map(g.yes.map((y) => [y.user_id, y.yes]));
  const names = (want: boolean | undefined) => members.filter((m) => said.get(m.user_id) === want).map((m) => m.name);
  const [yes, no, none] = [names(true), names(false), names(undefined)];
  const by = new Date(Date.parse(g.by) + 330 * 60_000);
  const h = by.getUTCHours();
  const till = `${dayName(by.toISOString().slice(0, 10))}, ${h % 12 || 12}:${String(by.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  const state = g.state === 'on' ? "It's on" : g.state === 'off' ? 'Called off for now' : Date.parse(g.by) < Date.now() ? `Time was up ${till}` : `Open until ${till}`;
  return `Who's in: ${yes.length} of the ${g.need} needed have said yes${yes.length ? ` (${yes.join(', ')})` : ''}. ${state}.${none.length ? ` No answer yet: ${none.join(', ')}.` : ''}${no.length ? ` Can't make it: ${no.join(', ')}.` : ''}`;
}

/** The text snapshot the model sees, with the refs it uses for edits. */
export function snapshot(s: { trip: TripRow; bookings: BookingRow[]; expenses: ExpenseRow[]; members: Member[]; me: string; destination?: string | null; startCity?: string | null; go?: Go | null }) {
  const p = s.trip.plan ?? ({ days: [], getting_there: [], getting_back: [], stays: [] } as unknown as Plan);
  const who = (id: string) => {
    const i = s.members.findIndex((m) => m.user_id === id);
    return i >= 0 ? `M${i + 1} ${s.members[i].name}` : 'someone who left';
  };
  const lines: string[] = [];
  if (!s.trip.plan) lines.push('THERE IS NO PLAN YET: no place, no days, nothing to change.');
  lines.push(`Trip "${s.trip.title}" to ${s.destination ?? p.destination ?? '(no place yet)'} from ${s.startCity ?? '?'}, ${s.trip.start_date ? `${s.trip.start_date} to ${s.trip.end_date}` : 'no dates yet'}, ${s.trip.travellers} people${s.trip.budget_per_person ? `, budget ${inr(s.trip.budget_per_person)} per person` : ''}.`);
  const on = Object.fromEntries(LEGS.map(([k, name, list]) => [k, current(p[list], legOf(s.bookings, name))]));
  if (p.per_person) {
    // The plan's estimate is for its own picks: add what a bus or stay picked by hand costs more or less.
    const own = (list?: Option[]) => list?.find((o) => o.best) ?? list?.[0];
    const travel = (p.per_person.travel ?? 0) + (['T', 'B'] as const).reduce((n, k) => n + (on[k]?.price_per_person ?? 0) - (own(k === 'T' ? p.getting_there : p.getting_back)?.price_per_person ?? 0), 0);
    const stay = (p.per_person.stay ?? 0) + stayShare(on.S, nightsOf(s.trip), s.trip.travellers) - stayShare(own(p.stays), nightsOf(s.trip), s.trip.travellers);
    const [food, local] = [p.per_person.food ?? 0, p.per_person.local ?? 0];
    lines.push(`Cost per person: ${inr((p.per_person.total ?? 0) + travel - (p.per_person.travel ?? 0) + stay - (p.per_person.stay ?? 0))} (travel ${inr(travel)}, stay ${inr(stay)}, food ${inr(food)}, local ${inr(local)}).`);
  }
  lines.push('People:');
  s.members.forEach((m, i) => lines.push(`  M${i + 1} ${m.name} (${m.role})${m.user_id === s.me ? ' ← the person asking' : ''}`));
  if (s.go) lines.push(whoIsIn(s.go, s.members));
  lines.push('Days:');
  (p.days ?? []).forEach((d, i) => {
    lines.push(`  D${i + 1} ${dayName(d.date)} (${d.date}) "${d.label}"`);
    d.items.forEach((it, j) => lines.push(`    D${i + 1}.${j + 1} ${it.time} ${it.title} [${it.kind}]${it.place ? ` at ${it.place}` : ''}${it.duration ? `, ${it.duration}` : ''}${it.cost_per_person ? `, ${inr(it.cost_per_person)}/person` : ''}`));
  });
  // A guess is named by its kind, with "usually"; only a train from the timetable has a name and real times.
  const usual = (o: Option) => (o.price_low && o.price_high ? `${inr(o.price_low)}–${inr(o.price_high)}` : `about ${inr(o.price_per_person)}`);
  const opt = (o: Option) =>
    `${o.mode ?? 'ride'}: ${rideName(o)}, ${o.rail ? '' : 'usually '}${o.depart ?? ''}→${o.arrive ?? ''}${o.depart_date ? ` leaves ${o.depart_date}` : ''}, ${o.rail ? inr(o.price_per_person) : usual(o)}/person${o.rail ? ' (timetable)' : ''}${o === on.T || o === on.B ? ' (chosen)' : ''}`;
  lines.push('Ways there:');
  (p.getting_there ?? []).forEach((o, i) => lines.push(`  T${i + 1} ${opt(o)}`));
  lines.push('Ways back:');
  (p.getting_back ?? []).forEach((o, i) => lines.push(`  B${i + 1} ${opt(o)}`));
  lines.push('Stays:');
  (p.stays ?? []).forEach((o, i) => lines.push(`  S${i + 1} ${o.name} (${o.kind}, ${o.area}), ${inr(o.price_per_night ?? 0)}/room/night × ${o.rooms} rooms${o === on.S ? ' (chosen)' : ''}`));
  lines.push('Bookings:');
  s.bookings.forEach((b, i) => {
    const old = oldPlace(b);
    lines.push(`  K${i + 1} ${b.title}: ${old ? `booked ${old.label}, before the plan changed; not part of this trip${old.cancelled ? ', cancelled' : ''}` : b.status === 'booked' ? 'booked' : b.status === 'not_needed' ? 'not needed' : 'to book'}`);
  });
  lines.push('Expenses:');
  if (!s.expenses.length) lines.push('  none yet');
  s.expenses.forEach((e, i) => lines.push(`  E${i + 1} ${e.title} ${inr(e.amount)} paid by ${who(e.paid_by)}, split between ${e.split.map((x) => who(x.user_id).replace(/^M\d+ /, '')).join(', ')}`));
  return lines.join('\n');
}

/** Applies the model's edits to a copy of the trip. Edits it can't use are skipped and listed in `problems`. */
export function applyOps(start: Omit<State, 'addExpenses' | 'removeExpenses'>, ops: Op[], members: Member[], me: string): Outcome {
  const state: State = {
    trip: clone(start.trip),
    bookings: clone(start.bookings),
    expenses: clone(start.expenses),
    addExpenses: [],
    removeExpenses: [],
  };
  const plan = state.trip.plan;
  plan.days ??= [];
  const changes: string[] = [];
  const problems: string[] = [];
  // Edits that ask for what the plan already says.
  let unchanged = 0;
  let big = false;
  const why: string[] = [];
  const confirm = (reason: string) => {
    big = true;
    if (!why.includes(reason)) why.push(reason);
  };
  let memberSafe = true;
  const needMore: Outcome['needMore'] = [];
  let replan: Outcome['replan'] = null;
  // The days, rides and stay of a trip that moves are about to be replaced: people, dates and the way to travel are only
  // noted for the new plan, and what is booked for the old place is dealt with when it is made.
  const moving = ops.some((o) => o.op === 'change_place' && (str(o.destination) || str(o.start_city)));
  const ways: string[] = [];
  const req = (state.trip.request ??= {});
  const dayAt = (n?: number) => (n && n >= 1 && n <= plan.days.length ? plan.days[n - 1] : null);
  const label = (n: number) => `Day ${n}`;
  // Items are found by their ref in the snapshot the model saw, even after earlier edits move things around.
  const original = plan.days.map((d) => [...d.items]);
  const itemRef = (ref?: string): { day: Day; item: Item; n: number } | null => {
    const m = /^D(\d+)\.(\d+)$/i.exec(String(ref ?? '').trim());
    if (!m) return null;
    const item = original[Number(m[1]) - 1]?.[Number(m[2]) - 1];
    if (!item) return null;
    for (let i = 0; i < plan.days.length; i++) if (plan.days[i].items.includes(item)) return { day: plan.days[i], item, n: i + 1 };
    return null;
  };
  const memberRef = (ref?: string) => {
    const m = /^M(\d+)/i.exec(String(ref ?? '').trim());
    return m ? (members[Number(m[1]) - 1]?.user_id ?? null) : null;
  };
  const refIndex = (prefix: string, ref?: string) => {
    const m = new RegExp(`^${prefix}(\\d+)$`, 'i').exec(String(ref ?? '').trim());
    return m ? Number(m[1]) - 1 : -1;
  };

  /** Makes option i of the ways there (T), back (B) or stays (S) the chosen one; false if there is no such option. */
  const choose = (kind: 'T' | 'B' | 'S', i: number): boolean => {
    const [, prefix, key] = LEGS.find((l) => l[0] === kind)!;
    const list = plan[key];
    const chosen = list?.[i];
    if (!list || !chosen) return false;
    const booking = legOf(state.bookings, prefix);
    // The estimate counts the plan's own pick; people see the one picked by hand, if there is one.
    const counted = list.find((o) => o.best) ?? list[0];
    const old = current(list, booking)!;
    if (old === chosen) return true;
    list.forEach((o) => (o.best = o === chosen));
    const pp = (plan.per_person ??= {
      total: 0,
      travel: 0,
      stay: 0,
      food: 0,
      local: 0,
    });
    // Switching something already booked waits for a tap; once confirmed the booking becomes the new pick, to book,
    // and the change line says the old one may need cancelling.
    let was = '';
    if (booking?.status === 'booked') {
      confirm(kind === 'T' ? 'the way there is already booked' : kind === 'B' ? 'the way back is already booked' : 'the stay is already booked');
      was = booking.title.split(' · ').slice(1).join(' · ');
      booking.status = 'to_book';
      booking.status_source = null;
      // The old ticket and what was paid for it don't belong to the new pick (the money stays in Expenses).
      const { ticket: _ticket, hotel: _hotel, booked_by: _by, ...rest } = booking.details;
      booking.details = { ...rest, replaced: booking.title };
      booking.amount = null;
      booking.paid_by = null;
    }
    if (booking) {
      const { option: _option, ...rest } = booking.details;
      booking.details = rest;
    }
    const cancel = was ? ` (you'd booked ${was}: cancel it if you don't need it)` : '';
    if (kind === 'S') {
      const cost = (o: Option) => stayShare(o, nightsOf(state.trip), state.trip.travellers);
      const delta = Math.round(cost(chosen) - cost(old));
      const add = Math.round(cost(chosen) - cost(counted));
      pp.stay = Math.max(0, (pp.stay ?? 0) + add);
      pp.total = Math.max(0, (pp.total ?? 0) + add);
      if (booking) booking.title = `Stay · ${chosen.name}`.slice(0, 160);
      changes.push(`Stay: ${chosen.name}${delta ? ` (${delta > 0 ? '+' : '−'}${inr(Math.abs(delta))} per person)` : ''}${cancel}`);
    } else {
      const delta = Math.round((chosen.price_per_person ?? 0) - (old.price_per_person ?? 0));
      const add = Math.round((chosen.price_per_person ?? 0) - (counted.price_per_person ?? 0));
      pp.travel = Math.max(0, (pp.travel ?? 0) + add);
      pp.total = Math.max(0, (pp.total ?? 0) + add);
      if (booking) {
        booking.title = `${prefix} · ${rideName(chosen)}`.slice(0, 160);
        if (['bus', 'train', 'flight', 'cab', 'drive'].includes(String(chosen.mode))) booking.kind = String(chosen.mode);
        booking.details = {
          ...booking.details,
          when: chosen.depart_date ? `${dayName(chosen.depart_date)}, ${chosen.depart ?? ''}`.replace(/, $/, '') : chosen.depart,
        };
      }
      changes.push(`${prefix}: ${rideName(chosen)}${delta ? ` (${delta > 0 ? '+' : '−'}${inr(Math.abs(delta))} per person)` : ''}${cancel}`);
    }
    return true;
  };

  for (const op of ops.slice(0, 12)) {
    if (op.op !== 'add_expense') memberSafe = false;
    switch (op.op) {
      case 'add_item': {
        const d = dayAt(op.day);
        if (!d || !op.title) {
          problems.push(`couldn't add "${op.title ?? ''}": no such day`);
          break;
        }
        const it = cleanItem(op);
        d.items.push(it);
        sortDay(d);
        changes.push(`${label(op.day!)}: added ${it.time ? `${it.time} ` : ''}${it.title}`);
        break;
      }
      case 'update_item': {
        const r = itemRef(op.item);
        if (!r) {
          problems.push(`couldn't find ${op.item}`);
          break;
        }
        const was = { ...r.item };
        const next = cleanItem({
          ...r.item,
          ...Object.fromEntries(
            Object.entries({
              time: op.time,
              title: op.title,
              kind: op.kind,
              place: op.place,
              duration: op.duration,
              cost_per_person: op.cost_per_person,
              note: op.note,
            }).filter(([, v]) => v !== undefined && v !== ''),
          ),
        });
        Object.keys(r.item).forEach((k) => delete (r.item as Record<string, unknown>)[k]);
        Object.assign(r.item, next);
        sortDay(r.day);
        const said = itemChange(was, r.item);
        if (said) changes.push(`${label(r.n)}: ${said}`);
        else unchanged++;
        break;
      }
      case 'move_item': {
        const r = itemRef(op.item);
        const to = dayAt(op.to_day ?? r?.n);
        if (!r || !to) {
          problems.push(`couldn't move ${op.item}`);
          break;
        }
        r.day.items.splice(r.day.items.indexOf(r.item), 1);
        if (op.time) r.item.time = niceTime(op.time);
        to.items.push(r.item);
        sortDay(to);
        const toN = plan.days.indexOf(to) + 1;
        changes.push(toN === r.n ? `${label(r.n)}: ${r.item.title} moved to ${r.item.time}` : `${r.item.title} moved from ${label(r.n)} to ${label(toN)}${op.time ? ` at ${r.item.time}` : ''}`);
        break;
      }
      case 'remove_item': {
        const r = itemRef(op.item);
        if (!r) {
          problems.push(`couldn't find ${op.item}`);
          break;
        }
        r.day.items.splice(r.day.items.indexOf(r.item), 1);
        changes.push(`${label(r.n)}: removed ${r.item.title}`);
        break;
      }
      case 'replace_day': {
        const d = dayAt(op.day);
        const items = (op.items ?? [])
          .filter((x) => x && x.title)
          .slice(0, 12)
          .map(cleanItem);
        if (!d || !items.length) {
          problems.push(`couldn't rebuild day ${op.day}`);
          break;
        }
        d.items = items;
        sortDay(d);
        if (op.label) d.label = str(op.label, 80);
        changes.push(
          `${label(op.day!)} rebuilt: ${items
            .map((x) => x.title)
            .slice(0, 4)
            .join(', ')}${items.length > 4 ? '…' : ''}`,
        );
        break;
      }
      case 'set_trip': {
        const roomsWere = current(plan.stays, legOf(state.bookings, 'Stay'))?.rooms;
        if (op.trip_title) {
          state.trip.title = str(op.trip_title, 80);
          plan.title = state.trip.title;
          changes.push(`Trip renamed to "${state.trip.title}"`);
        }
        const start = iso(op.start_date) ?? state.trip.start_date;
        const end = iso(op.end_date) ?? (iso(op.start_date) && state.trip.start_date && state.trip.end_date ? shift(iso(op.start_date)!, daysBetween(state.trip.start_date, state.trip.end_date)) : state.trip.end_date);
        if ((iso(op.start_date) || iso(op.end_date)) && start && end && (start !== state.trip.start_date || end !== state.trip.end_date)) {
          if (daysBetween(start, end) < 0 || daysBetween(start, end) > 20) {
            problems.push('those dates don’t work');
          } else {
            const offset = state.trip.start_date ? daysBetween(state.trip.start_date, start) : 0;
            const want = daysBetween(start, end) + 1;
            for (const d of plan.days) if (iso(d.date)) d.date = shift(d.date, offset);
            // The way there moves with the first day, the way back with the last one.
            const backBy = state.trip.end_date ? daysBetween(state.trip.end_date, end) : offset;
            for (const o of plan.getting_there ?? []) if (iso(o.depart_date)) o.depart_date = shift(o.depart_date!, offset);
            for (const o of plan.getting_back ?? []) if (iso(o.depart_date)) o.depart_date = shift(o.depart_date!, backBy);
            // A longer trip gets free days at the end; a shorter one loses its last days.
            while (plan.days.length < want)
              plan.days.push({
                date: shift(start, plan.days.length),
                label: 'Free day',
                items: [],
              });
            if (plan.days.length > want) {
              const dropped = plan.days.splice(want);
              changes.push(`Removed ${dropped.length === 1 ? 'the last day' : `the last ${dropped.length} days`} from the plan`);
            }
            state.trip.start_date = start;
            state.trip.end_date = end;
            plan.start_date = start;
            plan.end_date = end;
            plan.nights = want - 1;
            changes.push(`Dates: ${dayName(start)} → ${dayName(end)}`);
            const held = moving ? [] : state.bookings.filter((b) => b.status === 'booked').map((b) => b.title.split(' · ')[0]);
            if (held.length) {
              confirm(`${held.slice(0, 3).join(' and ')} ${held.length === 1 ? 'is' : 'are'} booked for the old dates`);
              changes.push(`Booked for the old dates: ${held.slice(0, 4).join(', ')}. Change or cancel ${held.length === 1 ? 'it' : 'them'}.`);
            }
          }
        }
        if (op.travellers && op.travellers !== state.trip.travellers) {
          if (op.travellers < 1 || op.travellers > 30) problems.push('number of people must be 1–30');
          else {
            const was = Math.max(1, state.trip.travellers);
            const now = Math.round(op.travellers);
            changes.push(`People: ${was} → ${now}`);
            state.trip.travellers = now;
            req.travellers = now;
            if (now === 1) req.who = 'solo';
            else if (now === 2 && req.who !== 'family') req.who = 'couple';
            else if (now > 2 && (req.who === 'solo' || req.who === 'couple' || !req.who)) req.who = 'friends';
            // Rooms grow or shrink with the group, and each person's share of the stay follows.
            const nights = nightsOf(state.trip);
            const share = (o: Option | undefined, people: number) => stayShare(o, nights, people);
            const chosen = (plan.stays ?? []).find((o) => o.best) ?? plan.stays?.[0];
            const stayBooked = state.bookings.some((b) => b.title.startsWith('Stay ·') && b.status === 'booked');
            const before = share(chosen, was);
            // A booked stay keeps its rooms (that is what was booked); the other options are resized.
            const held = stayBooked ? current(plan.stays, legOf(state.bookings, 'Stay')) : undefined;
            for (const o of plan.stays ?? []) {
              o.sleeps = sleeps(o, was);
              if (o !== held) o.rooms = Math.max(1, Math.min(20, Math.ceil(now / o.sleeps)));
            }
            const delta = Math.round(share(chosen, now) - before);
            if (delta && plan.per_person) {
              plan.per_person.stay = Math.max(0, (plan.per_person.stay ?? 0) + delta);
              plan.per_person.total = Math.max(0, (plan.per_person.total ?? 0) + delta);
            }
            if (!moving) {
              if (chosen && stayBooked && now > was) changes.push(`Stay is booked for ${was} people: check it has room for ${now}`);
              else if (chosen && !stayBooked && !op.rooms) {
                const seen = current(plan.stays, legOf(state.bookings, 'Stay')) ?? chosen;
                changes.push(`Stay: ${seen.rooms} room${seen.rooms === 1 ? '' : 's'} at ${seen.name}`);
              }
              const seats = state.bookings.filter((b) => b.status === 'booked' && /^Getting (there|back) ·/.test(b.title)).map((b) => b.title.split(' · ')[0]);
              if (seats.length && now > was) changes.push(`${seats.join(' and ')} ${seats.length === 1 ? 'is' : 'are'} booked for ${was}: book ${now - was} more`);
            }
          }
        }
        if (op.rooms !== undefined && op.rooms !== null) {
          const people = Math.max(1, state.trip.travellers);
          const rooms = Math.round(Number(op.rooms));
          const booked = state.bookings.some((b) => b.title.startsWith('Stay ·') && b.status === 'booked');
          const seen = current(plan.stays, legOf(state.bookings, 'Stay'));
          if (!(rooms >= 1 && rooms <= Math.min(20, people)) || moving || !seen) problems.push(moving ? 'rooms can be set once the new plan is ready' : `can't stay in ${op.rooms} rooms`);
          else if (booked && seen.rooms !== rooms) changes.push(`Stay is booked with ${seen.rooms} room${seen.rooms === 1 ? '' : 's'}: ask ${seen.name} to make it ${rooms}`);
          else if (!booked && (seen.rooms !== rooms || roomsWere !== rooms)) {
            // The plan's estimate counts its own pick; the share of it moves with the rooms.
            const own = (plan.stays ?? []).find((o) => o.best) ?? plan.stays?.[0];
            const nights = nightsOf(state.trip);
            const before = stayShare(own, nights, people);
            for (const o of plan.stays ?? []) {
              o.rooms = rooms;
              o.sleeps = Math.ceil(people / rooms);
            }
            const delta = Math.round(stayShare(own, nights, people) - before);
            if (delta && plan.per_person) {
              plan.per_person.stay = Math.max(0, (plan.per_person.stay ?? 0) + delta);
              plan.per_person.total = Math.max(0, (plan.per_person.total ?? 0) + delta);
            }
            changes.push(`Stay: ${rooms} room${rooms === 1 ? '' : 's'} at ${seen.name}${delta ? ` (${delta > 0 ? '+' : '−'}${inr(Math.abs(delta))} per person)` : ''}`);
          }
        }
        if (op.budget_per_person && op.budget_per_person !== state.trip.budget_per_person) {
          state.trip.budget_per_person = Math.max(500, Math.round(op.budget_per_person));
          req.budget_per_person = state.trip.budget_per_person;
          changes.push(`Budget: ${inr(state.trip.budget_per_person)} per person`);
        }
        if ((op.food === 'veg' || op.food === 'any') && op.food !== (req.food ?? 'any')) {
          req.food = op.food;
          changes.push(op.food === 'veg' ? 'Food: vegetarian' : 'Food: any');
        }
        if ((op.pace === 'relaxed' || op.pace === 'packed') && op.pace !== (req.pace ?? 'relaxed')) {
          req.pace = op.pace;
          changes.push(op.pace === 'packed' ? 'Pace: packed days' : 'Pace: relaxed');
        }
        break;
      }
      case 'set_travel': {
        const mode = modeOf(op.mode);
        if (!mode) {
          problems.push(`unknown way to travel ${op.mode}`);
          break;
        }
        if (moving) {
          if (!ways.includes(mode)) ways.push(mode);
          break;
        }
        const which = op.which === 'there' || op.which === 'back' ? [op.which] : ['there', 'back'];
        for (const w of which as ('there' | 'back')[]) {
          const list = w === 'there' ? (plan.getting_there ?? []) : (plan.getting_back ?? []);
          // The planner lists the better options first, so the first one of that mode is the pick.
          const i = list.findIndex((o) => o.mode === mode);
          if (i < 0) needMore.push({ which: w, mode });
          else choose(w === 'there' ? 'T' : 'B', i);
        }
        if (JSON.stringify(req.modes ?? []) !== JSON.stringify([mode])) {
          req.modes = [mode];
          if (!needMore.length && !changes.some((c) => /^Getting (there|back)/.test(c))) changes.push(`Travel: by ${MODE_WORD[mode]}`);
        }
        break;
      }
      case 'set_stay_filters': {
        const f: Record<string, unknown> = { ...(req.stay_filters ?? {}) };
        const said: string[] = [];
        if (op.max_price_per_night !== undefined) {
          const n = Math.round(Number(op.max_price_per_night));
          if (n >= 300) {
            f.max_price = n;
            said.push(`under ${inr(n)} a night`);
          } else if (n === 0) {
            delete f.max_price;
            said.push('any price');
          }
        }
        if (typeof op.breakfast === 'boolean') {
          f.breakfast = op.breakfast;
          said.push(op.breakfast ? 'breakfast included' : 'breakfast not needed');
        }
        if (typeof op.free_cancellation === 'boolean') {
          f.free_cancel = op.free_cancellation;
          said.push(op.free_cancellation ? 'free cancellation' : 'any cancellation');
        }
        if (['top', 'price', 'rating'].includes(String(op.sort))) {
          f.sort = op.sort;
          said.push(op.sort === 'price' ? 'cheapest first' : op.sort === 'rating' ? 'best rated first' : 'top picks first');
        }
        if (!said.length || JSON.stringify(f) === JSON.stringify(req.stay_filters ?? {})) break;
        req.stay_filters = f;
        changes.push(`Stay filters: ${said.join(', ')}`);
        break;
      }
      case 'change_place': {
        const dest = str(op.destination, 80);
        const from = str(op.start_city, 60);
        if (!dest && !from) {
          problems.push('change_place needs a destination or a starting city');
          break;
        }
        replan = {
          destination: dest || undefined,
          start_city: from || undefined,
        };
        break;
      }
      case 'choose_option': {
        const ref = String(op.option ?? '')
          .trim()
          .toUpperCase();
        const kind = ref[0];
        if (!['T', 'B', 'S'].includes(kind) || !choose(kind as 'T' | 'B' | 'S', refIndex(kind, ref))) problems.push(`no option ${op.option}`);
        break;
      }
      case 'set_booking': {
        const b = state.bookings[refIndex('K', op.booking)];
        const status = op.status === 'booked' ? 'booked' : op.status === 'not_needed' ? 'not_needed' : op.status === 'to_book' ? 'to_book' : null;
        if (!b || !status) {
          problems.push(`couldn't update booking ${op.booking}`);
          break;
        }
        const old = oldPlace(b);
        if (old) {
          if (status !== 'not_needed' || old.cancelled) break;
          b.details = { ...b.details, old: { ...old, cancelled: true } };
          changes.push(`${b.title.replace(' · ', ': ')}, booked ${old.label}: cancelled`);
          break;
        }
        if (b.status === status) break;
        if (b.status === 'booked') {
          confirm(`${b.title.split(' · ')[0]} is marked booked`);
          b.amount = null;
          b.paid_by = null;
        }
        b.status = status;
        b.status_source = status === 'booked' ? 'marked in chat' : null;
        if (status === 'booked') b.details = { ...b.details, booked_by: me };
        changes.push(`${b.title}: ${status === 'booked' ? 'booked' : status === 'not_needed' ? 'not needed' : 'to book'}`);
        break;
      }
      case 'add_expense': {
        const amount = Math.round(Number(op.amount) * 100) / 100;
        const payer = memberRef(op.paid_by) ?? me;
        const people = (op.split_with ?? []).map(memberRef).filter((x): x is string => !!x);
        const among = people.length ? [...new Set(people)] : members.map((m) => m.user_id);
        if (!(amount > 0 && amount < 10_000_000) || !op.title) {
          problems.push('an expense needs a title and an amount');
          break;
        }
        if (payer !== me) memberSafe = false;
        const category = ['food', 'travel', 'stay', 'activity', 'other'].includes(String(op.category)) ? String(op.category) : 'other';
        state.addExpenses.push({
          title: str(op.title, 120),
          category,
          amount,
          paid_by: payer,
          split: equalSplit(amount, among, payer),
        });
        const payerName = members.find((m) => m.user_id === payer)?.name ?? 'someone';
        changes.push(`Expense: ${str(op.title, 60)} ${inr(amount)} paid by ${payer === me ? 'you' : payerName}${among.length > 1 ? `, split ${among.length} ways` : ''}`);
        break;
      }
      case 'remove_expense': {
        const ref = start.expenses[refIndex('E', op.expense)];
        const e = ref && state.expenses.find((x) => x.id === ref.id);
        if (!e) {
          problems.push(`no expense ${op.expense}`);
          break;
        }
        confirm('it deletes an expense');
        state.removeExpenses.push(e);
        state.expenses = state.expenses.filter((x) => x !== e);
        changes.push(`Removed expense ${e.title} ${inr(e.amount)}`);
        break;
      }
      default:
        problems.push(`unknown change ${String((op as Op).op)}`);
    }
  }
  if (ways.length && JSON.stringify(req.modes ?? []) !== JSON.stringify(ways)) {
    req.modes = ways;
    changes.push(`Travel: by ${ways.map((m) => MODE_WORD[m]).join(' and ')}`);
  }
  // Nothing to do and nothing wrong: the trip already is the way they asked.
  if (!changes.length && !problems.length && !needMore.length && !replan) unchanged = Math.max(unchanged, ops.length);
  return {
    state,
    changes,
    big,
    why,
    memberSafe: memberSafe && changes.length > 0,
    problems,
    unchanged,
    needMore,
    replan,
  };
}
