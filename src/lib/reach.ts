// How far a few days off and a budget can take you. For each place: how long it's worth staying, what a day and a simple
// room usually cost, which months are good, and how far the nearest station and airport are. From that and the distance
// to your city it works out the ways there that leave enough time, and what the trip usually costs each.
// Rough on purpose, and the same everywhere: the app shows these as "about". No imports, because the server uses this
// file too (supabase/functions/fit/reach.ts is a copy; supabase/tests/fit checks that they match).

export type Theme = 'hills' | 'beach' | 'backwaters' | 'desert' | 'snow' | 'heritage' | 'city';
export type Way = 'drive' | 'bus' | 'train' | 'flight';
export type Place = {
  place: string;
  state: string;
  line: string;
  at: [number, number];
  theme: Theme;
  tags: string[];
  /** Days there that make the journey worth it. */
  need: number;
  /** Food, local travel and entries for one person for a day, and a simple room for two for a night, in rupees. */
  day: number;
  room: number;
  /** January to December: 2 a good month, 1 fine, 0 better not. */
  months: string;
  /** Hours by road from the nearest useful station and airport. Null where there is none. */
  rail: number | null;
  air: number | null;
  abroad?: string;
  /** Visa and entry fees each. */
  papers?: number;
};

type Row = [string, string, string, number, number, Theme, string, number, number, number, string, number | null, number | null];
const HOT = '222100111222'; // the plains: April to June is too hot
const rows: Row[] = [
  // place, state, line, lat, lon, theme, tags, days, ₹ a day, ₹ a room, months, station, airport
  ['Coorg', 'Karnataka', 'Coffee estates and waterfalls', 12.42, 75.74, 'hills', 'coffee waterfalls quiet', 1.5, 900, 2400, '222111112222', 3, 3],
  ['Chikmagalur', 'Karnataka', 'Coffee hills and treks', 13.32, 75.77, 'hills', 'coffee trek quiet', 1.5, 900, 2200, '222111112222', 1, 3.5],
  ['Wayanad', 'Kerala', 'Forests, tea and caves', 11.69, 76.13, 'hills', 'forest trek quiet', 1.5, 900, 2200, '222111001222', 3, 3],
  ['Ooty', 'Tamil Nadu', 'Toy train and tea gardens', 11.41, 76.7, 'hills', 'tea cool crowded', 1.5, 900, 2200, '222221111212', 3, 3],
  ['Kodaikanal', 'Tamil Nadu', 'Lake town in the clouds', 10.24, 77.49, 'hills', 'lake cool quiet', 1.5, 900, 2000, '222221111112', 2.5, 3.5],
  ['Munnar', 'Kerala', 'Rolling tea hills', 10.09, 77.06, 'hills', 'tea quiet cool', 2, 1000, 2200, '222210001222', 4, 4],
  ['Yercaud', 'Tamil Nadu', 'Coffee, a lake and quiet views', 11.78, 78.21, 'hills', 'coffee quiet', 1, 800, 1800, '222221111212', 1, 4],
  ['Gokarna', 'Karnataka', 'Quiet beaches and cliff walks', 14.55, 74.32, 'beach', 'beach trek quiet temple', 1.5, 800, 1800, '222110001222', 0.5, 4],
  ['Pondicherry', 'Puducherry', 'French quarter and the sea', 11.94, 79.81, 'beach', 'cafes beach heritage', 1.5, 1000, 2200, '222111111112', 1, 3],
  ['Varkala', 'Kerala', 'Cliff-top beach cafés', 8.73, 76.72, 'beach', 'beach cafes quiet', 2, 900, 1800, '222110011122', 0.3, 1.2],
  ['Goa', 'Goa', 'Beaches, cafés and old churches', 15.5, 73.83, 'beach', 'beach party cafes crowded', 2, 1400, 2500, '222111111222', 1, 1],
  ['Alleppey', 'Kerala', 'Houseboats on the backwaters', 9.5, 76.34, 'backwaters', 'boats quiet', 1.5, 1100, 2400, '222111121222', 0.3, 2],
  ['Kanyakumari', 'Tamil Nadu', 'Where three seas meet', 8.08, 77.54, 'beach', 'temple sunrise', 1, 800, 1600, '221111111112', 0.2, 2.5],
  ['Hampi', 'Karnataka', 'Ruins among the boulders', 15.34, 76.46, 'heritage', 'ruins quiet', 1.5, 800, 1600, '221001111222', 0.4, 3.5],
  ['Mysuru', 'Karnataka', 'Palace, silk and sandalwood', 12.3, 76.64, 'heritage', 'palace family', 1, 800, 1800, '221111111222', 0.2, 3.5],
  ['Mahabalipuram', 'Tamil Nadu', 'Shore temples by the sea', 12.62, 80.19, 'heritage', 'beach ruins', 1, 900, 2200, '222111111112', 0.8, 1.3],
  ['Madurai', 'Tamil Nadu', 'The Meenakshi temple and street food', 9.93, 78.12, 'heritage', 'temple food', 1, 800, 1600, '221111111112', 0.2, 0.5],
  ['Rameswaram', 'Tamil Nadu', 'The long bridge and the temple by the sea', 9.29, 79.31, 'heritage', 'temple beach', 1, 800, 1600, '221111111112', 0.2, 3],
  ['Tirupati', 'Andhra Pradesh', 'The hill temple of Tirumala', 13.63, 79.42, 'heritage', 'temple crowded', 1, 700, 1500, '222111111112', 0.2, 0.5],
  ['Bandipur', 'Karnataka', 'Safaris in tiger country', 11.67, 76.63, 'hills', 'wildlife forest quiet', 1, 1800, 3500, '222221111222', 2, 4],
  ['Araku Valley', 'Andhra Pradesh', 'Coffee hills and a tunnel train', 18.33, 82.87, 'hills', 'coffee quiet train', 1.5, 800, 1600, '221111111222', 3, 3],
  ['Visakhapatnam', 'Andhra Pradesh', 'Beach road and hills by the sea', 17.69, 83.22, 'beach', 'beach city', 1.5, 900, 1800, '222111111122', 0.3, 0.5],
  ['Kochi', 'Kerala', 'Fishing nets, spice lanes and cafés', 9.93, 76.27, 'heritage', 'cafes heritage', 1.5, 1000, 2000, '222110011222', 0.3, 1],
  ['Hyderabad', 'Telangana', 'Biryani, Charminar and Golconda', 17.39, 78.49, 'city', 'food heritage city', 1.5, 900, 1900, HOT, 0.3, 1],
  ['Bengaluru', 'Karnataka', 'Cafés, gardens and breweries', 12.97, 77.59, 'city', 'cafes party city', 1, 1100, 2200, '222111111222', 0.4, 1.2],
  ['Chennai', 'Tamil Nadu', 'Marina, temples and filter coffee', 13.08, 80.27, 'city', 'food beach city', 1, 900, 2000, '221101111112', 0.3, 0.7],
  ['Lonavala', 'Maharashtra', 'Hills, forts and monsoon falls', 18.75, 73.41, 'hills', 'waterfalls crowded', 1, 900, 2500, '221111222222', 0.2, 1.5],
  ['Mahabaleshwar', 'Maharashtra', 'Strawberries and viewpoints', 17.92, 73.66, 'hills', 'viewpoints crowded', 1.5, 900, 2500, '222221001222', 3, 3],
  ['Igatpuri', 'Maharashtra', 'Valleys, lakes and quiet stays', 19.7, 73.56, 'hills', 'quiet waterfalls trek', 1, 800, 2500, '211111222222', 0.2, 2.5],
  ['Alibaug', 'Maharashtra', 'Beaches by ferry', 18.64, 72.87, 'beach', 'beach', 1, 1000, 2500, '222111001122', 1.5, 3],
  ['Pune', 'Maharashtra', 'Old city, forts and food', 18.52, 73.86, 'city', 'food city', 1, 900, 2000, '222111222222', 0.3, 0.6],
  ['Mumbai', 'Maharashtra', 'The sea face, street food and Bandra', 19.08, 72.88, 'city', 'food party city crowded', 1.5, 1300, 3500, '222111001222', 0.3, 0.8],
  ['Aurangabad', 'Maharashtra', 'The Ajanta and Ellora caves', 19.88, 75.34, 'heritage', 'caves ruins', 1.5, 900, 1600, '221001112222', 0.3, 0.4],
  ['Udaipur', 'Rajasthan', 'Lakes and palaces', 24.58, 73.71, 'heritage', 'palace lake romantic', 2, 1100, 2000, '222100112222', 0.3, 0.7],
  ['Jaipur', 'Rajasthan', 'Forts and bazaars', 26.91, 75.79, 'heritage', 'forts bazaars crowded', 1.5, 1000, 1800, HOT, 0.3, 0.6],
  ['Jodhpur', 'Rajasthan', 'The blue city under its fort', 26.3, 73.02, 'heritage', 'forts bazaars', 1.5, 1000, 1800, HOT, 0.3, 0.4],
  ['Jaisalmer', 'Rajasthan', 'Golden fort and desert camps', 26.91, 70.92, 'desert', 'desert forts', 2, 1200, 1900, '221000001222', 0.3, 0.5],
  ['Kutch', 'Gujarat', 'White salt desert under the moon', 23.73, 69.86, 'desert', 'desert quiet', 2, 1300, 3000, '221000000122', 1.5, 1.5],
  ['Ahmedabad', 'Gujarat', 'Old city, stepwells and food', 23.02, 72.57, 'city', 'food heritage city', 1, 900, 1800, HOT, 0.2, 0.5],
  ['Ujjain', 'Madhya Pradesh', 'Mahakal and the river ghats', 23.18, 75.78, 'heritage', 'temple', 1, 700, 1400, '222101111222', 0.2, 1.3],
  ['Khajuraho', 'Madhya Pradesh', 'Carved temples in quiet gardens', 24.85, 79.93, 'heritage', 'temple ruins quiet', 1, 900, 1600, '221000111222', 0.3, 0.3],
  ['Gwalior', 'Madhya Pradesh', 'A fort above the city', 26.22, 78.18, 'heritage', 'forts', 1, 800, 1500, '122100111221', 0.3, 0.5],
  ['Agra', 'Uttar Pradesh', 'The Taj Mahal and Fatehpur Sikri', 27.18, 78.01, 'heritage', 'forts crowded', 1, 1000, 1700, '122100111221', 0.3, 4],
  ['Mathura', 'Uttar Pradesh', 'Temples of Mathura and Vrindavan', 27.49, 77.67, 'heritage', 'temple crowded', 1, 700, 1500, '122100111221', 0.2, 3.5],
  ['Lucknow', 'Uttar Pradesh', 'Kebabs, chaat and old imambaras', 26.85, 80.95, 'city', 'food heritage city', 1.5, 900, 1800, '122100111221', 0.3, 0.6],
  ['Ayodhya', 'Uttar Pradesh', 'The Ram temple and the Sarayu', 26.8, 82.2, 'heritage', 'temple crowded', 1, 700, 1700, '122100111221', 0.2, 0.4],
  ['Varanasi', 'Uttar Pradesh', 'Ghats and the evening aarti', 25.32, 83.01, 'heritage', 'temple river food', 1.5, 800, 1700, '122100111222', 0.3, 0.9],
  ['Delhi', 'Delhi', 'Monuments, markets and food', 28.61, 77.21, 'city', 'food heritage city crowded', 1.5, 1100, 2200, '122100111211', 0.4, 0.8],
  ['Amritsar', 'Punjab', 'The Golden Temple and kulchas', 31.62, 74.88, 'heritage', 'temple food', 1.5, 800, 1700, '122110111222', 0.3, 0.5],
  ['Rishikesh', 'Uttarakhand', 'River, cafés and rafting', 30.09, 78.27, 'hills', 'river rafting cafes', 1.5, 900, 1800, '122221001221', 1, 1],
  ['Haridwar', 'Uttarakhand', 'Ganga aarti at Har Ki Pauri', 29.95, 78.16, 'heritage', 'temple river', 1, 700, 1500, '122221001221', 0.2, 1.2],
  ['Mussoorie', 'Uttarakhand', 'Hill station walks', 30.46, 78.07, 'hills', 'cool crowded', 1.5, 900, 2200, '112222002221', 1.3, 2],
  ['Nainital', 'Uttarakhand', 'A lake among the hills', 29.38, 79.46, 'hills', 'lake cool crowded', 1.5, 900, 2000, '112222001221', 1.3, 2.5],
  ['Shimla', 'Himachal Pradesh', 'Colonial hill town', 31.1, 77.17, 'hills', 'cool cold crowded', 2, 900, 2200, '222222001222', 3, 4],
  ['Dharamshala', 'Himachal Pradesh', 'Monasteries, cafés and Triund', 32.22, 76.32, 'hills', 'mountains cool cafes trek', 2, 900, 1700, '112222002221', 3, 0.7],
  ['Manali', 'Himachal Pradesh', 'Snow and mountains', 32.24, 77.19, 'snow', 'mountains cold adventure', 2.5, 1100, 1900, '222222001222', 8, 8],
  ['Spiti', 'Himachal Pradesh', 'High desert villages', 32.23, 78.07, 'snow', 'mountains cold roadtrip quiet', 5, 1800, 1600, '000012222100', 14, 14],
  ['Kashmir', 'Jammu and Kashmir', 'Dal Lake, meadows and snow', 34.08, 74.8, 'snow', 'mountains cold lake', 4, 1500, 2500, '221222212212', null, 0.6],
  ['Ladakh', 'Ladakh', 'High passes and blue lakes', 34.15, 77.58, 'snow', 'mountains cold roadtrip', 5.5, 2000, 2200, '000012222100', null, 0.5],
  ['Darjeeling', 'West Bengal', 'Tea and Kanchenjunga sunrises', 27.04, 88.26, 'hills', 'tea mountains cool', 2.5, 900, 1900, '112221001222', 3, 3],
  ['Shantiniketan', 'West Bengal', 'Art and Baul music', 23.68, 87.68, 'heritage', 'art quiet', 1, 700, 1500, '222000111222', 0.3, 4],
  ['Kolkata', 'West Bengal', 'Old Calcutta, food and trams', 22.57, 88.36, 'city', 'food heritage city', 1.5, 900, 2000, '221001111222', 0.3, 0.8],
  ['Puri', 'Odisha', 'Beach and the Jagannath temple', 19.81, 85.83, 'beach', 'beach temple', 1.5, 800, 1700, '222111111222', 0.2, 1.5],
  ['Gangtok', 'Sikkim', 'Monasteries and mountain views', 27.33, 88.61, 'snow', 'mountains cool cold', 2.5, 1100, 1900, '112221001222', 4.5, 4.5],
  ['Shillong', 'Meghalaya', 'Waterfalls and living root bridges', 25.58, 91.89, 'hills', 'waterfalls caves trek', 2.5, 1100, 2000, '112211112222', 3, 3],
  ['Andaman', 'Andaman and Nicobar', 'Clear water and coral', 11.62, 92.73, 'beach', 'beach diving quiet', 4.5, 1700, 2500, '222210000122', null, 0.5],
];
type Far = [string, string, string, number, number, Theme, string, number, number, number, string, number, number];
const far: Far[] = [
  // place, country, line, lat, lon, theme, tags, days, ₹ a day, ₹ a room, months, airport, papers
  ['Sri Lanka', 'Sri Lanka', 'Tea country, forts and beaches', 7.29, 80.63, 'beach', 'beach tea', 4, 1800, 2200, '222111122112', 1, 0],
  ['Maldives', 'Maldives', 'Reefs and clear lagoons', 3.2, 73.22, 'beach', 'beach diving quiet', 3, 4000, 7000, '222211111122', 1, 0],
  ['Bangkok', 'Thailand', 'Street food and temples', 13.76, 100.5, 'city', 'food party city crowded', 2.5, 2200, 2000, '222111111122', 1, 0],
  ['Phuket', 'Thailand', 'Islands and night markets', 7.88, 98.39, 'beach', 'beach party', 3.5, 2200, 2200, '222211110122', 1, 0],
  ['Dubai', 'UAE', 'Desert dunes and the skyline', 25.2, 55.27, 'desert', 'city desert', 3, 3500, 5500, '222100000222', 0.6, 7000],
  ['Singapore', 'Singapore', 'Gardens, hawker food and the skyline', 1.35, 103.82, 'city', 'city food family', 2.5, 4500, 8000, '122222222211', 0.7, 3000],
  ['Langkawi', 'Malaysia', 'Rainforest islands', 6.35, 99.8, 'beach', 'beach quiet', 3, 2200, 2600, '222211110112', 0.5, 0],
  ['Bali', 'Indonesia', 'Rice terraces, temples and surf', -8.34, 115.09, 'beach', 'beach party temple', 5, 2500, 2500, '111222222211', 1.5, 3000],
  ['Vietnam', 'Vietnam', 'Old towns and Ha Long Bay', 21.03, 105.85, 'heritage', 'food heritage', 5, 1900, 1900, '122211111222', 1, 2300],
  ['Kathmandu and Pokhara', 'Nepal', 'Temples and Himalayan lakes', 27.71, 85.32, 'snow', 'mountains temple', 4, 1300, 1600, '122221001222', 1, 0],
  ['Bhutan', 'Bhutan', 'Monasteries in the mountains', 27.47, 89.64, 'heritage', 'mountains cool quiet', 4.5, 3500, 2500, '112221001222', 1, 0],
  ['Almaty', 'Kazakhstan', 'Snowy peaks by the city', 43.24, 76.89, 'snow', 'mountains cold city', 3, 2200, 2600, '221122222111', 0.7, 0],
];
const words = (s: string) => s.split(' ').filter(Boolean);
export const PLACES: Place[] = [
  ...rows.map(([place, state, line, lat, lon, theme, tags, need, day, room, months, rail, air]) => ({ place, state, line, at: [lat, lon] as [number, number], theme, tags: words(tags), need, day, room, months, rail, air })),
  ...far.map(([place, abroad, line, lat, lon, theme, tags, need, day, room, months, air, papers]) => ({ place, state: abroad, abroad, line, at: [lat, lon] as [number, number], theme, tags: words(tags), need, day, room, months, rail: null, air, papers })),
];

