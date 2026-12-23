// The parts every place is put together from: sheets of land, water, cloud, the group, and the leaves in front.
import * as A from './abroad';
import * as L from './land';
import { PAINT } from './paints';
import { path, poly, type Pt, type Sheet, under } from './sheet';
import type { Layer, Scene, SeaLayer, SheetLayer } from './stage';
import { type Words, wordsLayer } from './words';

/** How the group gets there. It drives (or flies) through the picture. */
export type Mode = 'car' | 'bus' | 'train' | 'flight';
export type SceneOptions = {
  words?: Words;
  /** How many people stand in the picture; 0 for nobody. */
  people?: number;
  /** Where the name's baseline sits. */
  base?: number;
  /** Nothing of the name goes above this, 0..1, to leave room for a row of buttons over the sky. */
  roof?: number;
  mode?: Mode | null;
  /** For places without a picture of their own: makes this one's hills and trees different from the next. */
  seed?: number;
};
export type Make = (o: SceneOptions, W: number, V: number) => (Layer | Layer[])[];
export type Place = { horizon: number; faces?: number; moon?: [number, number]; birds?: Scene['birds']; snow?: boolean; layers: Make };

export const sheet = (z: number, y1: number, ramp: SheetLayer['ramp'], draw: (s: Sheet) => void, more: Partial<SheetLayer> = {}): SheetLayer => ({ kind: 'sheet', z, y1, ramp, draw, ...more });
export const sea = (part: [number, number], more: Partial<SeaLayer> = {}): SeaLayer => ({ kind: 'sea', z: [0.16, 0.72], y: [0.06, 0.36], strips: 9, part, ramp: PAINT.sea, ...more });

/** One line of hills across the whole width. */
export function ridge(z: number, ramp: SheetLayer['ramp'], y: number, amp: number, seed: number, o: { mist?: number; add?: (x: number) => number; freq?: number; top?: number; tone?: number; draw?: (s: Sheet, at: (x: number) => number, line: Pt[]) => void; over?: (s: Sheet, at: (x: number) => number) => void; sway?: number; air?: number; deep?: number } = {}): SheetLayer {
  return sheet(
    z,
    o.top ?? y + amp + 0.16,
    ramp,
    (s) => {
      const line = L.ridge(s, { y, amp, freq: o.freq ?? 2.4, seed, add: o.add });
      const at = L.heightOf(line);
      o.over?.(s, at);
      s.fill(under(line), o.tone ?? 0.5);
      o.draw?.(s, at, line);
    },
    { mist: o.mist ? [o.mist, y + 0.05, y - 0.12] : undefined, sway: o.sway, air: o.air, deep: o.deep },
  );
}
/** Flat-topped hills with banded cliffs, like the Sahyadris. */
export function mesas(s: Sheet, list: { x: number; y: number; w: number }[], base: number, tone = 0.5) {
  for (const m of list) {
    const h = m.y - base;
    const pts: Pt[] = [[m.x - m.w, base - 0.3], [m.x - m.w * 0.94, base]];
    const steps = [[0.7, 0.34], [0.56, 0.4], [0.5, 0.68], [0.36, 0.74], [0.32, 1]] as const;
    for (const [w, y] of steps) pts.push([m.x - m.w * w * (0.97 + s.r() * 0.06), base + h * y]);
    for (const [w, y] of [...steps].reverse()) pts.push([m.x + m.w * w * (0.97 + s.r() * 0.06), base + h * (y - (y === 1 ? 0.02 : 0))]);
    pts.push([m.x + m.w * 0.94, base], [m.x + m.w, base - 0.3]);
    const p = poly(pts);
    s.fill(p, tone);
    s.inside(p, () => {
      // Cliff bands: pale rock with dark cuts, green ledges between.
      for (const [a, b, w] of [[0.4, 0.68, 0.62], [0.74, 1.02, 0.42]] as const) {
        s.fill(poly([[m.x - m.w * w, base + h * a], [m.x + m.w * w, base + h * a], [m.x + m.w * w, base + h * b], [m.x - m.w * w, base + h * b]]), tone + 0.3);
        const n = Math.round((m.w * w * 2) / 0.013);
        for (let i = 0; i < n; i++) {
          const x = m.x - m.w * w + ((i + s.r() * 0.7) / n) * m.w * w * 2;
          const d = 0.0012 + s.r() * 0.0026;
          s.fill(poly([[x - d, base + h * b], [x + d, base + h * b], [x + d, base + h * a], [x - d, base + h * a]]), tone + 0.3 - s.r() * 0.34);
        }
        // A ledge of scrub at the foot of each band.
        s.fill(poly([[m.x - m.w * w, base + h * a + 0.004], [m.x + m.w * w, base + h * a + 0.004], [m.x + m.w * w, base + h * a - 0.01], [m.x - m.w * w, base + h * a - 0.01]]), tone - 0.12);
      }
      s.fill(poly([[m.x + m.w * 0.12, m.y + 0.02], [m.x + m.w, m.y + 0.02], [m.x + m.w, base - 0.3], [m.x + m.w * 0.3, base - 0.3], [m.x + m.w * 0.2, base + h * 0.4]]), tone - 0.24);
      for (let i = 0; i < 7; i++) {
        const x = m.x + m.w * (-0.78 + i * 0.22);
        s.fill(poly([[x, base + h * 0.34], [x + m.w * 0.07, base - 0.05], [x - m.w * 0.05, base - 0.05]]), tone - 0.14);
      }
    });
  }
}

