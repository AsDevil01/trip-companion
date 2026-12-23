// Real trains from RailCore (an independent Indian Railways data service, not IRCTC). When the RAILCORE_KEY secret is
// set, each train the AI suggested is swapped for the real train on that route whose times are closest, with its
// real name, number, times and fare. Without a key, or when RailCore can't answer, the AI's options stay as they are.
// Answers are kept for 6 hours in rail_cache so the free plan's 100 requests a day go further.
import { admin } from './shared.ts';

const BASE = 'https://ir.railcore.tech/v1';
const KEEP_MS = 6 * 3600 * 1000;

export type RealTrain = {
  train_number: string;
  train_name: string;
  extended_train_name?: string;
  from_station_code: string;
  from_station_name?: string;
  to_station_code: string;
  to_station_name?: string;
  departure_time: string; // HH:mm
  arrival_time: string; // HH:mm
  duration_minutes: number;
  classes?: string[];
  train_type?: string;
};

type Fare = { train_number: string; fares: { class_code: string; fare: number }[] };

/** The key, under RAILCORE_KEY or any secret whose name has "Rail Core" in it (Abhi saved it as "Rail Core Trip API"). */
export const railKey = (): string => {
  const direct = Deno.env.get('RAILCORE_KEY');
  if (direct) return direct;
  try {
    const env = Deno.env.toObject();
    const name = Object.keys(env).find((k) => k.toUpperCase().replace(/[^A-Z]/g, '').includes('RAILCORE'));
    return name ? env[name].trim() : '';
  } catch {
    return '';
  }
};

/** One GET to RailCore, from the cache when it was asked in the last 6 hours. null when it can't answer. */
async function get<T>(path: string, params: Record<string, string>): Promise<{ data: T; at: string } | null> {
  const key = railKey();
  if (!key) return null;
  const qs = new URLSearchParams(params).toString();
  const cacheKey = `${path}?${qs}`;
  const db = admin();
  try {
    const { data: hit } = await db.from('rail_cache').select('body,fetched_at').eq('key', cacheKey).maybeSingle();
    if (hit && Date.now() - Date.parse(hit.fetched_at) < KEEP_MS) return hit.body ? { data: hit.body as T, at: hit.fetched_at } : null;
  } catch {
    // no cache, ask RailCore
  }
  let res: Response | null = null;
  // deno-lint-ignore no-explicit-any
  let body: any = null;
  // RailCore's live source is sometimes briefly down (UPSTREAM_*, not counted): one more try after a second.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      res = await fetch(`${BASE}${path}?${qs}`, { headers: { 'X-RailCore-Key': key, Accept: 'application/json' }, signal: AbortSignal.timeout(7000) });
    } catch (e) {
      console.error(`rail ${path}: ${String(e).slice(0, 120)}`);
      return null;
    }
    body = await res.json().catch(() => null);
    if (!/^UPSTREAM_/.test(String(body?.error?.code ?? '')) || attempt) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!res) return null;
  const at = new Date().toISOString();
  if (res.ok && body?.success) {
    await db.from('rail_cache').upsert({ key: cacheKey, body: body.data, fetched_at: at }).then(() => {}, () => {});
    return { data: body.data as T, at };
  }
  const code = String(body?.error?.code ?? res.status);
  console.error(`rail ${path}: ${code}`);
  // "No trains" is a real answer worth keeping; limits and outages are not.
  if (code === 'NO_TRAINS_FOUND') await db.from('rail_cache').upsert({ key: cacheKey, body: null, fetched_at: at }).then(() => {}, () => {});
  return null;
}

const CODE = /^[A-Z]{2,5}$/;

/** A station code for a place: the AI's guess, else RailCore's match for the name when it is a sure one (a weak match finds the wrong town: "Hampi" gave "Champion"). */
async function station(guess: string, place: string): Promise<string | null> {
  if (CODE.test(guess)) return guess;
  const q = place.split(',')[0].trim().slice(0, 60);
  if (!q) return null;
  const r = await get<{ results: { station_code: string; is_major?: boolean; confidence?: number }[] }>('/stations/search', { q, limit: '5' });
  const list = (r?.data.results ?? []).filter((s) => (s.confidence ?? 1) >= 0.9);
  return (list.find((s) => s.is_major) ?? list[0])?.station_code ?? null;
}

