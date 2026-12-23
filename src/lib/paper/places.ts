// Places across India that people plan trips to. Each has its own picture.
import * as A from './abroad';
import * as B from './built';
import * as I from './india';
import * as J from './india2';
import { afloat, clouds, dunes, folks, frontLeaves, kites, mesas, type Place, ridge, sea, sheet, sky, words } from './kit';
import * as L from './land';
import { PAINT } from './paints';
import { path, poly, type Pt, rect, type Sheet, under } from './sheet';

const wide = (V: number) => V > 0.6;
/** A narrow band of water across the picture, at rest. */
const lake = (y0: number, y1: number, part: [number, number], z: [number, number] = [0.4, 0.68]) => sea(part, { ramp: PAINT.lake, y: [y0, y1], strips: 6, z, wave: 0.42 });
const teaFront = (s: Sheet, V: number, W: number, road = true) => {
  L.rows(s, V * 0.2, 0.0, 0.62 + V * 0.2, 0.28, { tilt: 0.12, n: 14, tone: 0.4 });
  s.fill(rect(-W / 2, -0.2, W, 0.24), 0.4);
  if (road) L.road(s, [[V * 0.62, 0.262], [V * 0.2, 0.232], [V * 0.46, 0.18], [-V * 0.12, 0.13], [V * 0.1, 0.02], [V * 0.1, -0.1]], 0.012, 0.13, 1);
};
const pines = (s: Sheet, at: (x: number) => number, W: number, step: number, h: number, tone = 0.42) => {
  for (let x = -W / 2; x < W / 2; x += step) L.pine(s, x + s.rnd(-step * 0.25, step * 0.25), at(x) - 0.012, h * s.rnd(0.75, 1.3), tone + s.rnd(-0.06, 0.06));
};

