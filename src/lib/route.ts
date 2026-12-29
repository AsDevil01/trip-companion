// Distances between a day's stops and a Google Maps route for the day. Distances are worked out from the map
// positions (straight line, stretched for roads), so they are rough guides; Google Maps gives the real route.
import type { MapPoint, RoadLeg } from './extras';
import type { PlanItem } from './types';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const SKIP = /^(hotel|homestay|your stay|the stay|stay|local|a local|nearby|room)\b/i;

/** The place name the map looks up for an item (same rule as the geocode function), or null. */
export function stopName(it: PlanItem): string | null {
  if (it.kind === 'travel' || it.kind === 'free') return null;
  const name = clean(String(it.place || (it.kind === 'sight' || it.kind === 'activity' ? it.title : '') || ''));
  if (!name || name.length < 3 || SKIP.test(name)) return null;
  return name;
}

/** Where each of a day's items is on the map (null when it isn't a place or wasn't found). */
export function stopPoints(items: PlanItem[], points: MapPoint[]): (MapPoint | null)[] {
  const byName = new Map(points.map((p) => [p.name.toLowerCase(), p]));
  return items.map((it) => {
    const n = stopName(it);
    return n ? (byName.get(n.toLowerCase()) ?? null) : null;
  });
}

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const close = (a: [number, number], b: { lat: number; lon: number }) => Math.abs(a[0] - b.lat) < 2e-4 && Math.abs(a[1] - b.lon) < 2e-4;

/**
 * Minutes from one stop to the next, and whether it's a walk; null when the two are the same spot. Real roads when the
 * trip has them, otherwise a rough guess from the map.
 */
export function legMinutes(a: MapPoint, b: MapPoint, roads?: RoadLeg[]): { mins: number; walk: boolean; road: number; real?: boolean } | null {
  const straight = km(a, b);
  if (straight < 0.2) return null;
  const known = roads?.find((r) => close(r.from, a) && close(r.to, b));
  if (known) {
    // The route's time is for an empty road, so drives get a fifth more; both are rounded up to five minutes.
    return { mins: Math.ceil((known.mins * (known.walk ? 1 : 1.2)) / 5) * 5, walk: !!known.walk, road: known.km, real: true };
  }
  const road = straight * 1.35;
  if (road < 1.5) return { mins: Math.max(5, Math.round(((road / 4.5) * 60) / 5) * 5), walk: true, road };
  // Town roads are slow; longer hops are mostly highway.
  return { mins: Math.round(((road / (road < 15 ? 25 : 40)) * 60 + 5) / 5) * 5, walk: false, road };
}

/** "6.7 km, about 20 min", "10 min walk". */
export function legText(leg: { mins: number; walk: boolean; road: number }): string {
  const { mins, road } = leg;
  if (leg.walk) return `${mins} min walk`;
  const time = mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60} min` : ''}` : `${mins} min`;
  return `${road < 10 ? road.toFixed(1).replace(/\.0$/, '') : Math.round(road)} km, about ${time}`;
}

/** Google Maps directions through the day's stops in order (up to 10). */
export function dayRouteUrl(items: PlanItem[], area: string): string | null {
  const names: string[] = [];
  for (const it of items) {
    const n = stopName(it);
    if (n && names[names.length - 1] !== n) names.push(n);
  }
  if (names.length < 2) return null;
  const stops = names.slice(0, 10).map((n) => (area ? `${n}, ${area}` : n));
  const enc = encodeURIComponent;
  const mid = stops.slice(1, -1);
  return `https://www.google.com/maps/dir/?api=1&origin=${enc(stops[0])}&destination=${enc(stops[stops.length - 1])}${mid.length ? `&waypoints=${enc(mid.join('|'))}` : ''}&travelmode=driving`;
}