const toMin = (hhmm: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
/** "10:45 PM" or "22:45" to minutes after midnight. */
const clock = (t?: string) => {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(t ?? '');
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (!m[3]) return h * 60 + min;
  return (h % 12) * 60 + (m[3].toLowerCase() === 'pm' ? 720 : 0) + min;
};
export const twelve = (hhmm: string) => {
  const v = toMin(hhmm);
  if (v == null) return hhmm;
  const h = Math.floor(v / 60);
  return `${h % 12 || 12}:${String(v % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export const span = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}`;
// Chart names come in capitals ("NAVJEEVAN SF EXP"); a catalog name ("Vasco da Gama Express") is kept as written.
const nice = (s: string) =>
  s !== s.toUpperCase() ? s : s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bSf\b/g, 'SF').replace(/\bExp\b/g, 'Express');

/** The class the plan prices: 3AC when the train has it, then Sleeper, then Chair Car, then whatever it has. */
const CLASS_ORDER = ['3A', 'SL', 'CC', '3E', '2A', '2S', 'EC', '1A'];
const CLASS_NAME: Record<string, string> = { '3A': '3AC', SL: 'Sleeper', CC: 'Chair Car', '3E': '3AC Economy', '2A': '2AC', '2S': 'Second Sitting', EC: 'Executive Chair Car', '1A': 'First AC' };

// deno-lint-ignore no-explicit-any
type Option = Record<string, any>;

/** How many trains a leg lists: the AI's, matched to real ones, then more real trains up to this many. */
const MAX_TRAINS = 4;

/** Days ahead RailCore can answer for: Indian Railways opens bookings 60 days ahead, and asks for later dates fail. */
const WINDOW_DAYS = 55;

/**
 * The date to look a train up on: the trip's own date, or, past the booking window, the same weekday in an earlier
 * week inside it, since trains run on a weekly pattern. Such a train carries `ahead`, so the app can say so.
 */
function lookupDate(date: string): { on: string; ahead: boolean } {
  const day = 86_400_000;
  const today = Date.parse(new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10));
  let t = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(t) || t - today <= WINDOW_DAYS * day) return { on: date, ahead: false };
  while (t - today > WINDOW_DAYS * day) t -= 7 * day;
  return { on: new Date(t).toISOString().slice(0, 10), ahead: true };
}

async function realLeg(from: string, to: string, tripDate: string, aiTrains: Option[]): Promise<Option[] | null> {
  const { on: date, ahead } = lookupDate(tripDate);
  const route = await get<{ trains: RealTrain[] }>('/routes/trains', { from, to, date, quota: 'GN', match: 'city', trains: 'all' });
  const trains = (route?.data.trains ?? []).filter((t) => (t.classes ?? []).some((c) => c !== 'GS'));
  if (!trains.length) return null;
  const fares = await get<{ trains: Fare[] }>('/fares/search', { from, to, date, quota: 'GN' });
  const checked = (fares ?? route)!.at;
  const build = (ai: Option, pick: RealTrain): Option => {
    const f = fares?.data.trains.find((x) => x.train_number === pick.train_number)?.fares ?? [];
    const cls = CLASS_ORDER.find((c) => f.some((x) => x.class_code === c)) ?? CLASS_ORDER.find((c) => pick.classes?.includes(c));
    const fare = f.find((x) => x.class_code === cls)?.fare;
    const name = nice(pick.extended_train_name || pick.train_name);
    const stations = `${pick.from_station_name ?? pick.from_station_code} to ${pick.to_station_name ?? pick.to_station_code}`;
    return {
      ...ai,
      // A last leg the AI added ("+ 1h cab to Palolem") stays on the title.
      title: `${name} (${pick.train_number})${/\s\+\s.+$/.exec(String(ai.title ?? ''))?.[0] ?? ''}`.slice(0, 100),
      depart: twelve(pick.departure_time),
      arrive: twelve(pick.arrival_time),
      duration: span(pick.duration_minutes),
      price_per_person: fare ?? ai.price_per_person,
      note: `${stations}${cls ? `. ${fare ? `${CLASS_NAME[cls] ?? cls} fare` : `Has ${CLASS_NAME[cls] ?? cls}`}` : ''}. ${ahead ? 'From the current timetable; bookings open 60 days before, so check again then.' : 'Seats sell out early on holidays, so check on IRCTC before you book.'}`.slice(0, 200),
      rail: { source: 'RailCore', train_number: pick.train_number, from: pick.from_station_code, to: pick.to_station_code, class: cls ?? null, fare_real: !!fare, checked_at: checked, ahead },
    };
  };
  const used = new Set<string>();
  const matched = aiTrains.map((ai) => {
    // The real train whose departure is nearest the AI's, so the day plan around it still fits.
    const want = clock(ai.depart);
    const pick = trains
      .filter((t) => !used.has(t.train_number))
      .map((t) => {
        const d = toMin(t.departure_time) ?? 0;
        const diff = want == null ? 0 : Math.min(Math.abs(d - want), 1440 - Math.abs(d - want));
        return { t, score: diff + t.duration_minutes / 4 };
      })
      .sort((a, b) => a.score - b.score)[0]?.t;
    if (!pick) return ai;
    used.add(pick.train_number);
    return build(ai, pick);
  });
  // The other real trains on the route, quickest first, so people see the real choice and not only the AI's picks.
  const base = { ...aiTrains[0], best: false, note: undefined, depart_date: tripDate };
  const more = trains
    .filter((t) => !used.has(t.train_number))
    .sort((a, b) => a.duration_minutes - b.duration_minutes)
    .slice(0, Math.max(0, MAX_TRAINS - matched.filter((o) => o.rail).length))
    .map((t) => build({ ...base, title: '' }, t));
  return [...matched, ...more];
}

