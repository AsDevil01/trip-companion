// "For you" on Home: trip ideas picked from what you've done and looked for.
// With history: more of the kinds of trips you take and search for, places near ones you liked, and anything
// you searched for but haven't planned yet. New here: a mix of places close to your city, further across
// India, and a few abroad. Everything runs on the device from a fixed list of places; nothing is sent anywhere.
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Mode } from '@/lib/paper/kit';
import { placeAt } from '@/lib/places';
import type { TripThemeName } from '@/theme/tokens';

export type Spot = { place: string; line: string; theme: TripThemeName; length: 'weekend' | 'short' | 'week'; at: [number, number]; abroad?: string };
// No road or rail that anyone would take for a holiday.
const BY_AIR = ['Andaman', 'Ladakh'];
// The ones most people have on their list: these come first when we know nothing about someone.
const WELL_KNOWN = 'Coorg Ooty Munnar Gokarna Pondicherry Goa Andaman Alleppey Hampi Udaipur Jaipur Agra Varanasi Jaisalmer Lonavala Mahabaleshwar Rishikesh Manali Ladakh Darjeeling Shillong Bali Phuket Bangkok Singapore Dubai Maldives Vietnam'.split(' ').concat('Sri Lanka');
const known = (s: { place: string }) => WELL_KNOWN.includes(s.place);

const IN = (place: string, line: string, theme: TripThemeName, length: Spot['length'], at: [number, number]): Spot => ({ place, line, theme, length, at });
const OUT = (place: string, country: string, line: string, theme: TripThemeName, length: Spot['length'], at: [number, number]): Spot => ({ place, line, theme, length, at, abroad: country });