/** Clouds that drift across and come round again. */
export function clouds(z: number, list: { y: number; w: number; at: number; v: number }[], ramp = PAINT.cloud): SheetLayer[] {
  return list.map((c, i) => ({
    kind: 'sheet',
    prop: true,
    z,
    seed: 40 + i * 7,
    x0: -c.w * 0.6,
    x1: c.w * 0.6,
    y0: c.y - 0.03,
    y1: c.y + c.w * 0.36,
    ramp,
    air: 0.6,
    draw: (s) => L.cloud(s, 0, c.y, c.w, 0.8),
    move: (t, half) => {
      const span = half * 2 + c.w * 1.6;
      return { x: ((((c.at + 0.5) * span + t * c.v) % span) + span) % span - span / 2, y: 0 };
    },
  }));
}
/** Two clouds, one low and one high: the usual sky. */
export const sky = (low = 0.55, a = 0.15): SheetLayer[] => clouds(0.06, [{ y: low, w: 0.32, at: a, v: 0.005 }, { y: 0.88, w: 0.25, at: (a + 0.52) % 1, v: 0.0036 }]);

type Drift = { bob?: number; drift?: number; speed?: number; phase?: number; turn?: number };
/** A thing that floats, drives or flies by itself: its foot is at y, it is w wide and h tall. */
export function afloat(z: number, x: number, y: number, w: number, h: number, ramp: SheetLayer['ramp'], draw: (s: Sheet) => void, o: Drift = {}): SheetLayer {
  return {
    kind: 'sheet',
    prop: true,
    z,
    x0: -w * 0.66,
    x1: w * 0.66,
    y0: y - h * 0.24,
    y1: y + h * 1.14,
    ramp,
    air: 0.5,
    draw,
    move: (t, half) => {
      const p = o.phase ?? 0;
      const bob = Math.sin(t * 0.9 + p) * (o.bob ?? 0.003);
      let px = x + Math.sin(t * 0.13 + p) * (o.drift ?? 0.02);
      if (o.speed) {
        const span = half * 2 + w * 3;
        px = ((((x + span / 2 + t * o.speed) % span) + span) % span) - span / 2;
      }
      return { x: px, y: bob, turn: Math.sin(t * 0.8 + p) * (o.turn ?? 0.018) };
    },
  };
}
/** Paper kites on their strings, tugging in the wind. */
export const kites = (list: { x: number; y: number; w: number; tone?: number }[], ramp: SheetLayer['ramp'] = PAINT.flags): SheetLayer[] =>
  list.map((k, i) => ({
    kind: 'sheet',
    prop: true,
    z: 0.3,
    x0: -k.w * 2.2,
    x1: k.w * 2.2,
    y0: k.y - k.w * 5,
    y1: k.y + k.w * 1.1,
    ramp,
    air: 0.3,
    draw: (s) => L.kite(s, 0, k.y, k.w, [-k.w * 1.7, k.y - k.w * 4.8], k.tone ?? 0.6),
    move: (t) => ({ x: k.x + Math.sin(t * 0.5 + i * 2) * 0.012, y: Math.sin(t * 0.8 + i * 1.3) * 0.008, turn: Math.sin(t * 0.7 + i) * 0.09 }),
  }));

