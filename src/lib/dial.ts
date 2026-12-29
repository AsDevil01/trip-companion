// Where every place stands on the leave planner's picture: which way it is from your door, and how long it takes to get
// there. Not a map: a flight to Goa can be nearer than a bus to Hampi.
import { kmBetween, type Place, ridesTo } from './reach';

type LatLon = [number, number];

const rad = (d: number) => (d * Math.PI) / 180;
/** Compass direction from a to b in radians, 0 is north, clockwise. */
function heading(a: LatLon, b: LatLon) {
  const dl = rad(b[1] - a[1]);
  return Math.atan2(Math.sin(dl) * Math.cos(rad(b[0])), Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(dl));
}

/** Longer than this and it stands at the rim. */
const RIM = 14;
/** Hours to distance from the middle, 0 to 1. The first hours get more room, because that's where most places are. */
export const reachAt = (hours: number) => Math.pow(Math.min(RIM, Math.max(0.6, hours)) / RIM, 0.78);

export type Spot = { p: Place; x: number; y: number; hours: number };
export type Dial = { home: { x: number; y: number }; spots: Spot[]; rings: { hours: number; r: number }[] };

const cache = new Map<string, Dial>();

export function layDial(places: Place[], from: LatLon, w: number, h: number, people = 4): Dial {
  const key = `${from.join()}|${Math.round(w)}x${Math.round(h)}|${people}|${places.length}`;
  const had = cache.get(key);
  if (had) return had;
  const raw = places
    .filter((p) => kmBetween(from, p.at) >= 45)
    .map((p) => {
      const hours = Math.min(...ridesTo(p, from, people).map((r) => r.hours), 40);
      const a = heading(from, p.at);
      const r = reachAt(hours);
      return { p, hours, x: Math.sin(a) * r, y: -Math.cos(a) * r };
    });
  const pad = { l: 26, r: 26, t: 26, b: 22 };
  const xs = [0, ...raw.map((s) => s.x)];
  const ys = [0, ...raw.map((s) => s.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [iw, ih] = [w - pad.l - pad.r, h - pad.t - pad.b];
  // One scale both ways would leave a thin strip for some cities, so the narrow side may stretch a little.
  const s = Math.min(iw / Math.max(0.4, x1 - x0), ih / Math.max(0.4, y1 - y0));
  const sx = Math.min(iw / Math.max(0.4, x1 - x0), s * 1.35);
  const sy = Math.min(ih / Math.max(0.4, y1 - y0), s * 1.35);
  const ox = pad.l + (iw - (x1 - x0) * sx) / 2 - x0 * sx;
  const oy = pad.t + (ih - (y1 - y0) * sy) / 2 - y0 * sy;
  const spots = raw.map((q) => ({ p: q.p, hours: q.hours, x: ox + q.x * sx, y: oy + q.y * sy }));
  // Neighbours stand apart far enough to be told apart.
  const GAP = 15;
  for (let n = 0; n < 60; n++) {
    let moved = false;
    for (let i = 0; i < spots.length; i++)
      for (let j = i + 1; j < spots.length; j++) {
        const [a, b] = [spots[i], spots[j]];
        let [dx, dy] = [b.x - a.x, b.y - a.y];
        let d = Math.hypot(dx, dy);
        if (d >= GAP) continue;
        if (d < 0.01) [dx, dy, d] = [1, 0.3, 1.04];
        const push = (GAP - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
        moved = true;
      }
    for (const q of spots) {
      q.x = Math.min(w - 12, Math.max(12, q.x));
      q.y = Math.min(h - 12, Math.max(14, q.y));
      // Nothing stands on your own door.
      const d = Math.hypot(q.x - ox, q.y - oy);
      if (d < 24) {
        const k = 24 / Math.max(d, 0.01);
        q.x = ox + (q.x - ox) * k;
        q.y = oy + (q.y - oy) * k;
      }
    }
    if (!moved) break;
  }
  const out: Dial = { home: { x: ox, y: oy }, spots, rings: [3, 6, 10].map((hours) => ({ hours, r: reachAt(hours) * Math.min(sx, sy) })) };
  if (cache.size > 24) cache.clear();
  cache.set(key, out);
  return out;
}

export type Label = { key: string; x: number; y: number; w: number };
type Box = { x: number; y: number; w: number; h: number };
/** Names for as many lit places as fit without touching each other or what they should keep off, the first ones first. */
export function placeLabels(list: { key: string; x: number; y: number; r: number }[], w: number, h: number, dots: { x: number; y: number }[], keepOff: Box[], size = 13): Label[] {
  const taken: Box[] = [...keepOff];
  const hit = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const out: Label[] = [];
  const lh = size + 4;
  for (const q of list) {
    const tw = q.key.length * size * 0.53 + 4;
    const tries: Box[] = [
      { x: q.x + q.r + 5, y: q.y - lh / 2, w: tw, h: lh },
      { x: q.x - q.r - 5 - tw, y: q.y - lh / 2, w: tw, h: lh },
      { x: q.x - tw / 2, y: q.y - q.r - 4 - lh, w: tw, h: lh },
      { x: q.x - tw / 2, y: q.y + q.r + 4, w: tw, h: lh },
    ];
    const ok = tries.find((b) => b.x >= 4 && b.x + b.w <= w - 4 && b.y >= 2 && b.y + b.h <= h - 2 && !taken.some((t) => hit(b, t)) && !dots.some((d) => d.x !== q.x && hit(b, { x: d.x - 6, y: d.y - 6, w: 12, h: 12 })));
    if (!ok) continue;
    taken.push(ok);
    out.push({ key: q.key, x: ok.x, y: ok.y, w: ok.w });
  }
  return out;
}