export const SPOTS: Spot[] = [
  IN('Coorg', 'Coffee estates and waterfalls', 'hills', 'weekend', [12.42, 75.74]),
  IN('Chikmagalur', 'Coffee hills and treks', 'hills', 'weekend', [13.32, 75.77]),
  IN('Wayanad', 'Forests, tea and caves', 'hills', 'weekend', [11.69, 76.13]),
  IN('Ooty', 'Toy train and tea gardens', 'hills', 'weekend', [11.41, 76.7]),
  IN('Kodaikanal', 'Lake town in the clouds', 'hills', 'weekend', [10.24, 77.49]),
  IN('Munnar', 'Rolling tea hills', 'hills', 'short', [10.09, 77.06]),
  IN('Gokarna', 'Quiet beaches and cliff walks', 'beach', 'weekend', [14.55, 74.32]),
  IN('Pondicherry', 'French quarter and the sea', 'beach', 'weekend', [11.94, 79.81]),
  IN('Varkala', 'Cliff-top beach cafés', 'beach', 'short', [8.73, 76.72]),
  IN('Goa', 'Beaches, cafés and old churches', 'beach', 'short', [15.5, 73.83]),
  IN('Alibaug', 'Beaches by ferry', 'beach', 'weekend', [18.64, 72.87]),
  IN('Puri', 'Beach and the Jagannath temple', 'beach', 'weekend', [19.81, 85.83]),
  IN('Andaman', 'Clear water and coral', 'beach', 'week', [11.62, 92.73]),
  IN('Alleppey', 'Houseboats on the backwaters', 'backwaters', 'short', [9.5, 76.34]),
  IN('Hampi', 'Ruins among the boulders', 'heritage', 'weekend', [15.34, 76.46]),
  IN('Mysuru', 'Palace, silk and sandalwood', 'heritage', 'weekend', [12.3, 76.64]),
  IN('Mahabalipuram', 'Shore temples by the sea', 'heritage', 'weekend', [12.62, 80.19]),
  IN('Udaipur', 'Lakes and palaces', 'heritage', 'short', [24.58, 73.71]),
  IN('Jaipur', 'Forts and bazaars', 'heritage', 'weekend', [26.91, 75.79]),
  IN('Agra', 'The Taj Mahal and Fatehpur Sikri', 'heritage', 'weekend', [27.18, 78.01]),
  IN('Varanasi', 'Ghats and the evening aarti', 'heritage', 'short', [25.32, 83.01]),
  IN('Jaisalmer', 'Golden fort and desert camps', 'desert', 'short', [26.91, 70.92]),
  IN('Lonavala', 'Hills, forts and monsoon falls', 'hills', 'weekend', [18.75, 73.41]),
  IN('Mahabaleshwar', 'Strawberries and viewpoints', 'hills', 'weekend', [17.92, 73.66]),
  IN('Igatpuri', 'Valleys and lakes', 'hills', 'weekend', [19.7, 73.56]),
  IN('Rishikesh', 'River, cafés and rafting', 'hills', 'weekend', [30.09, 78.27]),
  IN('Mussoorie', 'Hill station walks', 'hills', 'weekend', [30.46, 78.07]),
  IN('Shimla', 'Colonial hill town', 'hills', 'short', [31.1, 77.17]),
  IN('Manali', 'Snow and mountains', 'snow', 'short', [32.24, 77.19]),
  IN('Ladakh', 'High passes and blue lakes', 'snow', 'week', [34.15, 77.58]),
  IN('Gangtok', 'Monasteries and mountain views', 'snow', 'short', [27.33, 88.61]),
  IN('Darjeeling', 'Tea and Kanchenjunga sunrises', 'hills', 'short', [27.04, 88.26]),
  IN('Shillong', 'Waterfalls and living root bridges', 'hills', 'short', [25.58, 91.89]),
  IN('Araku Valley', 'Coffee and hills', 'hills', 'short', [18.33, 82.87]),
  IN('Yercaud', 'Hills and lakes', 'hills', 'weekend', [11.78, 78.21]),
  IN('Shantiniketan', 'Art and Baul music', 'heritage', 'weekend', [23.68, 87.68]),
  OUT('Bali', 'Indonesia', 'Rice terraces, temples and surf', 'beach', 'week', [-8.34, 115.09]),
  OUT('Phuket', 'Thailand', 'Islands and night markets', 'beach', 'week', [7.88, 98.39]),
  OUT('Bangkok', 'Thailand', 'Street food and temples', 'city', 'short', [13.76, 100.5]),
  OUT('Singapore', 'Singapore', 'Gardens, hawker food and the skyline', 'city', 'short', [1.35, 103.82]),
  OUT('Dubai', 'UAE', 'Desert dunes and the skyline', 'desert', 'short', [25.2, 55.27]),
  OUT('Sri Lanka', 'Sri Lanka', 'Tea country, forts and beaches', 'beach', 'week', [7.29, 80.63]),
  OUT('Maldives', 'Maldives', 'Water villas and reefs', 'beach', 'short', [3.2, 73.22]),
  OUT('Kathmandu and Pokhara', 'Nepal', 'Temples and Himalayan lakes', 'snow', 'week', [27.71, 85.32]),
  OUT('Bhutan', 'Bhutan', 'Monasteries in the mountains', 'heritage', 'week', [27.47, 89.64]),
  OUT('Vietnam', 'Vietnam', 'Old towns and Ha Long Bay', 'heritage', 'week', [21.03, 105.85]),
  OUT('Almaty', 'Kazakhstan', 'Snowy peaks by the city', 'snow', 'short', [43.24, 76.89]),
  OUT('Langkawi', 'Malaysia', 'Rainforest islands', 'beach', 'short', [6.35, 99.8]),
];