/** Dark ground and leaves right in front of you, in the bottom corners. */
export function frontLeaves(V: number, o: { h?: number; left?: number; right?: number; ground?: number; ramp?: SheetLayer['ramp']; kind?: 'banana' | 'palm' | 'grass' | 'pine' | 'none' } = {}): SheetLayer {
  const h = o.h ?? 0.26;
  const g = o.ground ?? 0.075;
  const kind = o.kind ?? 'banana';
  return sheet(
    1,
    (kind === 'pine' ? h * 1.7 : h) + 0.12,
    o.ramp ?? PAINT.ink,
    (s) => {
      const line = L.ridge(s, { y: g, amp: 0.012, freq: 3, seed: 5 });
      s.fill(under(line), 0.42);
      const at = L.heightOf(line);
      if (kind !== 'none') L.grass(s, -s.W / 2, s.W / 2, at, h * 0.2, Math.round(s.W * 70), 0.5);
      const side = (sd: number, k: number) => {
        if (!k || kind === 'none') return;
        const x = sd * (V + 0.02);
        if (kind === 'grass') {
          // Taller towards the edge, so it frames the picture instead of hiding it.
          for (let i = 0; i < 4; i++) L.grass(s, x - 0.05 - i * 0.045, x + 0.05 + i * 0.045, at, h * k * (0.92 - i * 0.2), 16, 0.5);
          return;
        }
        if (kind === 'pine') {
          L.pine(s, x, g - 0.02, h * k * 1.75, 0.42);
          L.pine(s, x - sd * 0.13, g - 0.02, h * k * 1.15, 0.5);
          return;
        }
        if (kind === 'palm') {
          for (let i = 0; i < 5; i++) {
            const a = Math.PI / 2 + sd * (0.15 + i * 0.34);
            const cx = x + sd * 0.05;
            for (let j = 2; j < 18; j++) {
              const t = j / 18;
              const px = cx + Math.cos(a) * h * k * 1.15 * t;
              const py = Math.sin(a) * h * k * 1.15 * t - t * t * h * 0.2;
              for (const d of [-1, 1]) {
                const g2 = a + d * (1.1 - t * 0.5);
                const len = h * 0.24 * Math.sin(Math.PI * (t * 0.8 + 0.12));
                s.fill(path((p) => {
                  p.moveTo(px, py);
                  p.lineTo(px + Math.cos(g2) * len, py + Math.sin(g2) * len - len * 0.2);
                  p.lineTo(px + Math.cos(a) * h * 0.045, py + Math.sin(a) * h * 0.045);
                  p.closePath();
                }), 0.5 + d * 0.12);
              }
            }
          }
          return;
        }
        L.bigLeaf(s, x, 0.0, h * k * 1.02, Math.PI / 2 + sd * 0.42, { bend: -sd * 0.55, w: 0.13, tone: 0.5 });
        L.bigLeaf(s, x + sd * 0.03, 0.0, h * k * 0.92, Math.PI / 2 + sd * 0.98, { bend: -sd * 0.4, w: 0.14, tone: 0.62 });
        L.bigLeaf(s, x + sd * 0.05, 0.0, h * k * 1.2, Math.PI / 2 + sd * 0.06, { bend: -sd * 0.7, w: 0.11, tone: 0.38 });
      };
      side(-1, o.left ?? 0.9);
      side(1, o.right ?? 0.9);
    },
    { sway: 0.006, deep: 1.15 },
  );
}
/** The place's name, standing in the sky. */
export const words = (o: SceneOptions, V: number, z = 0.2): Layer[] => (o.words ? [wordsLayer(o.words, { half: V, base: o.base, roof: o.roof, z })] : []);

