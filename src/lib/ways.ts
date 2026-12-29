// Ways to travel, said honestly. The AI knows what usually runs on a route: the kinds of bus, roughly when they leave,
// how long they take and what they cost. It doesn't know which bus runs on your date, so an operator's name with a
// departure time next to it would be made up. Those guesses are folded here into the kinds of ride they stand for, with
// a usual price and time. Real trains from the timetable stay exactly as they are.
import { itemMinutes } from './today';
import type { PlanItem, TravelMode, TravelOption, TripPlan } from './types';

export type Way = {
  id: string;
  mode: TravelMode;
  /** "AC sleeper bus", "Train via Mysuru, plus a cab", or a real train's own name. */
  title: string;
  /** What it usually costs each. The same number twice when it is known. */
  low: number;
  high: number;
  /** "Leaves around 10:30 PM", "Leaves 9 to 11 PM". */
  leaves: string;
  /** "about 6 h", "6 to 7 h". */
  lasts: string;
  best: boolean;
  /** The timetable's own entry when this is a real train. */
  real: TravelOption | null;
  /** The option that stands for this way when someone picks it. */
  pick: TravelOption;
  options: TravelOption[];
};

const PLACE = '([A-Z][A-Za-z]+(?: [A-Z][a-z]+)?)';

/** ", then a 3h cab" and "and a cab" say the same as "+ 3h cab". */
const joined = (title: string) => title.replace(/\s*(?:,\s*(?:then|plus|and)?|\bthen|\bplus|\band)\s+(?:an?\s+)?((?:about\s+)?\d+(?:\.\d+)?\s*-?h(?:ours?|rs?)?\s+)?(cab|taxi|bus)\b/gi, ' + $1$2');

/** The station or airport the main ride starts or ends at, when the journey needs another ride to reach it. */
function station(title: string): string | null {
  const [head, ...rest] = title.split('+');
  const tail = rest.join('+');
  // "Nearest station from Madikeri is Hassan" and "3h cab from Madikeri" also name the town itself; that isn't the station.
  const clean = title
    .replace(/from [A-Z]\w+(?= is\b)/g, '')
    .replace(/\b(cab|bus|taxi) from [A-Z]\w+/gi, '$1')
    // A cab at the end of the journey goes to the town itself.
    .replace(/(\+.*\b(?:cab|bus|taxi)) to [A-Z]\w+/i, '$1');
  const tries: [RegExp, string][] = [
    [new RegExp(`(?:[Cc]ab|[Bb]us|[Tt]axi|KSRTC)\\s+to\\s+${PLACE}`), tail ? head : ''],
    [new RegExp(`\\bto\\s+${PLACE}`), /cab|taxi|bus/i.test(tail) ? head : ''],
    [new RegExp(`(?:[Vv]ia|[Aa]t|[Ff]rom|is|cab to|bus to)\\s+(?:[Nn]earest station\\s+)?${PLACE}`), clean],
  ];
  for (const [re, text] of tries) {
    const name = re.exec(text)?.[1].replace(/\s+(Junction|Jn|Station|Central|Road)$/, '').trim();
    if (name && !/^(Express|Passenger|Cab|Bus|Train|Junction|Station|Bengaluru|Mumbai|Delhi|Chennai|Hyderabad|Pune|Kolkata)$/.test(name)) return name;
  }
  return null;
}

const partOfDay = (mins: number | null) => (mins == null ? '' : mins < 4 * 60 ? 'Late-night' : mins < 11 * 60 ? 'Morning' : mins < 16 * 60 ? 'Afternoon' : mins < 21 * 60 ? 'Evening' : 'Late-night');