export function kmBetween(a: [number, number], b: [number, number]): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** What someone won't do, as tapped in the private answers. */
export type Wont = 'night' | 'flight' | 'long' | 'trek' | 'cold' | 'crowd' | 'party' | 'share' | 'early';

export type Ride = { way: Way; /** Door to door, one way. */ hours: number; /** One way, each. */ cost: number; night: boolean };
export type Reach = {
  place: Place;
  ride: Ride;
  nights: number;
  /** Days there, travel taken off. */
  days: number;
  /** What the whole trip usually costs each. */
  cost: number;
  parts: { travel: number; stay: number; spend: number };
  season: 0 | 1 | 2;
};

const hilly = (p: Place) => ['hills', 'snow'].includes(p.theme);
/** From Kolkata to Meghalaya the road goes round Bangladesh; islands and high passes have no road worth taking. */
const winding = (p: Place, from: [number, number]) => (p.place === 'Shillong' && from[1] > 85 && from[1] < 90 ? 2.2 : 1.27);

/** The ways someone could go, with how long and how much. */
export function ridesTo(p: Place, from: [number, number], people = 4): Ride[] {
  const line = kmBetween(from, p.at);
  const road = line * winding(p, from);
  const out: Ride[] = [];
  const byRoad = !p.abroad && p.rail !== null;
  if (byRoad) {
    const slow = hilly(p) ? 1 : 0;
    if (road <= 430) out.push({ way: 'drive', hours: road / 52 + slow, cost: (road * 11) / Math.max(1, Math.min(4, people)) + 100, night: false });
    if (road >= 90 && road <= 1000) {
      const hours = road / 50 + 0.5 + slow * 0.7;
      out.push({ way: 'bus', hours, cost: 220 + road * (hours >= 6 ? 2.1 : 1.6), night: hours >= 6 });
    }
    if (line >= 90) {
      const rail = line * 1.22;
      const hours = rail / (rail > 400 ? 68 : 55) + 0.8 + p.rail!;
      out.push({ way: 'train', hours, cost: 250 + rail * 1.05 + p.rail! * 160, night: hours >= 6.5 });
    }
  }
  if (p.air !== null && line >= 380) out.push({ way: 'flight', hours: 3.2 + line / 680 + p.air, cost: (p.abroad ? 5000 + line * 2.1 : 2800 + line * 2) + p.air * 260, night: false });
  return out;
}