/** The group, on a rise of dark ground. */
export function folks(o: SceneOptions, x: number, y = 0.108, f: { h?: number; add?: (x: number) => number; ground?: boolean; z?: number } = {}): SheetLayer {
  const at = (px: number) => y + (f.add?.(px) ?? 0);
  return sheet(
    f.z ?? 0.88,
    Math.max(0.3, y + (f.h ?? 0.118) * 1.3 + 0.03),
    PAINT.people,
    (s) => {
      if (f.ground !== false) s.fill(under(L.ridge(s, { y, amp: 0.004, freq: 2, seed: 8, add: f.add })), 0.4);
      const n = o.people ?? 4;
      if (n > 0) L.group(s, x, at, f.h ?? 0.118, n);
    },
    { tag: 'people', deep: 0.6 },
  );
}
/** The car, bus or train running along the front edge, or the plane overhead. */
export function ride(o: SceneOptions, ground = 0.075): Layer[] {
  if (!o.mode) return [];
  if (o.mode === 'flight') return [afloat(0.17, -0.1, 0.925, 0.17, 0.07, PAINT.plane, (s) => A.plane(s, 0, 0.945, 0.15), { speed: 0.014, bob: 0.002, turn: 0.01 })];
  if (o.mode === 'train') return [afloat(0.95, 0.12, ground, 0.5, 0.08, PAINT.bus, (s) => { trainArt(s, 0.2, ground - 0.002, 0.058); }, { speed: 0.03, bob: 0.0004, turn: 0.0004 })];
  const w = o.mode === 'bus' ? 0.26 : 0.16;
  return [afloat(0.95, 0.06, ground, w, w * 0.5, PAINT.bus, (s) => (o.mode === 'bus' ? A.bus(s, 0, ground - 0.002, w) : A.car(s, 0, ground - 0.002, w)), { speed: 0.028, bob: 0.0005, turn: 0.0006 })];
}
let trainArt: (s: Sheet, x: number, y: number, h: number) => void = () => {};
/** The train lives with the other Indian pieces; it is handed over here so the files don't need each other. */
export const useTrain = (fn: typeof trainArt) => {
  trainArt = fn;
};

/** Dunes: smooth crests with one lit face and one in shade. */
export function dunes(s: Sheet, list: { x: number; y: number; w: number }[], floor: number, tone = 0.5) {
  for (const d of list) {
    const L0: Pt[] = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      const x = d.x + u * d.w;
      const k = u < 0 ? Math.cos((u * Math.PI) / 2) ** 1.5 : Math.cos((u * Math.PI) / 2) ** 2.2;
      L0.push([x, floor + (d.y - floor) * k]);
    }
    const p = under(L0, -0.2, true);
    s.fill(p, tone + 0.12);
    s.inside(p, () => {
      s.fill(path((q) => {
        q.moveTo(d.x, d.y + 0.01);
        q.bezierCurveTo(d.x - d.w * 0.1, d.y - (d.y - floor) * 0.4, d.x + d.w * 0.22, d.y - (d.y - floor) * 0.7, d.x + d.w * 0.02, floor - 0.12);
        q.lineTo(d.x + d.w * 1.1, floor - 0.12);
        q.lineTo(d.x + d.w * 1.1, d.y + 0.01);
        q.closePath();
      }), tone - 0.2);
      for (let i = 0; i < 9; i++) s.line(path((q) => {
        const yy = d.y - (d.y - floor) * (0.18 + i * 0.11);
        q.moveTo(d.x - d.w, yy - 0.03);
        q.quadraticCurveTo(d.x - d.w * 0.4, yy + 0.012, d.x - d.w * 0.02, yy - 0.004);
      }), 0.0018, tone + 0.34);
    });
  }
}