export const PLACES: Record<string, Place> = {
  // ---------- the south: hills ----------
  coorg: {
    horizon: 0.4,
    faces: 262,
    moon: [-0.1, 0.57],
    birds: { n: 7, y: 0.57, z: 0.36, size: 0.019, speed: 0.024 },
    layers: (o, W, V) => [
      clouds(0.05, [{ y: 0.58, w: 0.36, at: 0.7, v: 0.005 }, { y: 0.88, w: 0.24, at: 0.2, v: 0.004 }]),
      ridge(0.1, PAINT.haze, 0.5, 0.06, 4, { mist: 0.85, freq: 2.2, top: 0.72 }),
      words(o, V),
      ridge(0.22, PAINT.blueHill, 0.43, 0.05, 11, { mist: 0.8, freq: 2.8, top: 0.66, add: L.bump(-V, 0.3, 0.07) }),
      ridge(0.34, PAINT.greenHill, 0.36, 0.035, 21, { mist: 0.6, freq: 3, top: 0.6, add: L.bump(V * 0.9, 0.24, 0.09), draw: (s, at) => pines(s, at, W, 0.026, 0.05, 0.4) }),
      sheet(0.38, 0.5, PAINT.falls, (s) => J.falls(s, V * 0.64, 0.24, 0.42, 0.05), { air: 0.5 }),
      sheet(0.48, 0.5, PAINT.tea, (s) => {
        L.rows(s, V * 1.05, 0.1, 0.44, 0.24, { tilt: -0.3, n: 12, tone: 0.52 });
        L.rows(s, -V * 0.95, 0.12, 0.5, 0.27, { tilt: 0.3, n: 13, tone: 0.46 });
        s.fill(rect(-W / 2, -0.2, W, 0.34), 0.46);
      }, { mist: [0.45, 0.32, 0.14] }),
      sheet(0.56, 0.6, PAINT.tile, (s) => J.bungalow(s, -V * 0.32, 0.31, 0.29), { air: 0.45 }),
      sheet(0.62, 0.66, PAINT.forest, (s) => {
        for (const [x, h] of [[-V * 0.96, 0.32], [-V * 0.8, 0.22], [V * 0.16, 0.2], [V * 0.98, 0.26], [V * 1.2, 0.3]] as Pt[]) L.leafTree(s, x, 0.25, h, { tone: 0.5, leaf: 0.09, spread: 0.7 });
      }, { sway: 0.003 }),
      sheet(0.72, 0.4, PAINT.tea, (s) => teaFront(s, V, W), { deep: 0.7 }),
      folks(o, V * 0.3, 0.112),
      frontLeaves(V, { h: 0.26, left: 1, right: 0.85 }),
    ],
  },
  chikmagalur: {
    horizon: 0.42,
    faces: 95,
    moon: [-0.45, 0.56],
    birds: { n: 5, y: 0.5, z: 0.36, size: 0.018, speed: 0.022 },
    layers: (o, W, V) => [
      sky(0.6, 0.3),
      ridge(0.1, PAINT.haze, 0.46, 0.05, 31, { mist: 0.8, top: 0.7 }),
      words(o, V),
      // The high ridge, with a path to the shrine on top.
      ridge(0.26, PAINT.blueHill, 0.36, 0.02, 7, { mist: 0.55, top: 0.74, add: (x) => 0.24 * Math.exp(-(((x - V * 0.5) / 0.24) ** 2)) + 0.07 * Math.exp(-(((x + V * 0.8) / 0.3) ** 2)), draw: (s, at) => {
        const px = V * 0.5;
        B.shikhara(s, px, at(px) - 0.006, 0.075, 0.8, false);
        L.road(s, [[px, at(px)], [px - 0.05, at(px - 0.05) - 0.012], [px - 0.02, at(px) - 0.09], [px - 0.13, at(px) - 0.15], [px - 0.03, at(px) - 0.24]], 0.003, 0.012, 1);
        for (const [dx, dy] of [[-0.04, -0.022], [-0.05, -0.04], [-0.056, -0.055]]) s.fill(rect(px + dx, at(px) + dy, 0.004, 0.013), 0.05);
      } }),
      clouds(0.32, [{ y: 0.37, w: 0.4, at: 0.35, v: 0.004 }]),
      ridge(0.4, PAINT.greenHill, 0.31, 0.03, 24, { mist: 0.5, freq: 3.2, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.045) L.bush(s, x, at(x) - 0.02, 0.026 + s.rnd(0, 0.014), 0.42 + s.rnd(-0.12, 0.1));
      } }),
      sheet(0.54, 0.5, PAINT.forest, (s) => {
        L.rows(s, -V * 0.7, 0.06, 0.6, 0.26, { tilt: 0.25, n: 13, tone: 0.5 });
        L.rows(s, V * 0.95, 0.04, 0.5, 0.25, { tilt: -0.3, n: 12, tone: 0.56 });
        s.fill(rect(-W / 2, -0.2, W, 0.3), 0.46);
        // Coffee berries.
        for (let i = 0; i < 90; i++) s.fill(rect(s.rnd(-W / 2, W / 2), s.rnd(0.08, 0.24), 0.0045, 0.0045), 1);
      }),
      sheet(0.66, 0.66, PAINT.leaf, (s) => {
        L.leafTree(s, -V * 0.9, 0.14, 0.4, { tone: 0.5, leaf: 0.085, spread: 0.75 });
        L.leafTree(s, V * 1.02, 0.14, 0.32, { tone: 0.5, leaf: 0.09, spread: 0.75 });
      }, { sway: 0.003 }),
      folks(o, -V * 0.1, 0.12, { add: L.bump(-V * 0.1, 0.3, 0.012) }),
      frontLeaves(V, { h: 0.27, left: 0.75, right: 1.05 }),
    ],
  },
  wayanad: {
    horizon: 0.38,
    faces: 250,
    moon: [0.3, 0.56],
    birds: { n: 6, y: 0.56, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.58, 0.8),
      ridge(0.1, PAINT.haze, 0.47, 0.055, 41, { mist: 0.8, top: 0.72 }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.4, 0.045, 16, { mist: 0.7, top: 0.62 }),
      ridge(0.36, PAINT.greenHill, 0.33, 0.02, 9, { mist: 0.45, top: 0.56, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.034) L.bush(s, x, at(x) - 0.026, 0.03 + s.rnd(0, 0.026), 0.4 + s.rnd(-0.12, 0.12));
      } }),
      lake(0.12, 0.29, [0, 6]),
      sheet(0.6, 0.42, PAINT.slate, (s) => {
        J.elephant(s, V * 0.34, 0.168, 0.17, -1, true, 0.4);
        J.elephant(s, V * 0.72, 0.176, 0.13, -1, false, 0.46);
        J.elephant(s, V * 0.06, 0.17, 0.075, -1, true, 0.46);
      }, { air: 0.3, deep: 0.5 }),
      sheet(0.66, 0.84, PAINT.forest, (s) => {
        s.fill(under(L.ridge(s, { y: 0.165, amp: 0.006, freq: 4, seed: 6 })), 0.5);
        L.grass(s, -W / 2, W / 2, () => 0.165, 0.045, Math.round(W * 90), 0.62);
        L.leafTree(s, -V * 0.86, 0.15, 0.5, { tone: 0.5, leaf: 0.08, spread: 0.95 });
        L.leafTree(s, V * 1.16, 0.15, 0.46, { tone: 0.5, leaf: 0.08, spread: 0.9 });
      }, { sway: 0.003 }),
      folks(o, -V * 0.32, 0.104),
      frontLeaves(V, { h: 0.28, left: 1, right: 0.9 }),
    ],
  },
  ooty: {
    horizon: 0.42,
    faces: 255,
    moon: [-0.3, 0.57],
    birds: { n: 5, y: 0.58, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.22),
      ridge(0.1, PAINT.haze, 0.48, 0.05, 51, { mist: 0.8, top: 0.72 }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.42, 0.04, 13, { mist: 0.65, top: 0.7, draw: (s, at) => pines(s, at, W, 0.024, 0.055) }),
      afloat(0.4, 0.05, 0.396, 0.62, 0.12, PAINT.train, (s) => {
        J.toyTrain(s, 0.24, 0.396, 0.052, 5);
        J.steam(s, 0.262, 0.44, 0.028, 0.97);
      }, { speed: 0.02, bob: 0.0002, turn: 0 }),
      sheet(0.44, 0.44, PAINT.stone, (s) => J.viaduct(s, -W / 2, W / 2, 0.18, 0.216, Math.max(6, Math.round(W * 6.5)), 0.42), { mist: [0.3, 0.3, 0.12], air: 0.6 }),
      ridge(0.52, PAINT.greenHill, 0.24, 0.05, 27, { mist: 0.35, freq: 2.2, top: 0.5, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.05) L.bush(s, x, at(x) - 0.02, 0.022 + s.rnd(0, 0.014), 0.44);
      } }),
      sheet(0.6, 0.6, PAINT.forest, (s) => {
        for (const [x, h] of [[-V * 0.95, 0.36], [-V * 0.78, 0.27], [V * 0.86, 0.32], [V * 1.05, 0.4]] as Pt[]) L.pine(s, x, 0.16, h, 0.5);
      }),
      sheet(0.72, 0.4, PAINT.tea, (s) => teaFront(s, V, W, false), { deep: 0.7 }),
      folks(o, -V * 0.28, 0.112),
      frontLeaves(V, { h: 0.22, kind: 'grass' }),
    ],
  },
  kodaikanal: {
    horizon: 0.4,
    faces: 200,
    moon: [0.34, 0.55],
    birds: { n: 4, y: 0.5, z: 0.4, size: 0.018, speed: 0.02 },
    layers: (o, W, V) => [
      sky(0.58, 0.6),
      ridge(0.1, PAINT.haze, 0.46, 0.045, 61, { mist: 0.85, top: 0.7 }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.4, 0.035, 18, { mist: 0.7, top: 0.62, draw: (s, at) => pines(s, at, W, 0.022, 0.05) }),
      clouds(0.3, [{ y: 0.385, w: 0.5, at: 0.7, v: 0.003 }]),
      ridge(0.38, PAINT.greenHill, 0.335, 0.016, 5, { mist: 0.4, top: 0.62, draw: (s, at) => {
        J.hillChurch(s, V * 0.5, at(V * 0.5) - 0.01, 0.15, 0.95);
        J.bungalow(s, -V * 0.5, at(-V * 0.5) - 0.005, 0.15, 0.94);
        pines(s, at, W, 0.045, 0.1);
      } }),
      lake(0.06, 0.325, [0, 3]),
      afloat(0.5, V * 0.3, 0.225, 0.11, 0.05, PAINT.boat, (s) => B.boat(s, 0, 0.225, 0.11, { people: 2, tone: 0.5 }), { drift: 0.03 }),
      lake(0.06, 0.325, [3, 6]),
      afloat(0.64, -V * 0.3, 0.16, 0.18, 0.08, PAINT.boat, (s) => B.boat(s, 0, 0.16, 0.18, { people: 2, tone: 0.34 }), { drift: 0.05, phase: 2 }),
      sheet(0.76, 0.72, PAINT.forest, (s) => {
        L.pine(s, -V * 0.98, 0.07, 0.56, 0.5);
        L.pine(s, -V * 0.76, 0.06, 0.4, 0.44);
        L.pine(s, V * 1.02, 0.07, 0.5, 0.5);
      }),
      folks(o, V * 0.34, 0.104),
      frontLeaves(V, { h: 0.2, kind: 'grass' }),
    ],
  },
  munnar: {
    horizon: 0.44,
    faces: 80,
    moon: [0.2, 0.58],
    birds: { n: 6, y: 0.59, z: 0.34, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.61, 0.46),
      ridge(0.1, PAINT.haze, 0.5, 0.06, 71, { mist: 0.85, top: 0.76, add: L.bump(V * 0.5, 0.2, 0.05) }),
      words(o, V),
      ridge(0.22, PAINT.blueHill, 0.43, 0.05, 29, { mist: 0.75, top: 0.66 }),
      clouds(0.28, [{ y: 0.395, w: 0.46, at: 0.2, v: 0.003 }, { y: 0.37, w: 0.4, at: 0.75, v: 0.0024 }]),
      sheet(0.36, 0.56, PAINT.tea, (s) => {
        L.rows(s, V * 0.7, 0.16, 0.42, 0.29, { tilt: -0.24, n: 14, tone: 0.58 });
        L.rows(s, -V * 0.6, 0.16, 0.46, 0.24, { tilt: 0.24, n: 12, tone: 0.5 });
        if (wide(V)) L.rows(s, V * 0.06, 0.12, 0.5, 0.22, { tilt: 0.1, n: 12, tone: 0.44 });
        s.fill(rect(-W / 2, -0.2, W, 0.38), 0.5);
      }, { mist: [0.5, 0.4, 0.18] }),
      sheet(0.5, 0.5, PAINT.tea, (s) => {
        L.rows(s, -V * 1.0, 0.04, 0.5, 0.31, { tilt: 0.3, n: 15, tone: 0.48 });
        L.rows(s, V * 0.3, 0.0, 0.46, 0.27, { tilt: -0.1, n: 14, tone: 0.42 });
        s.fill(rect(-W / 2, -0.2, W, 0.26), 0.44);
        L.road(s, [[V * 0.5, 0.262], [V * 0.1, 0.24], [V * 0.36, 0.2], [-V * 0.2, 0.15], [V * 0.0, 0.06]], 0.008, 0.05, 1);
        A.bus(s, V * 0.32, 0.196, 0.055, 0.95);
      }, { mist: [0.3, 0.3, 0.1] }),
      sheet(0.6, 0.66, PAINT.forest, (s) => {
        for (const [x, h] of [[V * 0.8, 0.34], [V * 1.0, 0.42], [-V * 0.98, 0.3]] as Pt[]) L.leafTree(s, x, 0.16, h, { tone: 0.5, leaf: 0.07, spread: 0.6 });
      }, { sway: 0.003 }),
      sheet(0.72, 0.36, PAINT.tea, (s) => {
        L.rows(s, V * 0.7, -0.06, 0.62, 0.28, { tilt: -0.2, n: 14, tone: 0.36 });
        L.rows(s, -V * 0.7, -0.06, 0.62, 0.25, { tilt: 0.2, n: 13, tone: 0.32 });
        s.fill(rect(-W / 2, -0.2, W, 0.18), 0.34);
      }, { deep: 0.7 }),
      folks(o, -V * 0.36, 0.112),
      frontLeaves(V, { h: 0.24, left: 0.9, right: 0.7 }),
    ],
  },
  yercaud: {
    horizon: 0.4,
    faces: 255,
    moon: [-0.2, 0.56],
    birds: { n: 6, y: 0.56, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.58, 0.34),
      ridge(0.1, PAINT.haze, 0.45, 0.04, 81, { mist: 0.8, top: 0.68 }),
      words(o, V),
      ridge(0.24, PAINT.greenHill, 0.38, 0.05, 33, { mist: 0.65, top: 0.64, draw: (s, at) => {
        // The pagoda viewpoint on the edge.
        const px = V * 0.62;
        s.fill(rect(px - 0.05, at(px) - 0.02, 0.1, 0.03), 0.9);
        J.chorten(s, px, at(px) + 0.008, 0.09, 0.9);
        for (let x = -W / 2; x < W / 2; x += 0.04) if (Math.abs(x - px) > 0.07) L.bush(s, x, at(x) - 0.02, 0.026 + s.rnd(0, 0.012), 0.42 + s.rnd(-0.1, 0.1));
      } }),
      lake(0.1, 0.32, [0, 4]),
      afloat(0.54, V * 0.2, 0.215, 0.12, 0.05, PAINT.boat, (s) => B.boat(s, 0, 0.215, 0.12, { people: 2, tone: 0.45 }), { drift: 0.04 }),
      sheet(0.6, 0.62, PAINT.leaf, (s) => {
        s.fill(under(L.ridge(s, { y: 0.17, amp: 0.012, freq: 3, seed: 13 })), 0.5);
        // Orange trees.
        for (const [x, r] of [[-V * 0.9, 0.09], [-V * 0.58, 0.07], [V * 0.8, 0.085], [V * 1.1, 0.1]] as Pt[]) L.bush(s, x, 0.17, r, 0.5);
      }),
      sheet(0.62, 0.52, PAINT.gold, (s) => {
        for (const [x, r] of [[-V * 0.9, 0.09], [-V * 0.58, 0.07], [V * 0.8, 0.085], [V * 1.1, 0.1]] as Pt[]) for (let i = 0; i < 11; i++) {
          const a = s.r() * 6.28;
          const d = Math.sqrt(s.r()) * r * 0.76;
          s.fill(path((p) => p.arc(x + Math.cos(a) * d, 0.17 + r * 1.25 + Math.sin(a) * d * 0.8, 0.0085, 0, 6.29)), 0.5);
        }
      }, { deep: 0.4 }),
      folks(o, V * 0.24, 0.106),
      frontLeaves(V, { h: 0.24 }),
    ],
  },
  'araku valley': {
    horizon: 0.42,
    faces: 85,
    moon: [0.1, 0.57],
    birds: { n: 6, y: 0.58, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.1),
      ridge(0.1, PAINT.haze, 0.48, 0.055, 91, { mist: 0.85, top: 0.74 }),
      words(o, V),
      ridge(0.24, PAINT.greenHill, 0.41, 0.05, 37, { mist: 0.7, top: 0.64 }),
      afloat(0.4, 0, 0.312, 0.5, 0.09, PAINT.train, (s) => J.toyTrain(s, 0.2, 0.312, 0.04, 5), { speed: 0.018, bob: 0.0002, turn: 0 }),
      sheet(0.44, 0.44, PAINT.forest, (s) => {
        s.fill(under(L.ridge(s, { y: 0.3, amp: 0.002, freq: 2, seed: 3, add: (x) => 0.1 / (1 + Math.exp(-(x - V * 0.72) * 60)) })), 0.46);
        s.fill(path((p) => p.arc(V * 0.72, 0.306, 0.036, 0, Math.PI)), 0.02);
        s.fill(rect(-W / 2, 0.302, W / 2 + V * 0.72, 0.005), 0.96);
        for (let x = -W / 2; x < W / 2; x += 0.05) if (Math.abs(x - V * 0.72) > 0.06) L.bush(s, x, (x > V * 0.72 ? 0.375 : 0.262), 0.024 + s.rnd(0, 0.012), 0.4);
      }, { mist: [0.3, 0.34, 0.2] }),
      // Terraces of yellow niger flowers.
      sheet(0.56, 0.36, PAINT.gold, (s) => {
        s.fill(under(L.ridge(s, { y: 0.24, amp: 0.02, freq: 2.4, seed: 15 })), 0.5);
        for (let i = 0; i < 7; i++) s.line(path((p) => {
          p.moveTo(-W / 2, 0.232 - i * 0.02);
          p.quadraticCurveTo(0, 0.25 - i * 0.021 + (i % 2) * 0.012, W / 2, 0.226 - i * 0.02);
        }), 0.0045, 0.1);
        for (let i = 0; i < 260; i++) s.fill(rect(s.rnd(-W / 2, W / 2), s.rnd(0.09, 0.232), 0.004, 0.004), 1);
      }, { air: 0.3, deep: 0.5 }),
      sheet(0.62, 0.42, PAINT.wood, (s) => {
        J.hut(s, -V * 0.58, 0.186, 0.17, 0.6);
        J.hut(s, -V * 0.18, 0.176, 0.13, 0.56);
      }, { deep: 0.5 }),
      sheet(0.7, 0.66, PAINT.leaf, (s) => L.leafTree(s, V * 0.92, 0.13, 0.4, { tone: 0.5, leaf: 0.085, spread: 0.85 }), { sway: 0.003 }),
      folks(o, V * 0.24, 0.108),
      frontLeaves(V, { h: 0.24 }),
    ],
  },

  // ---------- the coast ----------
  gokarna: {
    horizon: 0.36,
    faces: 262,
    moon: [-0.16, 0.5],
    birds: { n: 5, y: 0.5, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      clouds(0.06, [{ y: 0.455, w: 0.34, at: 0.2, v: 0.005 }, { y: 0.87, w: 0.26, at: 0.66, v: 0.004 }]),
      ridge(0.13, PAINT.blueHill, 0.31, 0.012, 2, { mist: 0.6, freq: 2.2, top: 0.52, add: (x) => L.bump(V * 0.9, 0.26, 0.13)(x) + L.bump(-V * 1.1, 0.14, 0.09)(x) }),
      words(o, V),
      sea([0, 4]),
      afloat(0.3, -0.12, 0.3, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.3, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      sea([4, 6]),
      sheet(0.5, 0.74, PAINT.rock, (s) => headland(s, V, W, 0.43), { mist: [0.3, 0.2, 0.05] }),
      sheet(0.53, 0.8, PAINT.temple, (s) => {
        B.gopuram(s, V * 0.68, 0.425, 0.235, 5);
        B.house(s, V * 0.44, 0.425, 0.06, { floors: 1 });
        B.house(s, V * 1.0, 0.43, 0.07, { floors: 1 });
      }, { air: 0.5 }),
      sheet(0.56, 0.9, PAINT.palm, (s) => {
        L.palm(s, V * 0.5, 0.41, 0.2, -0.1);
        L.palm(s, V * 0.93, 0.42, 0.25, 0.12);
        L.palm(s, V * 1.12, 0.42, 0.2, -0.05);
      }, { sway: 0.004 }),
      sea([6, 9]),
      afloat(0.68, -0.05, 0.15, 0.2, 0.09, PAINT.boat, (s) => B.boat(s, 0, 0.15, 0.2, { people: 2, tone: 0.3 }), { drift: 0.03, bob: 0.004, phase: 2 }),
      sheet(0.82, 0.3, PAINT.sand, (s) => shore(s, V, W), { deep: 0.6 }),
      folks(o, -V * 0.32, 0.118, { ground: false, add: (x) => -0.05 * Math.max(0, x + V * 0.3) }),
      sheet(0.94, 1.02, PAINT.palm, (s) => {
        L.palm(s, -V - 0.03, 0.05, 0.66, 0.1, 0.5, 10);
        L.palm(s, -V + 0.1, 0.02, 0.44, 0.2, 0.42, 9);
      }, { sway: 0.006, deep: 0.85 }),
      frontLeaves(V, { h: 0.2, left: 0.8, right: 1.05 }),
    ],
  },
  pondicherry: {
    horizon: 0.36,
    faces: 95,
    moon: [-0.4, 0.52],
    birds: { n: 5, y: 0.5, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.55, 0.05),
      words(o, V),
      sea([0, 9]),
      afloat(0.34, -0.2, 0.31, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.31, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      sheet(0.4, 0.78, PAINT.white, (s) => {
        s.fill(poly([[V * 0.1, -0.2], [V * 0.1, 0.3], [V * 0.2, 0.315], [W, 0.32], [W, -0.2]]), 0.3);
        B.lighthouse(s, V * 0.3, 0.31, 0.32, 0.92);
      }, { air: 0.6 }),
      sheet(0.5, 0.74, PAINT.ochre, (s) => J.frenchRow(s, V * 0.42, W / 2 + 0.1, 0.27, 0.34, 0.6), { air: 0.4 }),
      sheet(0.56, 0.7, PAINT.bloom, (s) => {
        // Bougainvillea spilling over the walls.
        for (const [x, y, r] of [[V * 0.46, 0.46, 0.05], [V * 0.98, 0.42, 0.06]] as const) for (let i = 0; i < 60; i++) {
          const a = s.r() * 6.28;
          const d = Math.sqrt(s.r()) * r;
          s.fill(path((p) => p.arc(x + Math.cos(a) * d * 1.2, y - d * 1.4 * s.r() + Math.sin(a) * d * 0.7, 0.007, 0, 6.29)), 0.3 + s.r() * 0.5);
        }
        for (let i = 0; i < 8; i++) L.bush(s, V * (0.44 + i * 0.12), 0.245, 0.02, 0.5);
      }, { deep: 0.4 }),
      sheet(0.7, 0.36, PAINT.stone, (s) => {
        // The seafront walk with its rocks and lamps.
        s.fill(poly([[-W / 2, -0.2], [-W / 2, 0.15], [V * 0.1, 0.18], [V * 0.4, 0.262], [W, 0.27], [W, -0.2]]), 0.72);
        s.fill(poly([[-W / 2, 0.142], [-W / 2, 0.152], [V * 0.1, 0.183], [V * 0.4, 0.266], [V * 0.4, 0.256], [V * 0.1, 0.171]]), 1);
      }, { deep: 0.6 }),
      sheet(0.74, 0.44, PAINT.ink, (s) => {
        for (const [x, y, h] of [[-V * 0.8, 0.148, 0.2], [-V * 0.2, 0.168, 0.17], [V * 0.26, 0.21, 0.13]] as const) {
          s.fill(rect(x - 0.003, y, 0.006, h), 0.4);
          s.line(path((p) => {
            p.moveTo(x, y + h);
            p.quadraticCurveTo(x + 0.02, y + h + 0.015, x + 0.026, y + h - 0.006);
          }), 0.005, 0.4);
          s.glow(path((p) => p.arc(x + 0.026, y + h - 0.016, 0.012, 0, 6.29)), 0.9, 0.95);
        }
      }, { deep: 0.5 }),
      folks(o, -V * 0.4, 0.108),
      frontLeaves(V, { h: 0.22, left: 0.7, right: 1 }),
    ],
  },
  varkala: {
    horizon: 0.36,
    faces: 255,
    moon: [-0.3, 0.52],
    birds: { n: 5, y: 0.52, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.5, 0.42),
      words(o, V),
      sea([0, 9]),
      afloat(0.34, -0.26, 0.3, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.3, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      // Two steps of red cliff, with cafes and palms along the top.
      sheet(0.4, 0.66, PAINT.redRock, (s) => cliff(s, (x) => 0.39 / (1 + Math.exp(-(x - V * 0.42) * 40)), W, 8), { mist: [0.3, 0.34, 0.2], air: 0.6 }),
      sheet(0.44, 0.78, PAINT.palm, (s) => {
        for (let i = 0; i < 8; i++) L.palm(s, V * (0.56 + i * 0.16), 0.375, 0.15 + s.rnd(0, 0.06), s.rnd(-0.12, 0.12), 0.45, 8);
      }, { sway: 0.004 }),
      sheet(0.56, 0.66, PAINT.redRock, (s) => cliff(s, (x) => 0.455 / (1 + Math.exp(-(x - V * 0.74) * 46)), W, 5), { mist: [0.2, 0.3, 0.12], air: 0.4 }),
      sheet(0.6, 0.72, PAINT.wood, (s) => {
        J.shack(s, V * 0.94, 0.462, 0.15, 0.62);
        J.shack(s, V * 1.34, 0.462, 0.16, 0.62);
      }, { deep: 0.4 }),
      sheet(0.62, 0.86, PAINT.palm, (s) => {
        L.palm(s, V * 0.82, 0.45, 0.24, -0.16);
        L.palm(s, V * 1.12, 0.45, 0.3, 0.06);
      }, { sway: 0.004 }),
      sheet(0.78, 0.3, PAINT.sand, (s) => {
        const line = L.ridge(s, { y: 0.1, amp: 0.005, freq: 2, seed: 9, add: (x) => 0.09 / (1 + Math.exp(-(x - V * 0.5) * 12)) });
        s.fill(under(line), 0.62);
        s.line(path((p) => line.forEach(([x, y], i) => (i ? p.lineTo(x, y - 0.01) : p.moveTo(x, y - 0.01)))), 0.004, 0.96);
        for (const [x, t] of [[V * 0.62, 0.2], [V * 0.84, 0.95]] as Pt[]) {
          L.umbrella(s, x, 0.155, 0.085, t, 0.2);
          s.fill(poly([[x + 0.02, 0.15], [x + 0.075, 0.15], [x + 0.09, 0.172], [x + 0.084, 0.174], [x + 0.07, 0.156], [x + 0.02, 0.156]]), 0.1);
        }
      }, { deep: 0.6 }),
      folks(o, -V * 0.28, 0.1),
      frontLeaves(V, { h: 0.24, kind: 'palm', left: 1, right: 0.7 }),
    ],
  },
  goa: {
    horizon: 0.36,
    faces: 262,
    moon: [-0.1, 0.52],
    birds: { n: 5, y: 0.52, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.52, 0.7),
      ridge(0.12, PAINT.greenHill, 0.33, 0.014, 5, { mist: 0.6, top: 0.52, add: L.bump(-V * 0.9, 0.24, 0.075) }),
      words(o, V),
      sea([0, 5]),
      afloat(0.32, -0.1, 0.302, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.302, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      sheet(0.46, 0.84, PAINT.white, (s) => B.church(s, V * 0.62, 0.33, 0.37, 0.94), { air: 0.5 }),
      sheet(0.5, 0.86, PAINT.palm, (s) => {
        const line = L.ridge(s, { y: 0.0, amp: 0.008, freq: 5, seed: 12, add: (x) => 0.32 / (1 + Math.exp(-(x - V * 0.06) * 26)) });
        s.fill(under(line), 0.36);
        const at = L.heightOf(line);
        for (let x = V * 0.1; x < W / 2; x += 0.05) L.bush(s, x, at(x) - 0.014, 0.026 + s.rnd(0, 0.014), 0.44);
        L.palm(s, V * 0.24, 0.3, 0.3, -0.1);
        L.palm(s, V * 1.06, 0.3, 0.34, 0.06);
      }, { sway: 0.004 }),
      sea([5, 9]),
      sheet(0.76, 0.42, PAINT.sand, (s) => {
        const line = L.ridge(s, { y: 0.13, amp: 0.006, freq: 2, seed: 19, add: (x) => 0.045 / (1 + Math.exp(-(x - V * 0.05) * 10)) - 0.02 / (1 + Math.exp((x + V * 0.5) * 10)) });
        s.fill(under(line), 0.62);
        s.line(path((p) => line.forEach(([x, y], i) => (i ? p.lineTo(x, y - 0.01) : p.moveTo(x, y - 0.01)))), 0.004, 0.96);
      }, { deep: 0.6 }),
      sheet(0.8, 0.44, PAINT.wood, (s) => J.shack(s, V * 0.72, 0.168, 0.3, 0.6), { deep: 0.4, air: 0.3 }),
      afloat(0.84, -V * 0.52, 0.118, 0.13, 0.1, PAINT.bloom, (s) => A.scooter(s, 0, 0.118, 0.12, 0.5), { drift: 0, bob: 0, turn: 0 }),
      folks(o, V * 0.04, 0.108),
      sheet(0.94, 0.98, PAINT.palm, (s) => L.palm(s, -V - 0.05, 0.05, 0.6, 0.14, 0.5, 10), { sway: 0.006, deep: 0.85 }),
      frontLeaves(V, { h: 0.2, left: 0.9, right: 0.9 }),
    ],
  },
  alibaug: {
    horizon: 0.37,
    faces: 262,
    moon: [-0.4, 0.53],
    birds: { n: 7, y: 0.54, z: 0.4, size: 0.019, speed: 0.03 },
    layers: (o, W, V) => [
      sky(0.54, 0.24),
      ridge(0.12, PAINT.blueHill, 0.34, 0.012, 8, { mist: 0.7, top: 0.5, add: L.bump(V * 1.1, 0.26, 0.06) }),
      words(o, V),
      sea([0, 4], { y: [0.06, 0.37] }),
      sheet(0.38, 0.62, PAINT.rock, (s) => {
        // The sea fort.
        const x = V * 0.3;
        s.fill(under(L.ridge(s, { y: 0.24, amp: 0.004, freq: 8, seed: 2, add: (px) => 0.055 * Math.exp(-(((px - x) / 0.26) ** 6)) })), 0.3);
        B.wall(s, x - 0.23, x + 0.23, 0.285, 0.285, 0.075, { towers: 4, tone: 0.55 });
        B.shikhara(s, x + 0.04, 0.35, 0.09, 0.8, false);
        L.palm(s, x - 0.1, 0.34, 0.11, 0.05, 0.12, 7);
        L.palm(s, x + 0.14, 0.34, 0.1, -0.06, 0.12, 7);
        B.flag(s, x - 0.23, 0.38, 0.09, 1);
      }, { mist: [0.3, 0.34, 0.24], air: 0.7 }),
      sea([4, 9], { y: [0.06, 0.37] }),
      afloat(0.6, -V * 0.4, 0.2, 0.24, 0.12, PAINT.ferry, (s) => ferry(s, 0, 0.2, 0.24), { speed: 0.007, bob: 0.004 }),
      sheet(0.78, 0.3, PAINT.sand, (s) => shore(s, V, W, 1), { deep: 0.6 }),
      sheet(0.84, 0.92, PAINT.palm, (s) => {
        L.palm(s, V * 0.92, 0.1, 0.5, -0.16);
        L.palm(s, V * 1.14, 0.1, 0.58, -0.04);
      }, { sway: 0.005, deep: 0.8 }),
      folks(o, V * 0.24, 0.104),
      frontLeaves(V, { h: 0.2, kind: 'palm', left: 0.9, right: 0.6 }),
    ],
  },
  puri: {
    horizon: 0.36,
    faces: 100,
    moon: [-0.45, 0.52],
    birds: { n: 6, y: 0.5, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.5, 0.36),
      words(o, V),
      sea([0, 6]),
      afloat(0.36, -0.28, 0.3, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.3, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      afloat(0.4, -0.02, 0.27, 0.08, 0.08, PAINT.boat, (s) => B.boat(s, 0, 0.27, 0.08, { sail: true, tone: 0.4 }), { speed: 0.003, phase: 3 }),
      sheet(0.5, 0.9, PAINT.stone, (s) => {
        s.fill(rect(V * 0.1, -0.2, W, 0.48), 0.3);
        B.shikhara(s, V * 0.62, 0.25, 0.5, 0.5);
        B.wall(s, V * 0.12, W / 2, 0.24, 0.24, 0.045, { towers: 0, tone: 0.72 });
      }, { air: 0.45 }),
      sheet(0.56, 0.62, PAINT.palm, (s) => {
        L.palm(s, V * 0.16, 0.24, 0.24, -0.12);
        L.palm(s, V * 1.12, 0.24, 0.3, 0.05);
      }, { sway: 0.004 }),
      sheet(0.72, 0.36, PAINT.sand, (s) => {
        s.fill(under(L.ridge(s, { y: 0.14, amp: 0.005, freq: 2, seed: 14, add: (x) => 0.105 / (1 + Math.exp(-(x - V * 0.05) * 14)) })), 0.62);
        for (const [x, y, t] of [[V * 0.36, 0.214, 0.2], [V * 0.62, 0.21, 0.96], [V * 0.9, 0.214, 0.3]] as const) L.umbrella(s, x, y - 0.03, 0.075, t, 0.12);
        // A camel for the beach ride.
        J.camel(s, -V * 0.1, 0.136, 0.1, 1, false, 0.3);
      }, { deep: 0.6 }),
      sheet(0.78, 0.34, PAINT.wood, (s) => B.boat(s, -V * 0.62, 0.13, 0.26, { tone: 0.5 }), { deep: 0.6 }),
      folks(o, V * 0.24, 0.104),
      frontLeaves(V, { h: 0.22, left: 0.7, right: 1 }),
    ],
  },
  andaman: {
    horizon: 0.37,
    faces: 262,
    moon: [-0.3, 0.52],
    birds: { n: 4, y: 0.51, z: 0.4, size: 0.02, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.52, 0.58),
      ridge(0.12, PAINT.greenHill, 0.34, 0.01, 6, { mist: 0.55, top: 0.52, add: (x) => L.bump(-V * 0.7, 0.2, 0.09)(x) + L.bump(V * 0.2, 0.12, 0.05)(x) }),
      words(o, V),
      sea([0, 5], { ramp: PAINT.lagoon, y: [0.05, 0.37] }),
      afloat(0.36, -0.1, 0.3, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.3, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      // The rock arch.
      sheet(0.5, 0.74, PAINT.rock, (s) => {
        const x = V * 0.56;
        const body = path((p) => {
          p.moveTo(x - 0.26, 0.1);
          p.quadraticCurveTo(x - 0.24, 0.3, x - 0.21, 0.36);
          p.quadraticCurveTo(x - 0.16, 0.5, x - 0.02, 0.49);
          p.quadraticCurveTo(x + 0.1, 0.54, x + 0.2, 0.5);
          p.lineTo(x + 0.6, 0.55);
          p.lineTo(x + 0.6, 0.1);
          p.closePath();
        });
        s.fill(body, 0.5);
        s.inside(body, () => {
          for (let i = 0; i < 13; i++) s.line(path((p) => {
            const y = 0.14 + i * 0.03;
            p.moveTo(x - 0.4, y);
            p.quadraticCurveTo(x, y + 0.02 * Math.sin(i * 1.7), x + 0.7, y + 0.012);
          }), 0.006, i % 2 ? 0.2 : 0.8);
          s.fill(poly([[x + 0.1, 0.6], [x + 0.6, 0.6], [x + 0.6, 0.05], [x + 0.17, 0.05]]), 0.24);
        });
        s.cut(path((p) => {
          p.moveTo(x - 0.14, 0.05);
          p.quadraticCurveTo(x - 0.15, 0.34, x - 0.02, 0.38);
          p.quadraticCurveTo(x + 0.1, 0.34, x + 0.08, 0.05);
          p.closePath();
        }));
      }, { air: 0.4 }),
      sheet(0.53, 0.76, PAINT.leaf, (s) => {
        for (let i = 0; i < 22; i++) L.bush(s, V * 0.56 - 0.2 + i * 0.031, 0.455 + (i % 3) * 0.008, 0.02 + s.rnd(0, 0.016), 0.5, false);
        L.palm(s, V * 0.74, 0.47, 0.18, -0.1);
        L.palm(s, V * 1.06, 0.49, 0.22, 0.06);
      }, { sway: 0.003 }),
      sea([5, 9], { ramp: PAINT.lagoon, y: [0.05, 0.37] }),
      afloat(0.66, -V * 0.3, 0.16, 0.2, 0.08, PAINT.boat, (s) => A.longtail(s, 0, 0.16, 0.2), { drift: 0.04, bob: 0.004 }),
      sheet(0.82, 0.3, PAINT.white, (s) => shore(s, V, W, 1), { deep: 0.5, air: 0.2 }),
      folks(o, V * 0.34, 0.106),
      sheet(0.94, 0.86, PAINT.palm, (s) => {
        // A palm leaning right out over the water.
        L.palm(s, -V - 0.08, 0.08, 0.5, 0.44, 0.5, 10);
      }, { sway: 0.006, deep: 0.85 }),
      frontLeaves(V, { h: 0.2, left: 0.9, right: 0.8 }),
    ],
  },
  alleppey: {
    horizon: 0.36,
    faces: 255,
    moon: [0.1, 0.53],
    birds: { n: 6, y: 0.52, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.54, 0.16),
      ridge(0.1, PAINT.haze, 0.36, 0.01, 12, { mist: 0.5, top: 0.54, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.045) L.palm(s, x + s.rnd(-0.015, 0.015), at(x) - 0.01, 0.08 + s.rnd(0, 0.04), s.rnd(-0.12, 0.12), 0.45, 6);
      } }),
      words(o, V),
      sheet(0.3, 0.66, PAINT.palm, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.53), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.085) {
          const k = Math.min(1, Math.abs(x) / V);
          L.palm(s, x + s.rnd(-0.02, 0.02), 0.31, 0.11 + 0.15 * k + s.rnd(0, 0.04), s.rnd(-0.14, 0.14), 0.46 + s.rnd(-0.08, 0.08), 8);
          L.bush(s, x, 0.31, 0.02, 0.36);
        }
        J.hut(s, -V * 0.4, 0.325, 0.09, 0.9);
      }, { mist: [0.4, 0.4, 0.28], sway: 0.002 }),
      sea([0, 4], { ramp: PAINT.lagoon, y: [0.05, 0.325], strips: 8, wave: 0.55 }),
      afloat(0.42, -0.3, 0.278, 0.2, 0.07, PAINT.stone, (s) => B.houseboat(s, 0, 0.278, 0.2, 0.5), { speed: 0.004, bob: 0.001 }),
      sea([3, 6], { ramp: PAINT.lagoon, y: [0.05, 0.325], strips: 8, wave: 0.55 }),
      afloat(0.62, V * 0.08, 0.172, 0.66, 0.2, PAINT.stone, (s) => B.houseboat(s, 0, 0.172, 0.62, 0.55), { drift: 0.03, bob: 0.002, turn: 0.004 }),
      sea([6, 8], { ramp: PAINT.lagoon, y: [0.05, 0.325], strips: 8, wave: 0.6 }),
      sheet(0.86, 0.98, PAINT.palm, (s) => {
        L.palm(s, V + 0.03, 0.05, 0.62, -0.12, 0.48, 10);
        L.palm(s, V * 0.72, 0.03, 0.44, -0.2, 0.42, 9);
      }, { sway: 0.006, deep: 0.8 }),
      folks(o, -V * 0.42, 0.104),
      frontLeaves(V, { h: 0.24, left: 1.05, right: 0.9 }),
    ],
  },

  // ---------- old stone ----------
  hampi: {
    horizon: 0.36,
    faces: 262,
    moon: [-0.3, 0.55],
    birds: { n: 7, y: 0.57, z: 0.38, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.56, 0.5),
      sheet(0.12, 0.6, PAINT.haze, (s) => {
        s.fill(under(L.ridge(s, { y: 0.36, amp: 0.03, freq: 3, seed: 44 })), 0.5);
        for (let x = -W / 2; x < W / 2; x += 0.1) L.boulders(s, x, 0.36 + s.rnd(-0.02, 0.03), 0.03 + s.rnd(0, 0.02), 5, 0.5);
      }, { mist: [0.6, 0.42, 0.3] }),
      words(o, V),
      sheet(0.3, 0.66, PAINT.rock, (s) => {
        s.fill(under(L.ridge(s, { y: 0.3, amp: 0.02, freq: 3, seed: 7, add: L.bump(-V * 0.75, 0.2, 0.09) })), 0.4);
        for (const [x, y, r] of [[-V * 1.1, 0.36, 0.07], [-V * 0.72, 0.38, 0.055], [-V * 0.4, 0.32, 0.045], [V * 0.1, 0.29, 0.034], [V * 1.1, 0.32, 0.06]] as const) L.boulders(s, x, y, r, 7, 0.52);
      }, { mist: [0.4, 0.4, 0.26] }),
      sheet(0.42, 0.78, PAINT.temple, (s) => {
        B.gopuram(s, V * 0.56, 0.245, 0.44, 7);
        B.wall(s, V * 0.1, W / 2, 0.235, 0.235, 0.04, { towers: 0, tone: 0.5 });
      }, { air: 0.5, mist: [0.2, 0.34, 0.22] }),
      sheet(0.5, 0.52, PAINT.palm, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.44), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.07) L.bush(s, x, 0.222, 0.022 + s.rnd(0, 0.014), 0.44);
        L.palm(s, V * 0.14, 0.24, 0.2, -0.1);
        L.palm(s, V * 0.98, 0.24, 0.22, 0.1);
      }),
      sea([4, 9], { ramp: PAINT.river, y: [0.04, 0.32], wave: 0.5 }),
      afloat(0.66, -V * 0.12, 0.17, 0.13, 0.08, PAINT.wood, (s) => A.coracle(s, 0, 0.17, 0.12, 0.5), { drift: 0.05, bob: 0.003, turn: 0.04 }),
      sheet(0.76, 0.42, PAINT.stone, (s) => {
        s.fill(under(L.ridge(s, { y: 0.1, amp: 0.006, freq: 4, seed: 3, add: (x) => 0.05 / (1 + Math.exp(-(x - V * 0.3) * 22)) })), 0.3);
        J.chariot(s, V * 0.72, 0.138, 0.24, 0.5);
      }, { deep: 0.5 }),
      sheet(0.8, 0.4, PAINT.rock, (s) => L.boulders(s, -V * 0.98, 0.09, 0.08, 5, 0.46), { deep: 0.6 }),
      folks(o, -V * 0.3, 0.104),
      frontLeaves(V, { h: 0.28, left: 0.8, right: 1.05 }),
    ],
  },
  mysuru: {
    horizon: 0.35,
    faces: 170,
    moon: [-0.5, 0.55],
    birds: { n: 9, y: 0.58, z: 0.4, size: 0.017, speed: 0.026 },
    layers: (o, W, V) => {
      // On a wide picture the palace stands to the right, clear of the name, and the hill moves to the left.
      const P = V > 0.62 ? V * 0.36 : 0;
      const hill = P ? -V * 0.62 : V * 0.75;
      return [
      sky(0.56, 0.4),
      ridge(0.1, PAINT.haze, 0.34, 0.02, 14, { mist: 0.6, top: 0.62, add: L.bump(hill, 0.3, 0.17), draw: (s, at) => B.gopuram(s, hill, at(hill) - 0.006, 0.06, 4, 0.7) }),
      words(o, V),
      sheet(0.32, 0.44, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.47), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.055) L.bush(s, x + s.rnd(-0.01, 0.01), 0.24, 0.044 + s.rnd(0, 0.016), 0.5 + s.rnd(-0.1, 0.1));
      }, { mist: [0.35, 0.36, 0.2] }),
      sheet(0.5, 0.74, PAINT.palace, (s) => J.lightPalace(s, P, 0.228, Math.min(1.02, V * 2 * 0.98), 0.58), { air: 0.45 }),
      sheet(0.64, 0.34, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.23, amp: 0.004, freq: 3, seed: 3 })), 0.62);
        s.fill(poly([[P - 0.05, 0.234], [P + 0.05, 0.234], [P + 0.2, -0.2], [P - 0.2, -0.2]]), 0.98);
        for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) L.bush(s, P + sd * (0.13 + i * 0.08), 0.19, 0.022 + i * 0.003, 0.42);
      }),
      sheet(0.78, 0.6, PAINT.ink, (s) => {
        // Lamp posts along the drive.
        for (const sd of [-1, 1]) for (const [k, h] of [[0.42, 0.13], [0.86, 0.2]] as const) {
          const x = sd * V * k;
          s.fill(rect(x - 0.003, 0.1, 0.006, h), 0.4);
          s.glow(path((p) => p.arc(x, 0.1 + h + 0.012, 0.013, 0, 6.29)), 0.92, 0.95);
          s.fill(rect(x - 0.012, 0.1 + h - 0.004, 0.024, 0.004), 0.4);
        }
      }, { deep: 0.5 }),
      folks(o, V * 0.1, 0.105),
      frontLeaves(V, { h: 0.22 }),
      ];
    },
  },
  mahabalipuram: {
    horizon: 0.37,
    faces: 95,
    moon: [-0.45, 0.53],
    birds: { n: 6, y: 0.53, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.52, 0.66),
      words(o, V),
      sea([0, 9], { y: [0.05, 0.37] }),
      afloat(0.36, -0.2, 0.31, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.31, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      sheet(0.52, 0.8, PAINT.stone, (s) => {
        s.fill(under(L.ridge(s, { y: 0.0, amp: 0.008, freq: 6, seed: 5, add: (x) => 0.225 / (1 + Math.exp(-(x + V * 0.02) * 30)) })), 0.34);
        J.shoreTemple(s, V * 0.52, 0.218, 0.44, 0.52);
      }, { air: 0.4 }),
      sheet(0.6, 0.44, PAINT.rock, (s) => {
        for (const [x, y, r] of [[-V * 0.12, 0.165, 0.036], [V * 0.02, 0.18, 0.03], [V * 1.1, 0.2, 0.05]] as const) L.boulders(s, x, y, r, 5, 0.5);
      }),
      sheet(0.74, 0.32, PAINT.sand, (s) => shore(s, V, W, 1), { deep: 0.6 }),
      sheet(0.78, 0.8, PAINT.palm, (s) => {
        L.palm(s, V * 1.02, 0.11, 0.46, -0.06);
        L.palm(s, V * 1.18, 0.11, 0.38, 0.02);
      }, { sway: 0.005, deep: 0.8 }),
      folks(o, -V * 0.26, 0.104),
      frontLeaves(V, { h: 0.22, kind: 'palm', left: 1, right: 0.8 }),
    ],
  },
  udaipur: {
    horizon: 0.38,
    faces: 265,
    moon: [-0.3, 0.56],
    birds: { n: 7, y: 0.58, z: 0.4, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.58, 0.2),
      ridge(0.1, PAINT.haze, 0.44, 0.045, 24, { mist: 0.75, top: 0.68, freq: 3 }),
      words(o, V),
      ridge(0.22, PAINT.blueHill, 0.39, 0.035, 35, { mist: 0.65, top: 0.6, freq: 3.4 }),
      lake(0.05, 0.345, [0, 3], [0.2, 0.72]),
      sheet(0.44, 0.52, PAINT.marble, (s) => J.lakePalace(s, -V * 0.1, 0.262, Math.min(0.66, V * 1.5), 0.62), { air: 0.55 }),
      lake(0.05, 0.345, [2, 6], [0.2, 0.72]),
      // The city palace climbing the near shore.
      sheet(0.62, 0.66, PAINT.stone, (s) => {
        const x0 = V * 0.52;
        s.fill(poly([[x0, -0.2], [x0, 0.3], [W, 0.34], [W, -0.2]]), 0.6);
        for (let i = 0; i < 4; i++) {
          const x = x0 + 0.05 + i * 0.1;
          const h = 0.2 + (i % 2) * 0.05;
          J.riverHouse(s, x, 0.16, 0.09, h, 0.62 + (i % 2) * 0.1);
          I.cupola(s, x, 0.16 + h + 0.006, 0.045, 0.7);
        }
        for (let i = 0; i < 6; i++) s.fill(rect(x0 - 0.02 - i * 0.012, 0.0, W, 0.16 - i * 0.012), 0.5 + (i % 2) * 0.24);
      }, { deep: 0.5, air: 0.3 }),
      afloat(0.7, -V * 0.42, 0.146, 0.2, 0.08, PAINT.boat, (s) => A.shikaraBoat(s, 0, 0.146, 0.2, 0.4), { drift: 0.05, bob: 0.003 }),
      folks(o, V * 0.16, 0.104),
      frontLeaves(V, { h: 0.22, left: 1, right: 0.7 }),
    ],
  },
  agra: {
    horizon: 0.35,
    faces: 175,
    moon: [0.36, 0.56],
    birds: { n: 8, y: 0.55, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.53, 0.06),
      sheet(0.1, 0.46, PAINT.haze, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.54), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.05) L.bush(s, x, 0.31, 0.03 + s.rnd(0, 0.014), 0.44);
      }, { mist: [0.5, 0.38, 0.28] }),
      words(o, V),
      sheet(0.36, 0.84, PAINT.marble, (s) => B.mughal(s, 0, 0.262, 0.4, { minarets: 4 }), { air: 0.55 }),
      sheet(0.48, 0.44, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.468), 0.46);
        for (let x = -W / 2; x < W / 2; x += 0.055) if (Math.abs(x) > 0.1) L.bush(s, x, 0.25, 0.026 + s.rnd(0, 0.012), 0.42);
      }),
      sheet(0.6, 0.44, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.25, amp: 0.002, freq: 3, seed: 3 })), 0.66);
        s.fill(poly([[-0.075, 0.252], [0.075, 0.252], [0.34, -0.2], [-0.34, -0.2]]), 0.98);
        // Cypress rows running to the gate.
        for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) {
          const u = i / 5;
          const x = sd * (0.105 + u * u * 0.24);
          const y = 0.244 - u * u * 0.12;
          const h = 0.05 + u * 0.09;
          s.fill(path((p) => p.ellipse(x, y + h * 0.5, h * 0.15, h * 0.56, 0, 0, 6.29)), 0.16);
          s.fill(path((p) => p.ellipse(x - h * 0.05, y + h * 0.52, h * 0.06, h * 0.44, 0, 0, 6.29)), 0.4);
        }
      }),
      // The long pool.
      sheet(0.64, 0.3, PAINT.lake, (s) => {
        const p = poly([[-0.026, 0.242], [0.026, 0.242], [0.15, 0.02], [-0.15, 0.02]]);
        s.fill(p, 0.6);
        s.inside(p, () => {
          for (let i = 0; i < 12; i++) s.fill(rect(-0.2, 0.235 - i * i * 0.0016, 0.4, 0.0016 + i * 0.0004), 0.95);
          s.fill(poly([[-0.01, 0.25], [0.01, 0.25], [0.05, 0], [-0.05, 0]]), 0.98);
        });
      }, { deep: 0.5 }),
      folks(o, -V * 0.42, 0.105),
      frontLeaves(V, { h: 0.22, left: 0.7, right: 1 }),
    ],
  },
  varanasi: {
    horizon: 0.36,
    faces: 95,
    moon: [-0.5, 0.56],
    birds: { n: 9, y: 0.58, z: 0.42, size: 0.018, speed: 0.03 },
    layers: (o, W, V) => [
      sky(0.58, 0.82),
      sheet(0.12, 0.62, PAINT.haze, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.09, i++) J.riverHouse(s, x + 0.04, 0.3, 0.085, 0.08 + s.rnd(0, 0.1), 0.44 + (i % 2) * 0.1);
      }, { mist: [0.6, 0.46, 0.3] }),
      words(o, V),
      kites([{ x: -V * 0.7, y: 0.58, w: 0.026, tone: 0.55 }, { x: V * 0.3, y: 0.61, w: 0.024, tone: 0.16 }]),
      sheet(0.34, 0.74, PAINT.temple, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.12, i++) J.riverHouse(s, x + 0.05, 0.31, 0.105, 0.1 + ((i * 7) % 5) * 0.028, 0.4 + (i % 3) * 0.12);
        B.shikhara(s, V * 0.5, 0.31, 0.32, 0.6);
        B.shikhara(s, -V * 0.42, 0.31, 0.23, 0.5);
        B.shikhara(s, V * 1.02, 0.31, 0.24, 0.5, false);
      }, { mist: [0.3, 0.42, 0.3], air: 0.55 }),
      sheet(0.48, 0.42, PAINT.stone, (s) => J.ghats(s, -W / 2, W / 2, 0.19, 0.335, 0.46), { air: 0.45 }),
      sheet(0.54, 0.42, PAINT.bloom, (s) => {
        for (const [x, y, h] of [[-V * 0.74, 0.22, 0.08], [-V * 0.3, 0.205, 0.1], [V * 0.16, 0.226, 0.075], [V * 0.44, 0.2, 0.105], [V * 0.84, 0.218, 0.085]] as const) J.parasol(s, x, y, h, 0.8, x > 0 ? 0.2 : -0.18);
        // People on the steps.
        for (let i = 0; i < Math.round(W * 26); i++) {
          const x = s.rnd(-W / 2, W / 2);
          const y = s.rnd(0.19, 0.3);
          const t = s.pick([0.05, 0.3, 0.95]);
          s.fill(path((p) => p.ellipse(x, y + 0.009, 0.0042, 0.0095, 0, 0, 6.29)), t);
          s.fill(path((p) => p.arc(x, y + 0.021, 0.0034, 0, 6.29)), 0.05);
        }
      }, { deep: 0.4 }),
      sea([4, 9], { ramp: PAINT.river, y: [0.04, 0.33], wave: 0.5 }),
      // Little lamps set floating at dusk.
      sheet(0.64, 0.24, PAINT.ochre, (s) => {
        for (let i = 0; i < 22; i++) {
          const y = s.rnd(0.1, 0.182);
          const k = 1.5 - (y - 0.1) * 8;
          const x = s.rnd(-W / 2, W / 2);
          s.fill(path((p) => p.ellipse(x, y, 0.0075 * k, 0.003 * k, 0, 0, 6.29)), 0.2);
          s.glow(path((p) => p.ellipse(x, y + 0.006 * k, 0.0028 * k, 0.006 * k, 0, 0, 6.29)), 0.3 + s.r() * 0.7, 0.96);
        }
      }, { deep: 0.4, air: 0.2 }),
      afloat(0.7, -V * 0.2, 0.146, 0.26, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.146, 0.26, { people: 3, tone: 0.3 }), { drift: 0.06, bob: 0.003 }),
      folks(o, V * 0.36, 0.104),
      frontLeaves(V, { h: 0.18, left: 1, right: 0.6 }),
    ],
  },
  jaisalmer: {
    horizon: 0.36,
    faces: 268,
    moon: [-0.45, 0.54],
    birds: { n: 5, y: 0.57, z: 0.4, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.58, 0.46),
      ridge(0.1, PAINT.dune, 0.35, 0.015, 24, { mist: 0.65, top: 0.5 }),
      words(o, V),
      sheet(0.3, 0.74, PAINT.gold, (s) => {
        // The fort rising out of its own hill.
        const x = V * 0.34;
        const hill = under(L.ridge(s, { y: 0.29, amp: 0.004, freq: 4, seed: 6, add: (px) => 0.14 * Math.exp(-(((px - x) / 0.36) ** 4)) }));
        s.fill(hill, 0.3);
        for (let i = 0; i < 9; i++) J.riverHouse(s, x - 0.22 + i * 0.055, 0.45, 0.05, 0.05 + ((i * 5) % 4) * 0.018, 0.5 + (i % 2) * 0.12);
        B.shikhara(s, x + 0.05, 0.46, 0.13, 0.6, false);
        for (let i = 0; i < 10; i++) {
          const bx = x - 0.3 + i * 0.0667;
          s.fill(poly([[bx - 0.036, 0.38], [bx + 0.036, 0.38], [bx + 0.03, 0.478], [bx - 0.03, 0.478]]), 0.56);
          s.fill(poly([[bx + 0.008, 0.38], [bx + 0.036, 0.38], [bx + 0.03, 0.478], [bx + 0.008, 0.478]]), 0.34);
          for (let k = 0; k < 4; k++) s.fill(rect(bx - 0.028 + k * 0.016, 0.478, 0.009, 0.009), 0.7);
          s.glow(rect(bx - 0.008, 0.44, 0.007, 0.016), 0.3 + s.r() * 0.6, 0.1);
        }
      }, { mist: [0.35, 0.4, 0.28], air: 0.6 }),
      sheet(0.46, 0.42, PAINT.dune, (s) => dunes(s, [{ x: -V * 0.75, y: 0.33, w: 0.42 }, { x: V * 0.95, y: 0.31, w: 0.46 }, { x: V * 0.1, y: 0.27, w: 0.4 }], 0.2, 0.5), { mist: [0.3, 0.3, 0.16] }),
      sheet(0.56, 0.46, PAINT.wood, (s) => {
        for (const [x, y, h, r] of [[-V * 0.42, 0.246, 0.12, 1], [-V * 0.1, 0.24, 0.12, 0], [V * 0.2, 0.244, 0.115, 1]] as const) J.camel(s, x, y, h, 1, !!r, 0.44);
        s.line(path((p) => {
          p.moveTo(-V * 0.42 + 0.06, 0.34);
          p.quadraticCurveTo(-V * 0.25, 0.31, -V * 0.1 - 0.03, 0.32);
          p.moveTo(-V * 0.1 + 0.06, 0.33);
          p.quadraticCurveTo(V * 0.06, 0.305, V * 0.2 - 0.03, 0.32);
        }), 0.0016, 0.3);
      }, { deep: 0.5 }),
      sheet(0.68, 0.34, PAINT.dune, (s) => dunes(s, [{ x: V * 0.5, y: 0.25, w: 0.62 }, { x: -V * 0.8, y: 0.21, w: 0.52 }], 0.06, 0.46), { deep: 0.6 }),
      sheet(0.76, 0.5, PAINT.tent, (s) => {
        J.campTent(s, V * 0.74, 0.17, 0.24, 0.7);
        if (wide(V)) J.campTent(s, V * 0.34, 0.16, 0.18, 0.7);
      }, { deep: 0.4, air: 0.3 }),
      folks(o, -V * 0.24, 0.106),
      frontLeaves(V, { h: 0.2, kind: 'grass' }),
    ],
  },

  // ---------- the Sahyadris ----------
  lonavala: {
    horizon: 0.4,
    faces: 262,
    moon: [-0.3, 0.57],
    birds: { n: 6, y: 0.59, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.3),
      sheet(0.1, 0.72, PAINT.haze, (s) => mesas(s, [{ x: -V * 0.9, y: 0.56, w: 0.3 }, { x: V * 0.3, y: 0.52, w: 0.34 }], 0.34), { mist: [0.75, 0.5, 0.34] }),
      words(o, V),
      sheet(0.26, 0.7, PAINT.sahyadri, (s) => {
        mesas(s, [{ x: V * 0.86, y: 0.6, w: 0.42 }, { x: -V * 0.5, y: 0.47, w: 0.34 }], 0.28);
        B.wall(s, V * 0.86 - 0.12, V * 0.86 + 0.13, 0.592, 0.592, 0.024, { towers: 3, tone: 0.86 });
      }, { mist: [0.55, 0.44, 0.24], air: 0.7 }),
      sheet(0.32, 0.56, PAINT.falls, (s) => {
        J.falls(s, V * 0.52, 0.28, 0.44, 0.05);
        J.falls(s, -V * 0.5 + 0.06, 0.27, 0.4, 0.03);
      }, { air: 0.5 }),
      clouds(0.36, [{ y: 0.3, w: 0.5, at: 0.4, v: 0.003 }]),
      ridge(0.44, PAINT.greenHill, 0.265, 0.03, 43, { mist: 0.4, top: 0.48, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.045) L.bush(s, x, at(x) - 0.02, 0.026 + s.rnd(0, 0.014), 0.42 + s.rnd(-0.1, 0.1));
      } }),
      sheet(0.58, 0.4, PAINT.stone, (s) => {
        // The railway into the tunnel.
        J.viaduct(s, -W / 2, V * 0.16, 0.12, 0.13, Math.max(3, Math.round(W * 4)), 0.42);
        const hill = path((p) => {
          p.moveTo(V * 0.04, -0.1);
          p.quadraticCurveTo(V * 0.1, 0.36, V * 0.6, 0.33);
          p.lineTo(W, 0.36);
          p.lineTo(W, -0.1);
          p.closePath();
        });
        s.fill(hill, 0.2);
        s.fill(path((p) => p.arc(V * 0.2, 0.256, 0.042, 0, Math.PI)), 0.9);
        s.fill(path((p) => p.arc(V * 0.2, 0.254, 0.032, 0, Math.PI)), 0.0);
      }, { deep: 0.5 }),
      sheet(0.6, 0.4, PAINT.train, (s) => J.toyTrain(s, V * 0.02, 0.248, 0.042, 6), { deep: 0.4 }),
      sheet(0.72, 0.5, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.17, amp: 0.02, freq: 2.4, seed: 17, add: L.bump(V * 0.8, 0.3, 0.05) })), 0.5);
        for (let i = 0; i < 9; i++) L.bush(s, -W / 2 + ((i + 0.5) * W) / 9, 0.15, 0.034, 0.36);
      }, { deep: 0.7 }),
      folks(o, V * 0.3, 0.11),
      frontLeaves(V, { h: 0.24, left: 1, right: 0.85 }),
    ],
  },
  mahabaleshwar: {
    horizon: 0.42,
    faces: 262,
    moon: [0.2, 0.58],
    birds: { n: 6, y: 0.6, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.62, 0.62),
      sheet(0.08, 0.74, PAINT.haze, (s) => mesas(s, [{ x: V * 0.8, y: 0.57, w: 0.34 }, { x: -V * 0.3, y: 0.53, w: 0.36 }], 0.36), { mist: [0.8, 0.52, 0.36] }),
      words(o, V),
      sheet(0.2, 0.66, PAINT.blueHill, (s) => mesas(s, [{ x: -V * 0.95, y: 0.52, w: 0.38 }, { x: V * 0.4, y: 0.48, w: 0.36 }], 0.3), { mist: [0.65, 0.46, 0.28] }),
      clouds(0.26, [{ y: 0.35, w: 0.44, at: 0.62, v: 0.003 }]),
      sheet(0.34, 0.6, PAINT.sahyadri, (s) => mesas(s, [{ x: V * 0.95, y: 0.45, w: 0.44 }, { x: -V * 0.45, y: 0.4, w: 0.42 }], 0.2), { mist: [0.45, 0.36, 0.16], air: 0.7 }),
      clouds(0.4, [{ y: 0.25, w: 0.5, at: 0.15, v: 0.0036 }]),
      ridge(0.52, PAINT.greenHill, 0.2, 0.03, 47, { mist: 0.3, top: 0.4, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.045) L.bush(s, x, at(x) - 0.02, 0.028 + s.rnd(0, 0.014), 0.42);
      } }),
      sheet(0.7, 0.5, PAINT.redRock, (s) => {
        // The viewpoint and its railing.
        s.fill(poly([[-W / 2, -0.2], [-W / 2, 0.19], [-V * 0.1, 0.178], [V * 0.06, 0.15], [V * 0.1, -0.2]]), 0.42);
        for (let i = 0; i < 13; i++) s.fill(rect(-V * 1.1 + i * V * 0.088, 0.176, 0.004, 0.05), 0.95);
        s.fill(rect(-V * 1.2, 0.222, V * 1.2, 0.005), 0.95);
        s.fill(rect(-V * 1.2, 0.2, V * 1.2, 0.003), 0.95);
      }, { deep: 0.6 }),
      sheet(0.8, 0.46, PAINT.bloom, (s) => {
        // Strawberry baskets by the road.
        for (const x of [V * 0.62, V * 0.86]) {
          for (let i = 0; i < 12; i++) s.fill(path((p) => {
            const px = x - 0.036 + (i % 6) * 0.0144 + (i > 5 ? 0.007 : 0);
            const py = 0.156 + (i > 5 ? 0.012 : 0);
            p.moveTo(px - 0.007, py + 0.006);
            p.quadraticCurveTo(px, py + 0.012, px + 0.007, py + 0.006);
            p.quadraticCurveTo(px + 0.004, py - 0.006, px, py - 0.01);
            p.quadraticCurveTo(px - 0.004, py - 0.006, px - 0.007, py + 0.006);
          }), 0.5 + s.rnd(-0.1, 0.1));
          s.fill(poly([[x - 0.05, 0.156], [x + 0.05, 0.156], [x + 0.038, 0.108], [x - 0.038, 0.108]]), 0.95);
        }
      }, { deep: 0.4 }),
      folks(o, -V * 0.42, 0.112),
      frontLeaves(V, { h: 0.24, left: 0.8, right: 1 }),
    ],
  },
  igatpuri: {
    horizon: 0.4,
    faces: 262,
    moon: [-0.35, 0.57],
    birds: { n: 6, y: 0.59, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.06),
      sheet(0.1, 0.72, PAINT.haze, (s) => mesas(s, [{ x: V * 0.7, y: 0.55, w: 0.36 }, { x: -V * 0.7, y: 0.52, w: 0.3 }], 0.34), { mist: [0.75, 0.5, 0.34] }),
      words(o, V),
      sheet(0.24, 0.66, PAINT.sahyadri, (s) => mesas(s, [{ x: -V * 0.2, y: 0.47, w: 0.42 }, { x: V * 1.2, y: 0.5, w: 0.3 }], 0.28), { mist: [0.55, 0.42, 0.24], air: 0.7 }),
      sheet(0.36, 0.54, PAINT.gold, (s) => {
        // The golden pagoda above the lake.
        J.chorten(s, V * 0.52, 0.3, 0.2, 0.6);
        s.fill(rect(-W / 2, 0.29, W, 0.02), 0.02);
      }, { air: 0.5 }),
      ridge(0.4, PAINT.greenHill, 0.31, 0.014, 53, { mist: 0.35, top: 0.44, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.045) L.bush(s, x, at(x) - 0.02, 0.022 + s.rnd(0, 0.012), 0.42);
      } }),
      lake(0.06, 0.29, [0, 6]),
      sheet(0.72, 0.5, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.12, amp: 0.016, freq: 2.6, seed: 37, add: L.bump(-V * 0.9, 0.24, 0.09) })), 0.5);
        for (let i = 0; i < 6; i++) L.bush(s, -V * 1.2 + i * 0.08, 0.17 - i * 0.012, 0.036, 0.38);
      }, { deep: 0.7 }),
      sheet(0.76, 0.34, PAINT.tent, (s) => {
        L.tent(s, V * 0.52, 0.115, 0.095, 0.7);
        L.tent(s, V * 0.86, 0.12, 0.08, 0.3);
      }, { deep: 0.4 }),
      folks(o, -V * 0.1, 0.106),
      frontLeaves(V, { h: 0.22, kind: 'grass' }),
    ],
  },

  // ---------- the north ----------
  rishikesh: {
    horizon: 0.42,
    faces: 230,
    moon: [0.1, 0.58],
    birds: { n: 6, y: 0.6, z: 0.36, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.62, 0.36),
      ridge(0.08, PAINT.haze, 0.5, 0.05, 101, { mist: 0.8, top: 0.76, freq: 3 }),
      words(o, V),
      ridge(0.2, PAINT.blueHill, 0.42, 0.03, 57, { mist: 0.65, top: 0.72, add: (x) => 0.12 * Math.min(1, Math.abs(x) / V) ** 2 }),
      ridge(0.32, PAINT.greenHill, 0.33, 0.02, 63, { mist: 0.5, top: 0.66, add: (x) => 0.14 * Math.min(1.1, Math.abs(x) / V) ** 2.4, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.036) L.bush(s, x, at(x) - 0.022, 0.024 + s.rnd(0, 0.016), 0.42 + s.rnd(-0.1, 0.1));
      } }),
      sheet(0.42, 0.74, PAINT.temple, (s) => {
        // The tall temple by the bridge, storey on storey.
        const x = V * 0.76;
        for (let i = 0; i < 8; i++) {
          const w = 0.15 - i * 0.012;
          s.fill(rect(x - w / 2, 0.3 + i * 0.033, w, 0.034), 0.4 + (i % 2) * 0.2);
          s.fill(rect(x - w * 0.56, 0.33 + i * 0.033, w * 1.12, 0.005), 0.95);
          for (let k = 0; k < 5; k++) s.glow(rect(x - w * 0.42 + k * w * 0.18, 0.306 + i * 0.033, w * 0.09, 0.018), 0.3 + s.r() * 0.7, 0.1);
        }
        B.shikhara(s, x, 0.562, 0.1, 0.6, false);
        for (let i = 0; i < 4; i++) J.riverHouse(s, -V * (0.98 - i * 0.2), 0.3, 0.075, 0.07 + (i % 2) * 0.03, 0.5 + (i % 2) * 0.16);
        s.fill(rect(-W / 2, -0.1, W * 0.36, 0.41), 0.3);
        s.fill(rect(V * 0.5, -0.1, W, 0.41), 0.3);
      }, { air: 0.5, mist: [0.2, 0.36, 0.26] }),
      sea([0, 5], { ramp: PAINT.lagoon, y: [0.04, 0.31], strips: 8, wave: 0.8 }),
      sheet(0.54, 0.72, PAINT.steel, (s) => J.ropeBridge(s, -V * 0.72, V * 0.62, 0.345, 0.24, 0.42), { air: 0.4 }),
      sea([4, 8], { ramp: PAINT.lagoon, y: [0.04, 0.31], strips: 8, wave: 1 }),
      afloat(0.68, 0, 0.158, 0.2, 0.1, PAINT.bloom, (s) => raft(s, 0, 0.158, 0.2), { speed: 0.012, bob: 0.006, turn: 0.05 }),
      sheet(0.78, 0.36, PAINT.rock, (s) => {
        L.boulders(s, -V * 0.96, 0.08, 0.06, 5, 0.5);
        L.boulders(s, V * 0.98, 0.08, 0.05, 5, 0.5);
      }, { deep: 0.6 }),
      folks(o, -V * 0.24, 0.104),
      frontLeaves(V, { h: 0.22, left: 0.9, right: 1 }),
    ],
  },
  mussoorie: {
    horizon: 0.44,
    faces: 20,
    moon: [0.3, 0.6],
    birds: { n: 5, y: 0.6, z: 0.36, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.63, 0.7),
      sheet(0.08, 0.78, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.9, 0.6, 0.3], [-0.3, 0.585, 0.26], [0.3, 0.62, 0.32], [0.95, 0.6, 0.3]], V), { base: 0.44, snow: 0.5, seed: 5 }), { mist: [0.7, 0.52, 0.42] }),
      words(o, V),
      ridge(0.2, PAINT.blueHill, 0.43, 0.035, 67, { mist: 0.7, top: 0.62 }),
      ridge(0.34, PAINT.greenHill, 0.38, 0.02, 71, { mist: 0.45, top: 0.7, freq: 2, add: L.bump(V * 0.5, 0.34, 0.06), draw: (s, at) => pines(s, at, W, 0.03, 0.07) }),
      sheet(0.42, 0.62, PAINT.town, (s) => J.hillTown(s, (x) => 0.43 + 0.06 * Math.exp(-(((x - V * 0.5) / 0.34) ** 2)), -V * 1.1, V * 1.2, { rows: 4, size: 0.05, tone: 0.72 }), { air: 0.5, mist: [0.3, 0.38, 0.24] }),
      afloat(0.48, -V * 0.2, 0.52, 0.05, 0.06, PAINT.bloom, (s) => {
        // Cable car.
        s.fill(rect(-0.002, 0.548, 0.004, 0.03), 0.1);
        s.fill(path((p) => {
          p.moveTo(-0.022, 0.52);
          p.quadraticCurveTo(-0.024, 0.55, -0.01, 0.551);
          p.lineTo(0.01, 0.551);
          p.quadraticCurveTo(0.024, 0.55, 0.022, 0.52);
          p.closePath();
        }), 0.5);
        s.glow(rect(-0.015, 0.529, 0.03, 0.013), 0.9, 0.12);
      }, { speed: 0.008, bob: 0.001, turn: 0.02 }),
      ridge(0.56, PAINT.forest, 0.22, 0.03, 73, { top: 0.56, draw: (s, at) => pines(s, at, W, 0.045, 0.17, 0.46) }),
      ridge(0.72, PAINT.tea, 0.15, 0.012, 79, { top: 0.3, deep: 0.7, draw: (s) => L.road(s, [[V * 1.2, 0.16], [V * 0.3, 0.14], [-V * 0.2, 0.09], [0, -0.1]], 0.02, 0.12, 1) }),
      folks(o, V * 0.3, 0.106),
      frontLeaves(V, { h: 0.24, kind: 'pine', left: 1, right: 0.7 }),
    ],
  },
  shimla: {
    horizon: 0.44,
    faces: 255,
    moon: [-0.42, 0.58],
    birds: { n: 6, y: 0.6, z: 0.36, size: 0.017, speed: 0.024 },
    snow: true,
    layers: (o, W, V) => [
      sky(0.62, 0.14),
      sheet(0.08, 0.72, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.7, 0.58, 0.32], [0.1, 0.56, 0.3], [0.9, 0.6, 0.34]], V), { base: 0.42, snow: 0.5, seed: 9 }), { mist: [0.75, 0.5, 0.4] }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.4, 0.03, 83, { mist: 0.6, top: 0.62, draw: (s, at) => pines(s, at, W, 0.024, 0.06) }),
      sheet(0.4, 0.78, PAINT.ochre, (s) => {
        s.fill(under(L.ridge(s, { y: 0.4, amp: 0.012, freq: 2, seed: 4, add: L.bump(V * 0.44, 0.3, 0.05) })), 0.1);
        J.hillChurch(s, V * 0.42, 0.435, 0.28, 0.72);
        for (const x of [-0.7, -0.42, 0.98]) B.house(s, V * x, 0.405, 0.085, { floors: 2, roof: 0.6 });
      }, { air: 0.4 }),
      sheet(0.46, 0.5, PAINT.town, (s) => J.hillTown(s, (x) => 0.405 + 0.03 * Math.exp(-(((x - V * 0.44) / 0.3) ** 2)), -W / 2, W / 2, { rows: 4, size: 0.058, tone: 0.56, roof: 0.02, snow: true }), { air: 0.4, mist: [0.3, 0.3, 0.14] }),
      ridge(0.6, PAINT.forest, 0.17, 0.03, 89, { top: 0.62, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.075) L.pine(s, x + s.rnd(-0.02, 0.02), at(x) - 0.02, s.rnd(0.14, 0.26), 0.48);
      } }),
      ridge(0.74, PAINT.snow, 0.13, 0.01, 97, { top: 0.24, deep: 0.5, tone: 0.6 }),
      folks(o, -V * 0.32, 0.104),
      frontLeaves(V, { h: 0.24, kind: 'pine', left: 0.7, right: 1 }),
    ],
  },
  manali: {
    horizon: 0.42,
    faces: 350,
    moon: [-0.2, 0.6],
    birds: { n: 4, y: 0.6, z: 0.36, size: 0.017, speed: 0.022 },
    snow: true,
    layers: (o, W, V) => [
      sky(0.6, 0.4),
      sheet(0.08, 0.82, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.75, 0.66, 0.36], [0.05, 0.6, 0.3], [0.72, 0.7, 0.4]], V), { base: 0.38, snow: 0.5, seed: 12 }), { mist: [0.5, 0.48, 0.38] }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.39, 0.03, 103, { mist: 0.6, top: 0.62, add: (x) => 0.05 * (Math.abs(x) / V) ** 2, draw: (s, at) => pines(s, at, W, 0.022, 0.06) }),
      ridge(0.36, PAINT.forest, 0.31, 0.02, 107, { mist: 0.4, top: 0.62, add: (x) => 0.05 * (Math.abs(x) / V) ** 2, draw: (s, at) => pines(s, at, W, 0.032, 0.12, 0.46) }),
      sheet(0.48, 0.7, PAINT.wood, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.45), 0.14);
        J.tierTemple(s, V * 0.44, 0.246, 0.36, 3, 0.6, { flare: 0.012, steps: 2 });
      }, { deep: 0.4, air: 0.5 }),
      sheet(0.56, 0.6, PAINT.forest, (s) => {
        for (const [x, h] of [[-V * 0.98, 0.34], [-V * 0.74, 0.27], [-V * 0.16, 0.18], [V * 0.98, 0.32]] as Pt[]) L.pine(s, x, 0.22, h, 0.5);
        s.fill(rect(-W / 2, -0.2, W, 0.43), 0.4);
      }),
      sea([3, 7], { ramp: PAINT.lagoon, y: [0.05, 0.28], strips: 7, wave: 0.9 }),
      sheet(0.76, 0.3, PAINT.snow, (s) => {
        s.fill(under(L.ridge(s, { y: 0.11, amp: 0.012, freq: 3, seed: 5, add: L.bump(V * 0.9, 0.2, 0.05) })), 0.6);
        L.boulders(s, -V * 0.7, 0.12, 0.028, 5, 0.3);
      }, { deep: 0.5 }),
      folks(o, -V * 0.18, 0.105),
      frontLeaves(V, { h: 0.26, kind: 'pine', left: 1, right: 0.75 }),
    ],
  },
  ladakh: {
    horizon: 0.4,
    faces: 200,
    moon: [-0.35, 0.58],
    layers: (o, W, V) => [
      sky(0.6, 0.66),
      sheet(0.08, 0.78, PAINT.brownPeak, (s) => L.peaks(s, spread([[-0.8, 0.62, 0.4], [-0.1, 0.56, 0.34], [0.62, 0.66, 0.44], [1.2, 0.6, 0.36]], V), { base: 0.36, snow: 0.575, seed: 21 }), { mist: [0.5, 0.46, 0.36] }),
      words(o, V),
      sheet(0.24, 0.6, PAINT.redRock, (s) => L.peaks(s, spread([[-1.0, 0.48, 0.44], [-0.2, 0.42, 0.36], [0.5, 0.45, 0.4]], V), { base: 0.33, seed: 31, jag: 0.016 }), { mist: [0.5, 0.4, 0.32], air: 0.8 }),
      lake(0.1, 0.34, [0, 6], [0.24, 0.62]),
      sheet(0.5, 0.74, PAINT.rock, (s) => {
        const x = V * 0.74;
        const hill = under(L.ridge(s, { y: 0.12, amp: 0.012, freq: 6, seed: 9, add: (px) => 0.24 * Math.exp(-(((px - x) / 0.26) ** 2)) }));
        s.fill(hill, 0.5);
        s.inside(hill, () => {
          for (let i = 0; i < 12; i++) s.fill(poly([[x - 0.3 + i * 0.05, 0.36 - Math.abs(i - 6) * 0.012], [x - 0.27 + i * 0.05, 0.1], [x - 0.32 + i * 0.05, 0.1]]), i % 2 ? 0.26 : 0.68);
        });
      }, { air: 0.5 }),
      sheet(0.53, 0.72, PAINT.gompa, (s) => J.gompa(s, V * 0.74, 0.3, 0.42, 0.8), { air: 0.35 }),
      sheet(0.66, 0.4, PAINT.sand, (s) => s.fill(under(L.ridge(s, { y: 0.15, amp: 0.01, freq: 3, seed: 41 })), 0.42), { deep: 0.5 }),
      sheet(0.7, 0.42, PAINT.white, (s) => {
        for (const [x, h] of [[-V * 0.86, 0.17], [-V * 0.62, 0.13], [-V * 0.42, 0.105]] as Pt[]) J.chorten(s, x, 0.145, h, 0.75);
      }, { deep: 0.4, air: 0.3 }),
      sheet(0.8, 0.62, PAINT.flags, (s) => {
        L.flags(s, [-V - 0.1, 0.5], [V * 0.3, 0.29], 0.07, 0.034, 17);
        L.flags(s, [V * 0.1, 0.27], [V + 0.12, 0.42], 0.06, 0.03, 12);
      }, { sway: 0.006, deep: 0.35, air: 0.2 }),
      folks(o, V * 0.08, 0.105),
      frontLeaves(V, { h: 0.18, kind: 'grass' }),
    ],
  },
  gangtok: {
    horizon: 0.44,
    faces: 300,
    moon: [-0.5, 0.6],
    birds: { n: 5, y: 0.6, z: 0.36, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.22),
      sheet(0.08, 0.86, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.85, 0.6, 0.34], [-0.25, 0.64, 0.3], [0.42, 0.72, 0.42], [1.05, 0.62, 0.32]], V), { base: 0.42, snow: 0.47, seed: 27 }), { mist: [0.6, 0.52, 0.42] }),
      words(o, V),
      ridge(0.2, PAINT.blueHill, 0.43, 0.035, 109, { mist: 0.7, top: 0.64 }),
      clouds(0.25, [{ y: 0.42, w: 0.46, at: 0.66, v: 0.003 }]),
      ridge(0.32, PAINT.greenHill, 0.38, 0.02, 113, { mist: 0.45, top: 0.6, add: L.bump(-V * 0.5, 0.34, 0.06) }),
      sheet(0.4, 0.62, PAINT.town, (s) => J.hillTown(s, (x) => 0.41 + 0.06 * Math.exp(-(((x + V * 0.5) / 0.34) ** 2)), -V * 1.2, V * 1.1, { rows: 5, size: 0.05, tone: 0.72 }), { air: 0.5, mist: [0.3, 0.36, 0.18] }),
      ridge(0.52, PAINT.forest, 0.225, 0.02, 127, { top: 0.4, add: L.bump(V * 0.7, 0.28, 0.06), draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.05) L.bush(s, x, at(x) - 0.024, 0.028, 0.42);
      } }),
      sheet(0.6, 0.6, PAINT.gompa, (s) => {
        J.gompa(s, V * 0.62, 0.225, 0.34, 0.8);
        J.chorten(s, V * 0.1, 0.18, 0.12, 0.8);
      }, { air: 0.3, deep: 0.4 }),
      ridge(0.72, PAINT.tea, 0.16, 0.014, 131, { top: 0.26, deep: 0.7 }),
      sheet(0.8, 0.66, PAINT.flags, (s) => {
        L.flags(s, [-V - 0.1, 0.55], [V * 0.2, 0.31], 0.06, 0.034, 17);
        // Tall white prayer flags on poles.
        for (const [x, h] of [[-V * 0.8, 0.3], [-V * 0.62, 0.26]] as Pt[]) {
          s.fill(rect(x - 0.002, 0.12, 0.004, h), 0.05);
          s.fill(rect(x + 0.002, 0.2, 0.022, h - 0.09), 0.97);
        }
      }, { sway: 0.005, deep: 0.35, air: 0.2 }),
      folks(o, V * 0.16, 0.106),
      frontLeaves(V, { h: 0.24, left: 0.7, right: 1 }),
    ],
  },
  darjeeling: {
    horizon: 0.44,
    faces: 350,
    moon: [-0.45, 0.6],
    birds: { n: 5, y: 0.6, z: 0.34, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.5),
      sheet(0.08, 0.86, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.7, 0.62, 0.36], [0.06, 0.72, 0.42], [0.55, 0.64, 0.3], [1.05, 0.6, 0.34]], V), { base: 0.42, snow: 0.46, seed: 33 }), { mist: [0.6, 0.52, 0.42] }),
      words(o, V),
      ridge(0.2, PAINT.blueHill, 0.44, 0.035, 137, { mist: 0.75, top: 0.64 }),
      clouds(0.25, [{ y: 0.43, w: 0.5, at: 0.3, v: 0.003 }, { y: 0.4, w: 0.4, at: 0.8, v: 0.0026 }]),
      sheet(0.36, 0.52, PAINT.tea, (s) => {
        L.rows(s, V * 0.9, 0.12, 0.48, 0.3, { tilt: -0.26, n: 14, tone: 0.56 });
        L.rows(s, -V * 0.7, 0.1, 0.52, 0.27, { tilt: 0.24, n: 13, tone: 0.48 });
        s.fill(rect(-W / 2, -0.2, W, 0.36), 0.5);
      }, { mist: [0.4, 0.4, 0.2] }),
      sheet(0.5, 0.5, PAINT.forest, (s) => {
        s.fill(under(L.ridge(s, { y: 0.236, amp: 0.002, freq: 2, seed: 3 })), 0.44);
        s.fill(rect(-W / 2, 0.234, W, 0.006), 0.95);
        for (const [x, h] of [[-V * 0.92, 0.22], [V * 0.92, 0.2]] as Pt[]) L.pine(s, x, 0.23, h, 0.5);
      }),
      afloat(0.56, V * 0.1, 0.24, 0.66, 0.16, PAINT.train, (s) => {
        J.toyTrain(s, 0.2, 0.24, 0.092, 3);
        J.steam(s, 0.24, 0.32, 0.046, 0.97);
      }, { speed: 0.018, bob: 0.0003, turn: 0 }),
      sheet(0.7, 0.36, PAINT.tea, (s) => {
        L.rows(s, -V * 0.4, -0.05, 0.62, 0.275, { tilt: 0.16, n: 15, tone: 0.38 });
        L.rows(s, V * 0.95, -0.05, 0.5, 0.26, { tilt: -0.24, n: 14, tone: 0.34 });
        s.fill(rect(-W / 2, -0.2, W, 0.22), 0.34);
      }, { deep: 0.7 }),
      folks(o, -V * 0.28, 0.112),
      frontLeaves(V, { h: 0.22, kind: 'grass' }),
    ],
  },
  shillong: {
    horizon: 0.42,
    faces: 200,
    moon: [0.4, 0.57],
    birds: { n: 5, y: 0.59, z: 0.34, size: 0.017, speed: 0.022 },
    layers: (o, W, V) => [
      sky(0.6, 0.02),
      ridge(0.1, PAINT.haze, 0.49, 0.045, 139, { mist: 0.85, top: 0.7 }),
      words(o, V),
      sheet(0.24, 0.7, PAINT.greenHill, (s) => {
        // A plateau that stops at a cliff.
        const top = L.ridge(s, { y: 0.44, amp: 0.012, freq: 3, seed: 6, add: (x) => 0.1 / (1 + Math.exp(-(x - V * 0.05) * 40)) - 0.1 / (1 + Math.exp((x + V * 0.8) * 40)) });
        const p = under(top);
        s.fill(p, 0.5);
        const at = L.heightOf(top);
        s.inside(p, () => {
          for (let i = 0; i < 40; i++) {
            const x = -W / 2 + (W * (i + s.r())) / 40;
            s.fill(poly([[x - 0.004, at(x) - 0.03], [x + 0.004, at(x) - 0.03], [x + 0.002, at(x) - s.rnd(0.1, 0.24)], [x - 0.002, at(x) - 0.1]]), s.rnd(0.14, 0.86));
          }
        });
        for (let x = -W / 2; x < W / 2; x += 0.038) L.bush(s, x, at(x) - 0.022, 0.022 + s.rnd(0, 0.012), 0.38);
      }, { mist: [0.55, 0.42, 0.2] }),
      sheet(0.32, 0.66, PAINT.falls, (s) => {
        J.falls(s, V * 0.62, 0.24, 0.545, 0.075);
        J.falls(s, V * 0.24, 0.24, 0.53, 0.036);
        J.falls(s, -V * 0.36, 0.24, 0.45, 0.045);
      }, { air: 0.5 }),
      sheet(0.46, 0.5, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.44), 0.42);
        for (let x = -W / 2; x < W / 2; x += 0.05) L.bush(s, x, 0.21, 0.034 + s.rnd(0, 0.022), 0.46 + s.rnd(-0.1, 0.1));
      }, { mist: [0.3, 0.32, 0.14] }),
      sea([3, 7], { ramp: PAINT.lagoon, y: [0.05, 0.25], strips: 7, wave: 0.6 }),
      sheet(0.68, 0.98, PAINT.root, (s) => J.rootBridge(s, -V * 0.84, V * 0.84, 0.225, 0.3, 0.5), { deep: 0.5, air: 0.3 }),
      sheet(0.72, 0.42, PAINT.people, (s) => {
        // Two people half-way over.
        for (const [x, h] of [[-0.03, 0.062], [0.02, 0.058]] as Pt[]) L.person(s, x, 0.186, h, x < 0 ? 'pack' : 'hat');
      }, { deep: 0.4 }),
      folks({ ...o, people: o.people ?? 4 }, V * 0.34, 0.104),
      frontLeaves(V, { h: 0.28, left: 1.05, right: 0.95 }),
    ],
  },
  shantiniketan: {
    horizon: 0.36,
    faces: 262,
    moon: [-0.1, 0.55],
    birds: { n: 9, y: 0.57, z: 0.4, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.56, 0.6),
      ridge(0.1, PAINT.haze, 0.36, 0.008, 149, { mist: 0.5, top: 0.6, draw: (s, at) => {
        // Toddy palms on the edge of the plain.
        for (let i = 0; i < Math.round(W * 11); i++) {
          const x = -W / 2 + ((i + s.r()) * W) / Math.round(W * 11);
          const h = 0.1 + s.rnd(0, 0.07);
          s.fill(rect(x - 0.002, at(x), 0.004, h), 0.36);
          for (let k = 0; k < 11; k++) s.line(poly([[x, at(x) + h], [x + Math.cos((k / 10) * 3.7 - 0.28) * 0.022, at(x) + h + Math.sin((k / 10) * 3.7 - 0.28) * 0.022]], false), 0.0034, 0.36);
        }
      } }),
      words(o, V),
      kites([{ x: -V * 0.55, y: 0.53, w: 0.03, tone: 0.55 }]),
      ridge(0.34, PAINT.olive, 0.31, 0.01, 151, { mist: 0.35, top: 0.46, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.055) L.bush(s, x, at(x) - 0.02, 0.028 + s.rnd(0, 0.014), 0.42);
      } }),
      sheet(0.46, 0.4, PAINT.gold, (s) => {
        s.fill(under(L.ridge(s, { y: 0.27, amp: 0.006, freq: 2, seed: 5 })), 0.56);
        for (let i = 0; i < 9; i++) s.fill(rect(-W / 2, 0.255 - i * 0.02, W, 0.0035), 0.24);
        for (let i = 0; i < 200; i++) s.fill(rect(s.rnd(-W / 2, W / 2), s.rnd(0.12, 0.262), 0.0024, 0.01), s.r() > 0.5 ? 0.98 : 0.16);
      }, { mist: [0.3, 0.32, 0.2] }),
      sheet(0.56, 0.5, PAINT.hut, (s) => {
        J.hut(s, -V * 0.46, 0.215, 0.26, 0.6);
        J.hut(s, -V * 0.98, 0.225, 0.2, 0.56);
      }, { deep: 0.4, air: 0.4 }),
      sheet(0.66, 0.34, PAINT.redRock, (s) => {
        // The red path.
        s.fill(under(L.ridge(s, { y: 0.195, amp: 0.008, freq: 2.4, seed: 12 })), 0.5);
        L.road(s, [[-V * 0.2, 0.2], [V * 0.1, 0.17], [-V * 0.05, 0.12], [V * 0.2, 0.02], [V * 0.2, -0.1]], 0.02, 0.16, 0.95);
      }, { deep: 0.6 }),
      sheet(0.76, 0.96, PAINT.bloom, (s) => L.leafTree(s, V * 0.86, 0.13, 0.48, { tone: 0.6, leaf: 0.065, spread: 1.2 }), { sway: 0.003, deep: 0.45, air: 0.3 }),
      folks(o, V * 0.06, 0.106),
      frontLeaves(V, { h: 0.22, kind: 'grass' }),
    ],
  },
  // ---------- a few more people ask for ----------
  kashmir: {
    horizon: 0.42,
    faces: 60,
    moon: [-0.4, 0.58],
    birds: { n: 5, y: 0.59, z: 0.34, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.34),
      sheet(0.08, 0.8, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.8, 0.6, 0.36], [0.0, 0.64, 0.36], [0.75, 0.6, 0.38]], V), { base: 0.4, snow: 0.48, seed: 39 }), { mist: [0.65, 0.5, 0.4] }),
      words(o, V),
      ridge(0.22, PAINT.blueHill, 0.4, 0.035, 157, { mist: 0.65, top: 0.62 }),
      sheet(0.32, 0.6, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.565), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.026) s.fill(path((p) => p.ellipse(x + s.rnd(-0.006, 0.006), 0.4, 0.009, s.rnd(0.05, 0.075), 0, 0, 6.29)), 0.46 + s.rnd(-0.12, 0.16));
      }, { mist: [0.35, 0.42, 0.34] }),
      lake(0.05, 0.36, [0, 2], [0.24, 0.72]),
      sheet(0.42, 0.5, PAINT.wood, (s) => {
        for (const [x, w] of [[-V * 0.62, 0.3], [V * 0.4, 0.34]] as Pt[]) houseBoatWood(s, x, 0.3, w);
        if (wide(V)) houseBoatWood(s, -V * 0.1, 0.305, 0.28);
      }, { air: 0.5, deep: 0.3 }),
      lake(0.05, 0.36, [2, 6], [0.24, 0.72]),
      afloat(0.62, V * 0.1, 0.17, 0.36, 0.13, PAINT.bloom, (s) => A.shikaraBoat(s, 0, 0.17, 0.35, 0.3), { drift: 0.05, bob: 0.003 }),
      sheet(0.76, 0.24, PAINT.leaf, (s) => {
        for (let i = 0; i < Math.round(W * 13); i++) {
          const x = -W / 2 + ((i + s.r()) * W) / Math.round(W * 13);
          const y = 0.1 + s.rnd(0, 0.03);
          s.fill(path((p) => p.ellipse(x, y, 0.03, 0.007, 0, 0, 6.29)), 0.5 + s.rnd(-0.1, 0.2));
          if (i % 3 === 0) for (let k = 0; k < 5; k++) s.fill(path((p) => p.ellipse(x + (k - 2) * 0.005, y + 0.012, 0.0045, 0.012, (k - 2) * -0.4, 0, 6.29)), 0.98);
        }
      }, { deep: 0.5 }),
      folks(o, -V * 0.36, 0.1),
      frontLeaves(V, { h: 0.24, left: 0.9, right: 1 }),
    ],
  },
  amritsar: {
    horizon: 0.35,
    faces: 270,
    moon: [-0.42, 0.54],
    birds: { n: 8, y: 0.57, z: 0.4, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.55, 0.56),
      words(o, V),
      sheet(0.24, 0.5, PAINT.white, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.6), 0.56);
        for (let i = 0; i < Math.round(W * 26); i++) s.glow(path((p) => {
          const x = -W / 2 + ((i + 0.5) * W) / Math.round(W * 26);
          p.moveTo(x - 0.012, 0.33);
          p.lineTo(x - 0.012, 0.36);
          p.arc(x, 0.36, 0.012, Math.PI, 0, true);
          p.lineTo(x + 0.012, 0.33);
          p.closePath();
        }), 0.3 + s.r() * 0.7, 0.16);
        s.fill(rect(-W / 2, 0.385, W, 0.008), 0.98);
        for (const x of [-V * 0.9, -V * 0.3, V * 0.3, V * 0.9]) I.cupola(s, x, 0.4, 0.05, 0.6);
      }, { mist: [0.4, 0.4, 0.3], air: 0.7 }),
      lake(0.05, 0.325, [0, 3], [0.3, 0.72]),
      sheet(0.52, 0.6, PAINT.gold, (s) => A.goldTemple(s, V * 0.1, 0.225, Math.min(0.62, V * 1.5), 0.56), { air: 0.3 }),
      lake(0.05, 0.325, [3, 6], [0.3, 0.72]),
      sheet(0.72, 0.2, PAINT.marble, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.325), 0.62);
        for (let i = 0; i < Math.round(W * 12); i++) s.fill(poly([[-W / 2 + i / 12, 0.125], [-W / 2 + i / 12 + 0.042, 0.125], [-W / 2 + i / 12 + 0.06, 0.05], [-W / 2 + i / 12 - 0.01, 0.05]]), i % 2 ? 0.98 : 0.3);
      }, { deep: 0.5 }),
      folks(o, -V * 0.34, 0.106),
      frontLeaves(V, { h: 0.2, left: 0.7, right: 1 }),
    ],
  },
  jodhpur: {
    horizon: 0.36,
    faces: 265,
    moon: [-0.5, 0.56],
    birds: { n: 9, y: 0.58, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.58, 0.28),
      ridge(0.1, PAINT.haze, 0.38, 0.02, 163, { mist: 0.6, top: 0.52 }),
      words(o, V),
      sheet(0.28, 0.74, PAINT.redRock, (s) => {
        const x = V * 0.42;
        const hill = under(L.ridge(s, { y: 0.3, amp: 0.008, freq: 6, seed: 6, rough: 2, add: (px) => 0.17 * Math.exp(-(((px - x) / 0.36) ** 4)) }));
        s.fill(hill, 0.3);
        s.inside(hill, () => {
          for (let i = 0; i < 18; i++) s.fill(poly([[x - 0.4 + i * 0.046, 0.48], [x - 0.375 + i * 0.046, 0.48], [x - 0.38 + i * 0.046, 0.3], [x - 0.41 + i * 0.046, 0.32]]), i % 2 ? 0.14 : 0.5);
        });
        for (let i = 0; i < 8; i++) {
          const h = 0.075 + ((i * 3) % 4) * 0.02;
          J.riverHouse(s, x - 0.25 + i * 0.072, 0.462, 0.07, h, 0.54 + (i % 2) * 0.12);
          if (i % 2) I.cupola(s, x - 0.25 + i * 0.072, 0.468 + h, 0.034, 0.66);
        }
      }, { mist: [0.3, 0.4, 0.28], air: 0.6 }),
      // The blue houses.
      sheet(0.46, 0.44, PAINT.blueTown, (s) => {
        for (let r = 0; r < 3; r++) for (let x = -W / 2, i = 0; x < W / 2; x += 0.085, i++) J.riverHouse(s, x + 0.04 + (r % 2) * 0.03, 0.3 - r * 0.05, 0.082, 0.045 + s.rnd(0, 0.03), 0.44 + ((i + r) % 3) * 0.16);
      }, { mist: [0.25, 0.36, 0.2], air: 0.5 }),
      sheet(0.6, 0.36, PAINT.blueTown, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.12, i++) J.riverHouse(s, x + 0.05, 0.13, 0.115, 0.07 + s.rnd(0, 0.04), 0.4 + (i % 3) * 0.14);
      }, { deep: 0.5, air: 0.4 }),
      kites([{ x: -V * 0.6, y: 0.53, w: 0.03, tone: 0.55 }]),
      folks(o, -V * 0.24, 0.106),
      frontLeaves(V, { h: 0.2, kind: 'grass' }),
    ],
  },
  kutch: {
    horizon: 0.33,
    faces: 262,
    moon: [-0.1, 0.52],
    birds: { n: 9, y: 0.54, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.52, 0.44),
      ridge(0.1, PAINT.blueHill, 0.335, 0.006, 167, { mist: 0.5, top: 0.46, add: L.bump(V * 0.7, 0.3, 0.05) }),
      words(o, V),
      sheet(0.3, 0.38, PAINT.snow, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.525), 0.56);
        // Cracked salt, getting bigger as it comes closer.
        for (let r = 0; r < 9; r++) {
          const y = 0.318 - 0.0038 * r * r - 0.004 * r;
          const k = 0.02 + r * 0.012;
          s.line(path((p) => {
            p.moveTo(-W / 2, y);
            for (let x = -W / 2, i = 0; x < W / 2 + k; x += k, i++) p.lineTo(x, y + (i % 2 ? 0.0024 : -0.0024) * (1 + r * 0.4));
          }), 0.0008 + r * 0.0003, 0.2);
          for (let x = -W / 2, i = 0; x < W / 2; x += k, i++) if ((i + r) % 2) s.line(poly([[x, y], [x + k * 0.2, y - 0.0076 * r - 0.007]], false), 0.0008 + r * 0.0003, 0.2);
        }
      }, { mist: [0.3, 0.33, 0.25] }),
      sheet(0.5, 0.52, PAINT.tent, (s) => {
        J.campTent(s, V * 0.62, 0.24, 0.24, 0.72);
        J.campTent(s, V * 0.2, 0.262, 0.15, 0.6);
        J.campTent(s, V * 1.08, 0.255, 0.18, 0.66);
      }, { air: 0.4, deep: 0.4 }),
      sheet(0.62, 0.42, PAINT.wood, (s) => {
        J.camel(s, -V * 0.62, 0.196, 0.15, 1, true, 0.44);
        J.camel(s, -V * 0.2, 0.206, 0.13, 1, false, 0.44);
      }, { deep: 0.5 }),
      folks(o, V * 0.1, 0.104),
      frontLeaves(V, { h: 0.18, kind: 'grass' }),
    ],
  },
  kanyakumari: {
    horizon: 0.37,
    faces: 180,
    moon: [-0.42, 0.52],
    birds: { n: 6, y: 0.52, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.53, 0.2),
      words(o, V),
      sea([0, 4], { y: [0.05, 0.37] }),
      sheet(0.42, 0.72, PAINT.stone, (s) => {
        const x = V * 0.3;
        s.fill(under(L.ridge(s, { y: 0.16, amp: 0.006, freq: 9, seed: 4, add: (px) => 0.13 * Math.exp(-(((px - x) / 0.24) ** 6)) + 0.115 * Math.exp(-(((px - V * 1.02) / 0.1) ** 6)) })), 0.24);
        s.fill(rect(x - 0.18, 0.285, 0.36, 0.03), 0.7);
        s.fill(rect(x - 0.13, 0.315, 0.26, 0.08), 0.5);
        for (let i = 0; i < 7; i++) s.glow(rect(x - 0.115 + i * 0.034, 0.322, 0.018, 0.052), 0.4 + s.r() * 0.6, 0.12);
        s.fill(rect(x - 0.14, 0.393, 0.28, 0.01), 0.92);
        s.fill(path((p) => {
          p.moveTo(x - 0.075, 0.403);
          p.bezierCurveTo(x - 0.075, 0.47, x - 0.04, 0.5, x, 0.5);
          p.bezierCurveTo(x + 0.04, 0.5, x + 0.075, 0.47, x + 0.075, 0.403);
          p.closePath();
        }), 0.42);
        B.finial(s, x, 0.496, 0.05, 1);
        // The poet's statue, standing on its own rock.
        const q = V * 1.02;
        s.fill(poly([[q - 0.05, 0.27], [q + 0.05, 0.27], [q + 0.038, 0.38], [q - 0.038, 0.38]]), 0.6);
        s.fill(path((p) => {
          p.moveTo(q - 0.026, 0.38);
          p.quadraticCurveTo(q - 0.034, 0.5, q - 0.02, 0.55);
          p.quadraticCurveTo(q, 0.57, q + 0.02, 0.55);
          p.quadraticCurveTo(q + 0.034, 0.5, q + 0.026, 0.38);
          p.closePath();
        }), 0.44);
        s.fill(path((p) => p.ellipse(q, 0.585, 0.014, 0.019, 0, 0, 6.29)), 0.5);
      }, { air: 0.5 }),
      sea([4, 9], { y: [0.05, 0.37] }),
      afloat(0.62, -V * 0.42, 0.19, 0.22, 0.12, PAINT.ferry, (s) => ferry(s, 0, 0.19, 0.22), { speed: 0.008, bob: 0.004 }),
      sheet(0.8, 0.36, PAINT.rock, (s) => {
        L.boulders(s, V * 0.92, 0.08, 0.055, 5, 0.5);
        L.boulders(s, -V * 1.0, 0.08, 0.045, 5, 0.46);
      }, { deep: 0.6 }),
      folks(o, V * 0.1, 0.104),
      frontLeaves(V, { h: 0.22, kind: 'palm', left: 1, right: 0.8 }),
    ],
  },
  nainital: {
    horizon: 0.42,
    faces: 200,
    moon: [0.26, 0.58],
    birds: { n: 5, y: 0.59, z: 0.34, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.12),
      ridge(0.1, PAINT.haze, 0.48, 0.05, 173, { mist: 0.8, top: 0.7 }),
      words(o, V),
      ridge(0.24, PAINT.greenHill, 0.4, 0.02, 179, { mist: 0.5, top: 0.66, add: (x) => 0.12 * (Math.abs(x) / V) ** 1.6, draw: (s, at) => pines(s, at, W, 0.026, 0.07) }),
      sheet(0.36, 0.6, PAINT.town, (s) => J.hillTown(s, (x) => 0.39 + 0.1 * (Math.abs(x) / V) ** 1.6, -W / 2, W / 2, { rows: 3, size: 0.05, tone: 0.74 }), { air: 0.5, mist: [0.3, 0.42, 0.3] }),
      lake(0.05, 0.345, [0, 3], [0.3, 0.72]),
      afloat(0.52, V * 0.36, 0.24, 0.12, 0.13, PAINT.boat, (s) => B.boat(s, 0, 0.24, 0.12, { sail: true, tone: 0.4 }), { drift: 0.06 }),
      afloat(0.52, -V * 0.4, 0.246, 0.1, 0.11, PAINT.boat, (s) => B.boat(s, 0, 0.246, 0.1, { sail: true, tone: 0.4 }), { drift: 0.05, phase: 2 }),
      lake(0.05, 0.345, [3, 6], [0.3, 0.72]),
      afloat(0.68, -V * 0.08, 0.15, 0.19, 0.08, PAINT.boat, (s) => B.boat(s, 0, 0.15, 0.19, { people: 2, tone: 0.34 }), { drift: 0.05, phase: 1 }),
      sheet(0.78, 0.78, PAINT.forest, (s) => {
        L.pine(s, V * 1.0, 0.08, 0.56, 0.5);
        L.pine(s, V * 0.78, 0.07, 0.38, 0.44);
      }),
      folks(o, V * 0.24, 0.104),
      frontLeaves(V, { h: 0.24, kind: 'pine', left: 0.9, right: 0 }),
    ],
  },
  wild: {
    horizon: 0.36,
    faces: 262,
    moon: [0.3, 0.55],
    birds: { n: 8, y: 0.56, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.56, 0.64),
      ridge(0.1, PAINT.haze, 0.4, 0.04, 181, { mist: 0.7, top: 0.62 }),
      words(o, V),
      ridge(0.24, PAINT.greenHill, 0.34, 0.02, 191, { mist: 0.5, top: 0.54, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.04) L.bush(s, x, at(x) - 0.022, 0.032 + s.rnd(0, 0.022), 0.42 + s.rnd(-0.1, 0.1));
      } }),
      lake(0.14, 0.3, [0, 5], [0.3, 0.52]),
      sheet(0.5, 0.42, PAINT.slate, (s) => {
        J.elephant(s, -V * 0.22, 0.2, 0.15, 1, false, 0.42);
        J.elephant(s, V * 0.1, 0.2, 0.08, 1, true, 0.46);
      }, { deep: 0.4, air: 0.4 }),
      sheet(0.58, 0.44, PAINT.gold, (s) => {
        s.fill(under(L.ridge(s, { y: 0.19, amp: 0.008, freq: 3, seed: 7 })), 0.42);
        L.grass(s, -W / 2, W / 2, () => 0.185, 0.075, Math.round(W * 150), 0.5);
      }, { deep: 0.5, sway: 0.003 }),
      sheet(0.68, 0.86, PAINT.leaf, (s) => {
        L.leafTree(s, V * 0.86, 0.13, 0.54, { tone: 0.5, leaf: 0.07, spread: 1.3 });
        L.leafTree(s, -V * 1.08, 0.13, 0.44, { tone: 0.46, leaf: 0.075, spread: 1.2 });
      }, { sway: 0.003 }),
      folks(o, V * 0.16, 0.106),
      frontLeaves(V, { h: 0.26, left: 1, right: 0.8 }),
    ],
  },
};