export function km(a: [number, number], b: [number, number]) {
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b[0] - a[0]);
  const dLon = toR(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[0])) * Math.cos(toR(b[0])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** How far a place is from your city, and the usual way there. */
export function way(city: string, spot: { place: string; at: [number, number]; abroad?: string }): { km: number; mode: Mode; text: string } {
  const home = placeAt(city) ?? [12.97, 77.59];
  const line = km(home, spot.at);
  const round = (d: number) => (d < 100 ? Math.max(10, Math.round(d / 10) * 10) : Math.round(d / 50) * 50);
  // Roads wind: about 1.3 times the straight line, so the number matches what Maps will say.
  // From Kolkata to the hills of Meghalaya the road goes all the way round Bangladesh.
  const winding = spot.place === 'Shillong' && home[1] > 85 ? 2.2 : 1.3;
  const road = round(line * winding);
  const fly = !!spot.abroad || BY_AIR.includes(spot.place) || road > 1500;
  const n = fly ? round(line) : road;
  const mode: Mode = fly ? 'flight' : n > 750 ? 'train' : n > 350 ? 'bus' : 'car';
  const far = n.toLocaleString('en-IN');
  const text = mode === 'flight' ? `About ${far} km, by air` : mode === 'train' ? `About ${far} km, by train or a short flight` : mode === 'bus' ? `About ${far} km, an overnight bus` : n < 100 ? `About ${far} km away` : `About ${far} km by road`;
  return { km: n, mode, text };
}

// ---- what you've looked for, kept on this device ----
export type Interest = { kind: 'search' | 'view'; text: string; theme?: TripThemeName | null; t: number };
const KEY = 'tc.interest';

export async function interests(): Promise<Interest[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as Interest[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function remember(i: Omit<Interest, 't'>): Promise<void> {
  const text = i.text.trim().slice(0, 140);
  if (!text) return;
  const list = (await interests()).filter((x) => !(x.kind === i.kind && x.text.toLowerCase() === text.toLowerCase()));
  list.unshift({ ...i, text, t: Date.now() });
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
  } catch {}
}

export async function forget(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {}
}

// ---- picking ----
export type Choice = {
  spot: Spot;
  /** Why it was picked, when it's about you: "Because you went to Goa". */
  why?: string;
};
export type ForYou = { title: string; picks: Choice[]; personal: boolean };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, ' ').trim();
const named = (spot: Spot, text: string) => {
  const t = ` ${norm(text)} `;
  return spot.place
    .split(/ and |,/)
    .map((p) => norm(p))
    .some((p) => p && t.includes(` ${p} `));
};
const short = (s: string) => (s.length > 26 ? `${s.slice(0, 24).trim()}…` : s);
/** The same list, starting one further along each day, so everything in it gets its turn at the front. */
const turn = <X,>(list: X[], dayNo: number): X[] => {
  const from = list.length ? dayNo % list.length : 0;
  return [...list.slice(from), ...list.slice(0, from)];
};
type TripLike = { destination?: string | null; title?: string | null; theme?: string | null; end_date?: string | null };

export function forYou(city: string, trips: TripLike[], seen: Interest[], dayNo = 0): ForYou {
  const home = placeAt(city) ?? [12.97, 77.59];
  const dist = (s: Spot) => km(home, s.at);
  const isHome = (s: Spot) => dist(s) < 40;
  const done = trips.map((t) => t.destination ?? t.title ?? '').filter(Boolean);
  const been = (s: Spot) => done.some((d) => named(s, d));
  const pool = SPOTS.filter((s) => !isHome(s) && !been(s));

  const searches = seen.filter((x) => x.kind === 'search');
  const personal = done.length > 0 || seen.length > 0;

  if (!personal) {
    // Well-known places first, starting somewhere new each day.
    const order = (list: Spot[]) => {
      const byKm = list.sort((a, b) => dist(a) - dist(b));
      return [...turn(byKm.filter(known), dayNo), ...byKm.filter((s) => !known(s))];
    };
    const nearby = order(pool.filter((s) => !s.abroad && dist(s) <= 450));
    const india = order(pool.filter((s) => !s.abroad && dist(s) > 450));
    const abroad = order(pool.filter((s) => s.abroad));
    // Vary the kinds of trip within each group.
    const vary = (list: Spot[], n: number) => {
      const out: Spot[] = [];
      for (const s of list) if (out.length < n && !out.some((o) => o.theme === s.theme)) out.push(s);
      for (const s of list) if (out.length < n && !out.includes(s)) out.push(s);
      return out;
    };
    const a = vary(nearby, 3);
    const b = vary(india, 3);
    const c = vary(abroad, 3);
    const picks: Choice[] = [];
    // One close by, one across India, one abroad, and round again.
    for (let i = 0; i < 3; i++) for (const spot of [a[i], b[i], c[i]]) if (spot) picks.push({ spot });
    return { title: 'Ideas', picks, personal: false };
  }

  // What kinds of trip you lean towards: trips count most, then searches, then places you opened.
  const lean: Record<string, number> = {};
  const add = (theme: string | null | undefined, w: number) => {
    if (theme && theme !== 'plain') lean[theme] = (lean[theme] ?? 0) + w;
  };
  trips.forEach((t) => add(t.theme, 3));
  seen.forEach((x) => add(x.theme, x.kind === 'search' ? 2 : 1));
  const liked = SPOTS.filter((s) => done.some((d) => named(s, d)) || seen.some((x) => named(s, x.text)));

  const picks: Choice[] = [];
  const used = new Set<string>();
  const put = (spot: Spot, why?: string) => {
    if (used.has(spot.place) || picks.length >= 9) return;
    used.add(spot.place);
    picks.push({ spot, why });
  };
  // 1. Places you searched for but haven't planned yet.
  for (const x of searches) for (const s of pool) if (named(s, x.text)) put(s, 'You searched for this');
  // 2. More of what you like: the best matches, a different one first each day.
  const scored = pool
    .map((s) => {
      const near = liked.filter((l) => l.place !== s.place && km(l.at, s.at) < 320);
      const score = (lean[s.theme] ?? 0) + near.length * 1.5 - dist(s) / 4000;
      return { s, score, near };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  for (const { s, near } of turn(scored.slice(0, 9), dayNo)) {
    const trip = trips.find((t) => t.theme === s.theme && (t.destination || t.title));
    const search = searches.find((x) => x.theme === s.theme);
    // Only a trip that is over was "went to"; one still ahead or under way is one you're planning.
    const today = new Date().toISOString().slice(0, 10);
    const over = !!trip?.end_date && trip.end_date < today;
    put(s, trip ? `${over ? 'Because you went to' : 'Like your trip to'} ${short(trip.destination ?? trip.title ?? '')}` : near[0] ? `Near ${near[0].place}, which you liked` : search ? `Like your search “${short(search.text)}”` : 'Your kind of trip');
    if (picks.length >= 6) break;
  }
  // 3. Keep it varied: one close by and one abroad.
  const close = pool.filter((s) => !s.abroad && !used.has(s.place)).sort((a, b) => dist(a) - dist(b));
  if (close.length) put(turn(close.slice(0, 4), dayNo)[0]);
  const away = pool.filter((s) => s.abroad && !used.has(s.place)).sort((a, b) => (lean[b.theme] ?? 0) - (lean[a.theme] ?? 0) || dist(a) - dist(b));
  if (away.length) put(turn(away.slice(0, 4), dayNo)[0]);
  return { title: 'Picked for you', picks, personal: true };
}

export type Stop = Spot & ReturnType<typeof way>;
/**
 * Stops along the road out of your city, nearest first: a few close by, some across India, some abroad. The end of the
 * road says "Tomorrow it goes somewhere new", so the stops change with the day.
 */
export function roadFrom(city: string, skip: string[] = [], dayNo = 0, max = 12): Stop[] {
  const all = SPOTS.map((s) => ({ ...s, ...way(city, s) }))
    .filter((s) => s.km > 45 && !skip.includes(s.place))
    .sort((a, b) => a.km - b.km);
  // Spread each group out, take the next one along each day, and never three of a kind in a row.
  const spread = (list: typeof all, n: number) => {
    if (list.length <= n) return list;
    const got: typeof all = [];
    for (let i = 0; i < n; i++) {
      const from = Math.floor((i * list.length) / n);
      const to = Math.floor(((i + 1) * list.length) / n);
      const part = list.slice(from, to);
      const pool = turn([...part.filter(known), ...part.filter((s) => !known(s))], dayNo);
      got.push(pool.find((s) => !got.slice(-2).some((g) => g.theme === s.theme)) ?? pool[0]);
    }
    return got;
  };
  // By car, then bus, then train; and only once the rails end does the plane take over, so the way there never flips
  // back and forth as the distance grows.
  const near = spread(all.filter((s) => s.mode === 'car' || s.mode === 'bus'), 5);
  const rail = spread(all.filter((s) => s.mode === 'train'), 2);
  const reach = Math.max(0, ...[...near, ...rail].map((s) => s.km));
  const air = all.filter((s) => s.mode === 'flight' && s.km > reach);
  const home = spread(air.filter((s) => !s.abroad), Math.max(2, 9 - near.length - rail.length));
  const abroad = spread(air.filter((s) => s.abroad), Math.max(0, max - near.length - rail.length - home.length));
  return [...near, ...rail, ...home, ...abroad].sort((x, y) => x.km - y.km);
}