/** The kind of ride a guess stands for: "KSRTC Airavat Club Class AC Sleeper" is an AC sleeper bus. */
export function kindOfRide(o: Pick<TravelOption, 'mode' | 'title' | 'depart'>): string {
  const t = joined(o.title ?? '');
  const more = /\bcab\b|\btaxi\b/i.test(t) ? ', plus a cab' : /\bbus\b/i.test(t) ? ', plus a bus' : '';
  if (o.mode === 'bus') {
    const plain = /non[- ]?a\/?c|rajahamsa|sarige|ordinary/i.test(t);
    const cooled = !plain && /\ba\/?c\b|airavat|volvo|scania|multi[- ]?axle|diamond|flybus|club class|ambari/i.test(t);
    const bed = /sleeper|ambari/i.test(t);
    const seat = /seater|airavat|volvo|rajahamsa|flybus|diamond/i.test(t);
    const word = bed ? 'sleeper bus' : seat || plain || cooled ? 'seater bus' : 'bus';
    const s = `${plain ? 'Non-AC ' : cooled ? 'AC ' : ''}${word}`;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  if (o.mode === 'train') {
    const via = station(t);
    return `${via ? `Train via ${via}` : 'Train'}${more}`;
  }
  if (o.mode === 'flight') {
    const part = partOfDay(itemMinutes(o.depart));
    const last = /\+.*(cab|taxi)|(cab|taxi).*\+/i.test(t) ? ', plus a cab' : more && /\+/.test(t) ? more : '';
    return `${part ? `${part} flight` : 'Flight'}${last}`;
  }
  const own = /self|drive\b|own car|rent/i.test(t) && !/^(private )?(cab|taxi)/i.test(t);
  if (o.mode === 'cab' || !own) return 'Outstation cab';
  return /rent/i.test(t) ? 'Rented car, you drive' : 'Your own car';
}

/** "6h 15m", "1 day 4 hr" as minutes. */
export function lengthOf(t?: string | null): number | null {
  const s = (t ?? '').toLowerCase();
  const n = Number(/(\d+)\s*d/.exec(s)?.[1] ?? 0) * 1440 + Number(/(\d+(?:\.\d+)?)\s*h/.exec(s)?.[1] ?? 0) * 60 + Number(/(\d+)\s*m(?!o)/.exec(s)?.[1] ?? 0);
  return n > 0 ? Math.round(n) : null;
}

const half = (h: number) => (Math.round(h * 2) / 2).toString().replace('.5', '½');
/** 375 → "6½ h"; under two hours it says minutes. */
const hours = (m: number) => (m < 120 ? `${Math.round(m / 10) * 10} min` : `${half(m / 60)} h`);

function lastsText(list: TravelOption[]): string {
  const m = list.map((o) => lengthOf(o.duration)).filter((x): x is number => x != null);
  if (!m.length) return '';
  const [a, b] = [hours(Math.min(...m)), hours(Math.max(...m))];
  return a === b || Math.max(...m) - Math.min(...m) < 40 ? `about ${b}` : `${a.replace(/ (h|min)$/, b.endsWith(a.slice(a.lastIndexOf(' '))) ? '' : ' $1')} to ${b}`;
}

/** 1350 → "10:30 PM", 1320 → "10 PM". */
const clock = (m: number) => {
  const v = ((m % 1440) + 1440) % 1440;
  const h = Math.floor(v / 60);
  return `${h % 12 || 12}${v % 60 ? `:${String(v % 60).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

function leavesText(list: TravelOption[]): string {
  // After midnight belongs to the same night as eleven in the evening.
  const raw = list.map((o) => itemMinutes(o.depart)).filter((x): x is number => x != null);
  if (!raw.length) return '';
  const late = raw.some((m) => m >= 18 * 60);
  const m = raw.map((x) => (late && x < 4 * 60 ? x + 1440 : x));
  const lo = Math.round(Math.min(...m) / 30) * 30;
  const hi = Math.round(Math.max(...m) / 30) * 30;
  if (hi - lo > 7 * 60) return 'Leaves through the day';
  if (hi - lo < 30) return `Leaves around ${clock(lo)}`;
  const [a, b] = [clock(lo), clock(hi)];
  return `Leaves ${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`;
}

const round = (n: number, up: boolean) => {
  const step = n < 1000 ? 50 : 100;
  return (up ? Math.ceil(n / step) : Math.floor(n / step)) * step;
};

/** The usual price each. One guess gets some room on both sides; several show how far apart they are. */
function priceOf(list: TravelOption[]): [number, number] {
  const set = list.find((o) => o.price_low && o.price_high);
  if (set) return [set.price_low!, set.price_high!];
  const p = list.map((o) => Number(o.price_per_person) || 0).filter((x) => x > 0);
  if (!p.length) return [0, 0];
  let [lo, hi] = [Math.min(...p), Math.max(...p)];
  if (hi - lo < hi * 0.2) [lo, hi] = [lo * 0.9, hi * 1.15];
  return [round(lo, false), round(hi, true)];
}

/** What to show for a leg: one line for each kind of ride, real trains one by one, in the order they came. */
export function waysOf(list?: TravelOption[] | null): Way[] {
  const out: Way[] = [];
  for (const o of list ?? []) {
    if (o.rail) {
      out.push({ id: `rail:${o.rail.train_number}:${o.depart}`, mode: o.mode, title: o.title, low: o.price_per_person, high: o.price_per_person, leaves: '', lasts: '', best: !!o.best, real: o, pick: o, options: [o] });
      continue;
    }
    const title = kindOfRide(o);
    const same = out.find((w) => !w.real && w.mode === o.mode && w.title === title);
    if (same) same.options.push(o);
    else out.push({ id: `${o.mode}:${title}`, mode: o.mode, title, low: 0, high: 0, leaves: '', lasts: '', best: false, real: null, pick: o, options: [o] });
  }
  for (const w of out) {
    if (w.real) continue;
    w.best = w.options.some((o) => o.best);
    // The plan's own pick stands for the kind; otherwise the one in the middle.
    const mid = [...w.options].sort((a, b) => a.price_per_person - b.price_per_person)[Math.floor((w.options.length - 1) / 2)];
    w.pick = w.options.find((o) => o.best) ?? mid;
    [w.low, w.high] = priceOf(w.options);
    w.leaves = leavesText(w.options);
    w.lasts = lastsText(w.options);
  }
  return out;
}

/** "₹900–1,300", or one number when it is known. */
export function priceText(w: Pick<Way, 'low' | 'high'>): string {
  const n = (x: number) => x.toLocaleString('en-IN');
  if (!w.high) return '';
  return w.low === w.high ? `₹${n(w.low)}` : `₹${n(w.low)}–${n(w.high)}`;
}

/** A booking's title with the kind of ride in place of a guessed operator: "Getting there · AC sleeper bus". */
export function plainRide(title: string, o?: Pick<TravelOption, 'mode' | 'title' | 'depart'> & { rail?: unknown } | null): string {
  const cut = title.indexOf(' · ');
  if (cut < 0 || !o || o.rail) return title;
  return `${title.slice(0, cut)} · ${kindOfRide(o)}`;
}

// Words in a ride's title that say what it is or where it goes. Anything else in a guess is a company's name.
const NOT_A_NAME =
  /^(a\/?c|non|ac|sleeper|seater|semi|bus|buses|train|express|passenger|flight|cab|taxi|car|auto|self|drive|own|private|shared|direct|overnight|night|day|morning|evening|afternoon|volvo|scania|multi|axle|multi-axle|from|to|via|the|and|plus|with|for|of|by|at|in|on|return|back|home|board|catch|take|arrive|arrival|depart|departure|leave|reach|station|stand|stop|junction|jn|airport|outstation|local|road|city|trip|journey|travel|ride|government|state)$/i;

/** Names of companies in the plan's guesses: "KSRTC", "Airavat", "VRL". */
function guessedNames(plan?: Pick<TripPlan, 'getting_there' | 'getting_back' | 'destination'> | null, places: string[] = []): string[] {
  const known = [plan?.destination ?? '', ...places].join(' ').toLowerCase();
  const out = new Set<string>();
  for (const o of [...(plan?.getting_there ?? []), ...(plan?.getting_back ?? [])]) {
    if (o.rail || (o.mode !== 'bus' && o.mode !== 'flight')) continue;
    const from = o.title.split(/\b(?:from|to|via)\b/i)[0];
    for (const w of from.match(/[A-Za-z][A-Za-z.&'-]+/g) ?? []) if (/^[A-Z]/.test(w) && !NOT_A_NAME.test(w) && !known.includes(w.toLowerCase())) out.add(w);
  }
  return [...out];
}

/** "Board KSRTC Bus" → "Board the bus": a stop named after a bus the plan only guessed at says what it is instead. */
export function stopTitle(it: PlanItem, plan?: Pick<TripPlan, 'getting_there' | 'getting_back' | 'destination'> | null, startCity?: string | null): string {
  if (it.kind !== 'travel') return it.title;
  const names = guessedNames(plan, [startCity ?? '', it.place ?? '']).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!names.length) return it.title;
  const run = new RegExp(`(\\b(?:the|a|an)\\s+)?\\b(?:(?:${names.join('|')})\\b[\\s,]*(?:(?:Travels?|Tours|Class|Air)\\b\\s*)*)+((?:(?:Non-AC|A/?C|sleeper|seater|bus|coach|flight)\\b\\s*)*)`, 'gi');
  const t = it.title.replace(run, (_, the: string | undefined, kind: string, at: number) => {
    let k = kind.trim().toLowerCase().replace(/\ba\/?c\b/g, 'AC');
    if (!/bus|coach|flight/.test(k)) k = `${k} bus`.trim();
    const verb = /\b(board|catch|take)\s*$/i.test(it.title.slice(0, at));
    return `${the ?? (verb ? 'the ' : '')}${k} `;
  });
  const out = t.replace(/\s{2,}/g, ' ').trim();
  return out.charAt(0).toUpperCase() + out.slice(1);
}