/** Hours one way that people put up with on the ground for this many days: ten for a weekend, a day and a bit for a week. */
const PATIENCE = [0, 5, 9.5, 13.5, 17, 20, 24, 28, 32];
const patience = (days: number) => PATIENCE[Math.min(PATIENCE.length - 1, Math.max(0, days))];

/** Waking hours a journey takes out of the trip: a night on the bus or train takes none, up to twelve hours. */
const lost = (r: Ride) => (r.night ? Math.max(0, r.hours - 12) : r.way === 'flight' ? r.hours * 0.85 : r.hours * 0.8);

export type Ask = {
  from: [number, number];
  /** Days free in a row, weekend included. You can leave the evening before the first. */
  days: number;
  /** 1 to 12. */
  month: number;
  people?: number;
  wont?: Wont[];
};

/** The cheapest way to do one place in that time, or null when there isn't enough of it. */
export function reach(p: Place, a: Ask): Reach | null {
  const wont = a.wont ?? [];
  const line = kmBetween(a.from, p.at);
  if (line < 45) return null;
  const season = Number(p.months[a.month - 1] ?? 1) as 0 | 1 | 2;
  if (wont.includes('cold') && (p.tags.includes('cold') || (p.tags.includes('cool') && (a.month >= 11 || a.month <= 2)))) return null;
  if (wont.includes('party') && p.tags.includes('party')) return null;
  if (wont.includes('crowd') && p.tags.includes('crowded')) return null;
  const share = wont.includes('share') ? 1 : 2;
  let best: Reach | null = null;
  for (const r of ridesTo(p, a.from, a.people)) {
    if (wont.includes('flight') && r.way === 'flight') continue;
    if (wont.includes('night') && r.night && r.way === 'bus') continue;
    if (wont.includes('long') && r.way !== 'flight' && r.hours > 6.5) continue;
    if (r.way !== 'flight' && r.hours > patience(a.days)) continue;
    const there = a.days - (2 * lost(r)) / 12;
    if (there < p.need - 0.2) continue;
    // A night there for each day but the last; a train that takes more than a day and a night costs one at each end.
    const nights = Math.max(1, a.days - 1 - (r.hours > 26 ? 2 : 0));
    const days = Math.max(1, Math.round(there * 2) / 2);
    const travel = r.cost * 2;
    const stay = (p.room / share) * nights;
    const spend = p.day * days + (p.papers ?? 0);
    const cost = Math.round((travel + stay + spend) / 100) * 100;
    if (!best || cost < best.cost) best = { place: p, ride: r, nights, days, cost, parts: { travel: Math.round(travel), stay: Math.round(stay), spend: Math.round(spend) }, season };
  }
  return best;
}

/** Everywhere those days can take you, cheapest first. Places in a bad month are left out. */
export function reachAll(a: Ask): Reach[] {
  return PLACES.map((p) => reach(p, a))
    .filter((r): r is Reach => !!r && r.season > 0)
    .sort((x, y) => x.cost - y.cost);
}

const half = (h: number) => (Math.round(h * 2) / 2).toString().replace('.5', '½').replace(/^0½/, '½');
/** "Overnight bus, about 7 h", "About 5 h by road", "A flight, about 6 h door to door". */
export function rideText(r: Ride): string {
  const h = half(r.hours);
  if (r.way === 'drive') return `About ${h} h by road`;
  if (r.way === 'bus') return r.night ? `Overnight bus, about ${h} h` : `Bus, about ${h} h`;
  if (r.way === 'train') return r.night ? `${r.hours > 14 ? 'Long' : 'Overnight'} train, about ${h} h` : `Train, about ${h} h`;
  return `Flight, about ${h} h door to door`;
}