// ---------- small shared pieces ----------
/** Mountains given in shares of the half-width, so wide screens get the same skyline. */
export function spread(list: number[][], V: number) {
  const k = Math.max(1, V / 0.5);
  return list.map(([x, y, w]) => ({ x: x * V * 1.08, y, w: w * k }));
}
/** A rocky headland on the right, dropping into the sea. */
export function headland(s: Sheet, V: number, W: number, h: number) {
  const line = L.ridge(s, { y: 0.0, amp: 0.012, freq: 5, seed: 12, rough: 2, add: (x) => h / (1 + Math.exp(-(x - V * 0.3) * 34)) + 0.03 * Math.max(0, x - V * 0.3) });
  const at = L.heightOf(line);
  const p = under(line);
  s.fill(p, 0.5);
  s.inside(p, () => {
    // Beds of rock, tilted, with cracks between the blocks.
    for (let i = 0; i < 13; i++) {
      const y = 0.03 + i * 0.034;
      s.line(path((q) => {
        q.moveTo(V * 0.02, y - 0.016);
        for (let k = 1; k <= 9; k++) q.lineTo(V * 0.02 + k * 0.09, y + (s.r() - 0.5) * 0.012 + k * 0.002);
      }), 0.004 + s.r() * 0.004, i % 2 ? 0.16 : 0.24);
      s.line(path((q) => {
        q.moveTo(V * 0.02, y - 0.006);
        q.lineTo(W / 2, y + 0.024);
      }), 0.003, 0.76);
      for (let k = 0; k < 7; k++) {
        const x = V * 0.16 + s.r() * 0.6;
        s.fill(poly([[x, y + 0.02], [x + 0.006, y + 0.02], [x + 0.003, y - 0.014]]), 0.14);
      }
    }
    // The lit edge and the shade behind it.
    s.fill(poly([[V * 0.42, 0.5], [W, 0.5], [W, -0.1], [V * 0.5, -0.1], [V * 0.44, 0.14], [V * 0.5, 0.26]]), 0.34);
    for (let i = 0; i < 26; i++) {
      const x = V * s.rnd(0.44, 1.3);
      const y = s.rnd(0.03, 0.38);
      s.fill(poly([[x, y], [x + s.rnd(0.02, 0.06), y + 0.006], [x + s.rnd(0.02, 0.05), y - s.rnd(0.01, 0.03)], [x + 0.004, y - 0.016]]), s.rnd(0.14, 0.6));
    }
  });
  for (let x = V * 0.36; x < W / 2; x += 0.045) L.bush(s, x, at(x) - 0.012, 0.022 + s.rnd(0, 0.014), 0.16);
}
/** A red cliff whose top follows `h`: beds of rock, broken by gullies, with turf along the edge. */
export function cliff(s: Sheet, h: (x: number) => number, W: number, seed: number) {
  const line = L.ridge(s, { y: 0.0, amp: 0.01, freq: 9, seed, rough: 3, add: h });
  const at = L.heightOf(line);
  const p = under(line);
  s.fill(p, 0.52);
  s.inside(p, () => {
    const top = Math.max(...line.map(([, y]) => y));
    // Level beds, each a slightly different red.
    let y = top;
    let i = 0;
    while (y > -0.05) {
      const th = s.rnd(0.016, 0.042);
      const lo: Pt[] = [];
      const hi: Pt[] = [];
      for (let k = 0; k <= 24; k++) {
        const x = -W / 2 + (W * k) / 24;
        hi.push([x, y + (s.r() - 0.5) * 0.006]);
        lo.unshift([x, y - th + (s.r() - 0.5) * 0.008]);
      }
      s.fill(poly([...hi, ...lo]), [0.62, 0.4, 0.78, 0.5, 0.3][i % 5]);
      y -= th;
      i++;
    }
    // Gullies worn down the face.
    for (let k = 0; k < Math.round(W * 26); k++) {
      const x = -W / 2 + (W * (k + s.r())) / Math.round(W * 26);
      const t = at(x);
      if (t < 0.06) continue;
      const d = t * s.rnd(0.3, 0.95);
      const w = s.rnd(0.003, 0.008);
      s.fill(poly([[x - w, t], [x + w, t], [x + w * 1.6, t - d], [x - w * 0.4, t - d * 0.9]]), 0.2);
      s.fill(poly([[x - w, t], [x - w * 2.2, t], [x - w * 1.2, t - d * 0.8], [x - w * 0.4, t - d * 0.9]]), 0.86);
    }
  });
  // Turf hanging over the edge.
  s.line(path((q) => line.forEach(([x, y], k) => (k ? q.lineTo(x, y - 0.003) : q.moveTo(x, y - 0.003)))), 0.013, 0.06);
}
/** The beach in front: sand on one side, falling to the water on the other. side -1: sand left. */
export function shore(s: Sheet, V: number, W: number, side = -1) {
  const line = L.ridge(s, { y: 0.12, amp: 0.006, freq: 2, seed: 9, add: (x) => -0.12 / (1 + Math.exp(-(-side * x - V * 0.25) * 12)) + 0.03 * Math.exp(-(((x - side * V) / 0.2) ** 2)) });
  s.fill(under(line), 0.62);
  s.line(path((p) => line.forEach(([x, y], i) => (i ? p.lineTo(x, y - 0.012) : p.moveTo(x, y - 0.012)))), 0.004, 0.95);
  void W;
}
/** A small passenger ferry. w long. */
export function ferry(s: Sheet, x: number, y: number, w: number) {
  s.at(x, y, w, () => {
    s.fill(rect(-0.34, 0.08, 0.6, 0.12), 0.95);
    s.fill(rect(-0.28, 0.2, 0.44, 0.1), 0.95);
    for (let i = 0; i < 9; i++) s.glow(rect(-0.32 + i * 0.063, 0.11, 0.043, 0.055), 0.4 + s.r() * 0.6, 0.2);
    for (let i = 0; i < 6; i++) s.glow(rect(-0.26 + i * 0.068, 0.22, 0.046, 0.05), 0.4 + s.r() * 0.6, 0.2);
    s.fill(rect(-0.38, 0.19, 0.68, 0.014), 0.5);
    s.fill(rect(-0.31, 0.295, 0.5, 0.014), 0.5);
    s.fill(rect(-0.14, 0.31, 0.07, 0.1), 0.5);
    s.fill(rect(-0.14, 0.37, 0.07, 0.022), 0.95);
    const hull = path((p) => {
      p.moveTo(-0.46, 0.09);
      p.lineTo(0.42, 0.09);
      p.lineTo(0.52, 0.13);
      p.quadraticCurveTo(0.46, -0.03, 0.36, -0.06);
      p.lineTo(-0.4, -0.06);
      p.closePath();
    });
    s.fill(hull, 0.3);
    s.inside(hull, () => s.fill(rect(-0.6, 0.05, 1.2, 0.016), 0.96));
  });
}
/** A river raft with four paddlers. */
function raft(s: Sheet, x: number, y: number, w: number) {
  s.at(x, y, w, () => {
    for (let i = 0; i < 4; i++) {
      const px = -0.27 + i * 0.17;
      s.fill(path((p) => p.ellipse(px, 0.18, 0.042, 0.08, 0, 0, 6.29)), 0.06);
      s.fill(path((p) => p.ellipse(px, 0.19, 0.044, 0.05, 0, 0, 6.29)), 0.96);
      s.fill(path((p) => p.arc(px, 0.29, 0.034, 0, 6.29)), 0.96);
      s.line(poly([[px + 0.03, 0.2], [px + 0.13, -0.06]], false), 0.013, 0.06);
    }
    s.fill(path((p) => {
      p.moveTo(-0.5, 0.18);
      p.quadraticCurveTo(-0.44, 0.06, -0.34, 0.06);
      p.lineTo(0.34, 0.06);
      p.quadraticCurveTo(0.44, 0.06, 0.5, 0.18);
      p.quadraticCurveTo(0.52, -0.02, 0.34, -0.05);
      p.lineTo(-0.34, -0.05);
      p.quadraticCurveTo(-0.52, -0.02, -0.5, 0.18);
      p.closePath();
    }), 0.5);
    s.fill(rect(-0.34, 0.015, 0.68, 0.014), 0.96);
  });
}
/** A carved wooden houseboat moored on the lake. */
function houseBoatWood(s: Sheet, x: number, y: number, w: number) {
  s.at(x, y, w, () => {
    s.fill(rect(-0.5, -0.05, 1, 0.07), 0.3);
    s.fill(rect(-0.44, 0.02, 0.86, 0.19), 0.56);
    for (let i = 0; i < 9; i++) s.glow(rect(-0.4 + i * 0.088, 0.055, 0.056, 0.095), 0.3 + s.r() * 0.7, 0.14);
    for (let i = 0; i < 11; i++) s.fill(rect(-0.45 + i * 0.086, 0.02, 0.012, 0.19), 0.86);
    s.fill(poly([[-0.52, 0.2], [0.5, 0.2], [0.42, 0.29], [-0.44, 0.29]]), 0.2);
    for (let i = 0; i < 24; i++) s.fill(poly([[-0.51 + i * 0.042, 0.205], [-0.47 + i * 0.042, 0.205], [-0.49 + i * 0.042, 0.175]]), 0.86);
    s.fill(rect(-0.56, -0.02, 0.1, 0.012), 0.8);
  });
}