/**
 * Swaps the AI's trains for real ones in both directions. Each leg costs at most two RailCore requests (route and
 * fares), plus one station search when a code is unknown. Returns how many options were swapped.
 */
export async function useRealTrains(clean: Option, startCity: string, codes: { from?: string; to?: string }): Promise<number> {
  if (!railKey()) {
    console.log('rail: no RailCore key set');
    return 0;
  }
  const there = (clean.getting_there as Option[]).filter((o) => o.mode === 'train');
  const back = (clean.getting_back as Option[]).filter((o) => o.mode === 'train');
  if (!there.length && !back.length) return 0;
  const dateOf = (list: Option[], fallback: string) => list.find((o) => o.best)?.depart_date ?? list[0]?.depart_date ?? fallback;
  const legs = async (from: string | null, to: string | null) =>
    !from || !to || from === to
      ? [null, null]
      : await Promise.all([
          there.length ? realLeg(from, to, dateOf(there, clean.start_date), there) : Promise.resolve(null),
          back.length ? realLeg(to, from, dateOf(back, clean.end_date), back) : Promise.resolve(null),
        ]);
  const dest = String(clean.destination ?? '');
  let [goReal, backReal] = await legs(await station(String(codes.from ?? '').toUpperCase(), startCity), await station(String(codes.to ?? '').toUpperCase(), dest));
  // The AI's station codes found nothing: look the stations up by name instead.
  if (!goReal && !backReal && (codes.from || codes.to)) [goReal, backReal] = await legs(await station('', startCity), await station('', dest));
  let n = 0;
  const swap = (list: Option[], mine: Option[], real: Option[] | null) => {
    if (!real) return list;
    // With the real timetable in hand, a train the AI named that has no real match is dropped, and the other real
    // trains follow the last of the AI's trains.
    const extra = real.slice(mine.length).filter((o) => o.rail);
    n += extra.length;
    const last = list.lastIndexOf(mine[mine.length - 1]);
    return list
      .flatMap((o, j) => {
        const i = mine.indexOf(o);
        const here = i < 0 ? [o] : real[i]?.rail ? (n++, [real[i]]) : [];
        return j === last ? [...here, ...extra] : here;
      });
  };
  const hadBest = (list: Option[]) => list.some((o) => o.best);
  const keepBest = (before: Option[], after: Option[]) => {
    // The AI's pick was a train that turned out not to exist: the first real train takes its place.
    if (hadBest(before) && !hadBest(after) && after.length) (after.find((o) => o.rail) ?? after[0]).best = true;
    return after;
  };
  clean.getting_there = keepBest(clean.getting_there, swap(clean.getting_there, there, goReal));
  clean.getting_back = keepBest(clean.getting_back, swap(clean.getting_back, back, backReal));
  return n;
}
