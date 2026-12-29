// What kind of ride an option stands for. The AI knows what usually runs on a route, not which bus runs on your date, so
// a company's name next to a departure time would be made up. The same rules as the app (src/lib/ways.ts); the test in
// supabase/tests/trip-ai/kinds_test.ts checks that both say the same.
type Ride = { mode?: string; title?: string; depart?: string };

function itemMinutes(t?: string | null): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h * 60 + min;
}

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
export function kindOfRide(o: Ride): string {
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

/** What to call a way to travel: a real train by its name, anything else by its kind. */
export const rideName = (o: Ride & { rail?: unknown }): string => (o.rail ? (o.title ?? 'Train') : kindOfRide(o));
