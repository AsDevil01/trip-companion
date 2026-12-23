// For everywhere else: the kind of place it is, shaped by its name so no two look quite the same.
import * as A from './abroad';
import * as B from './built';
import * as I from './india';
import * as J from './india2';
import { afloat, clouds, dunes, folks, frontLeaves, kites, type Place, ridge, sea, sheet, sky, words } from './kit';
import * as L from './land';
import { PAINT } from './paints';
import { shore, spread } from './places';
import { path, poly, type Pt, rect, rng, under } from './sheet';

/** Choices that depend only on the place's name. */
const pick = (seed: number) => {
  const r = rng(seed || 1);
  return { r, n: (k: number) => Math.floor(r() * k), s: (base: number) => base + Math.floor(r() * 900), side: r() > 0.5 ? 1 : -1 };
};

/** Old stone: 0 a southern gateway tower, 1 a northern spire, 2 a fort gate. */
const heritage = (fixed: number | null): Place => ({
    horizon: 0.36,
    faces: 262,
    moon: [-0.4, 0.55],
    birds: { n: 8, y: 0.57, z: 0.4, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 5);
      const kind = fixed ?? k.n(3);
      return [
        sky(0.56, k.r()),
        ridge(0.1, PAINT.haze, 0.37, 0.03, k.s(359), { mist: 0.65, top: 0.56 }),
        words(o, V),
        sheet(0.32, 0.44, PAINT.forest, (s) => {
          s.fill(rect(-W / 2, -0.2, W, 0.48), 0.4);
          for (let x = -W / 2; x < W / 2; x += 0.055) L.bush(s, x, 0.25, 0.036 + s.rnd(0, 0.018), 0.48 + s.rnd(-0.1, 0.1));
        }, { mist: [0.45, 0.38, 0.2] }),
        sheet(0.48, 0.8, [PAINT.temple, PAINT.stone, PAINT.pink][kind], (s) => {
          if (kind === 0) {
            B.gopuram(s, V * 0.34, 0.225, 0.48, 7);
            B.gopuram(s, -V * 0.66, 0.24, 0.28, 5);
            B.wall(s, -W / 2, W / 2, 0.21, 0.21, 0.045, { towers: 0, tone: 0.5 });
          }
          if (kind === 1) {
            B.shikhara(s, V * 0.34, 0.225, 0.46, 0.52);
            B.shikhara(s, -V * 0.62, 0.23, 0.26, 0.5, false);
          }
          if (kind === 2) I.fortGate(s, V * 0.26, 0.225, 0.52, 0.52);
        }, { air: 0.45 }),
        sheet(0.62, 0.36, PAINT.sand, (s) => {
          s.fill(under(L.ridge(s, { y: 0.222, amp: 0.004, freq: 3, seed: k.s(5) })), 0.5);
          s.fill(poly([[V * 0.34 - 0.05, 0.226], [V * 0.34 + 0.05, 0.226], [V * 0.2 + 0.16, -0.2], [V * 0.2 - 0.2, -0.2]]), 0.95);
          for (let i = 0; i < 6; i++) if (Math.abs(-W / 2 + ((i + 0.5) * W) / 6 - V * 0.3) > 0.14) L.umbrella(s, -W / 2 + ((i + 0.5) * W) / 6, 0.17, 0.07, i % 2 ? 0.98 : 0.1, 0.1);
        }),
        sheet(0.8, 0.94, PAINT.bloom, (s) => L.leafTree(s, k.side < 0 ? -V - 0.02 : V + 0.05, 0.1, 0.5, { tone: 0.56, leaf: 0.06, spread: 1.15 }), { sway: 0.003, deep: 0.5, air: 0.4 }),
        folks(o, -V * 0.26, 0.105),
        frontLeaves(V, { h: 0.22, left: 0.8, right: 1 }),
      ];
    },
});

export const THEMES: Record<string, Place> = {
  'any:beach': {
    horizon: 0.36,
    faces: 262,
    moon: [-0.2, 0.52],
    birds: { n: 5, y: 0.52, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 1);
      const kind = k.n(4);
      const lagoon = k.r() > 0.5;
      const ramp = lagoon ? PAINT.lagoon : PAINT.sea;
      return [
        sky(0.51, k.r()),
        ridge(0.12, k.r() > 0.5 ? PAINT.greenHill : PAINT.blueHill, 0.325, 0.014, k.s(301), { mist: 0.6, top: 0.54, add: (x) => L.bump(V * (k.side * 0.8), 0.24, 0.1)(x) + L.bump(-V * k.side * 1.05, 0.16, 0.06)(x) }),
        words(o, V),
        sea([0, 5], { ramp }),
        afloat(0.34, -0.14, 0.3, 0.1, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.3, 0.1, { sail: true, tone: 0.4 }), { speed: 0.004 }),
        sheet(0.48, 0.78, kind === 0 ? PAINT.brick : kind === 1 ? PAINT.white : PAINT.palm, (s) => {
          const x = V * 0.62;
          const line = L.ridge(s, { y: 0.0, amp: 0.008, freq: 5, seed: k.s(5), add: (px) => 0.29 / (1 + Math.exp(-(px - V * 0.2) * 24)) });
          s.fill(under(line), 0.34);
          if (kind === 0) B.lighthouse(s, x, 0.28, 0.4, 0.9);
          if (kind === 1) B.church(s, x, 0.29, 0.32, 0.92, false);
          if (kind > 1) for (let i = 0; i < 6; i++) L.palm(s, V * (0.34 + i * 0.18), 0.27, 0.2 + s.rnd(0, 0.12), s.rnd(-0.14, 0.14), 0.46, 8);
        }, { air: 0.5 }),
        sheet(0.54, 0.74, PAINT.palm, (s) => {
          s.fill(under(L.ridge(s, { y: 0.0, amp: 0.006, freq: 5, seed: 8, add: (px) => 0.27 / (1 + Math.exp(-(px - V * 0.22) * 24)) })), 0.36);
          for (let i = 0; i < 9; i++) L.bush(s, V * (0.26 + i * 0.12), 0.245, 0.022 + s.rnd(0, 0.014), 0.44);
          L.palm(s, V * 0.36, 0.25, 0.26, -0.12);
          L.palm(s, V * 1.02, 0.25, 0.3, 0.08);
        }, { sway: 0.004 }),
        sea([5, 9], { ramp }),
        afloat(0.68, 0.02, 0.152, 0.2, 0.09, PAINT.boat, (s) => (kind % 2 ? A.longtail(s, 0, 0.152, 0.2) : B.boat(s, 0, 0.152, 0.2, { people: 2, tone: 0.3 })), { drift: 0.04, bob: 0.004 }),
        sheet(0.8, 0.34, PAINT.sand, (s) => {
          shore(s, V, W);
          L.umbrella(s, -V * 0.78, 0.13, 0.11, k.r() > 0.5 ? 0.98 : 0.1, -0.16);
        }, { deep: 0.6 }),
        folks(o, -V * 0.3, 0.116, { ground: false, add: (x) => -0.05 * Math.max(0, x + V * 0.3) }),
        sheet(0.94, 0.98, PAINT.palm, (s) => L.palm(s, -V - 0.04, 0.05, 0.58 + k.r() * 0.1, 0.1 + k.r() * 0.1, 0.5, 10), { sway: 0.006, deep: 0.85 }),
        frontLeaves(V, { h: 0.2, left: 0.8, right: 1 }),
      ];
    },
  },
  'any:hills': {
    horizon: 0.42,
    faces: 255,
    moon: [-0.2, 0.57],
    birds: { n: 6, y: 0.58, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 2);
      const kind = k.n(4);
      const water = k.r() > 0.6;
      const x0 = V * (0.3 + k.r() * 0.3) * k.side;
      return [
        sky(0.6, k.r()),
        ridge(0.1, PAINT.haze, 0.48, 0.055, k.s(311), { mist: 0.85, top: 0.74, freq: 2 + k.r() }),
        words(o, V),
        ridge(0.22, PAINT.blueHill, 0.42, 0.05, k.s(313), { mist: 0.75, top: 0.66, freq: 2.4 + k.r(), add: L.bump(V * k.side, 0.3, 0.06) }),
        ridge(0.34, PAINT.greenHill, 0.355, 0.035, k.s(317), { mist: 0.55, top: 0.62, freq: 2.6 + k.r(), draw: (s, at) => {
          for (let x = -W / 2; x < W / 2; x += 0.028) {
            if (kind % 2) L.bush(s, x, at(x) - 0.022, 0.02 + s.rnd(0, 0.016), 0.42);
            else L.pine(s, x, at(x) - 0.012, s.rnd(0.045, 0.08), 0.42);
          }
        } }),
        water
          ? sea([0, 6], { ramp: PAINT.lake, y: [0.08, 0.3], strips: 6, z: [0.4, 0.66], wave: 0.42 })
          : sheet(0.46, 0.5, PAINT.tea, (s) => {
              L.rows(s, V * k.side, 0.08, 0.48, 0.26, { tilt: -0.3 * k.side, n: 13, tone: 0.52 });
              L.rows(s, -V * k.side, 0.1, 0.5, 0.25, { tilt: 0.3 * k.side, n: 13, tone: 0.46 });
              s.fill(rect(-W / 2, -0.2, W, 0.34), 0.46);
            }, { mist: [0.45, 0.34, 0.14] }),
        sheet(0.54, 0.62, kind === 1 ? PAINT.ochre : PAINT.tile, (s) => {
          if (kind === 0) J.bungalow(s, x0, 0.29, 0.28);
          if (kind === 1) J.hillChurch(s, x0, 0.28, 0.24, 0.74);
          if (kind === 2) for (const d of [-0.1, 0.02, 0.13]) B.house(s, x0 + d, 0.28 - Math.abs(d) * 0.06, 0.09, { floors: 1, roof: 0.5, tone: 0.7 });
          if (kind === 3) J.bungalow(s, x0, 0.285, 0.2);
          s.fill(rect(-W / 2, -0.2, water ? 0 : W, 0.46), 0.04);
        }, { air: 0.45 }),
        sheet(0.6, 0.66, PAINT.forest, (s) => {
          if (water) s.fill(under(L.ridge(s, { y: 0.16, amp: 0.014, freq: 3, seed: k.s(3) })), 0.44);
          const base = water ? 0.14 : 0.22;
          for (const [x, h] of [[-V * 0.95, 0.34], [-V * 0.76, 0.24], [V * 0.92, 0.3], [V * 1.12, 0.36]] as Pt[]) {
            if (kind % 2) L.leafTree(s, x, base, h, { tone: 0.5, leaf: 0.085, spread: 0.75 });
            else L.pine(s, x, base, h, 0.5);
          }
        }, { sway: 0.003 }),
        sheet(0.72, 0.4, PAINT.tea, (s) => {
          if (water) return s.fill(under(L.ridge(s, { y: 0.13, amp: 0.01, freq: 3, seed: k.s(9) })), 0.5);
          L.rows(s, -V * 0.2 * k.side, 0.0, 0.62 + V * 0.2, 0.27, { tilt: 0.12, n: 14, tone: 0.4 });
          s.fill(rect(-W / 2, -0.2, W, 0.24), 0.4);
          L.road(s, [[V * 0.62, 0.255], [V * 0.2, 0.228], [V * 0.46, 0.18], [-V * 0.12, 0.13], [V * 0.1, 0.02], [V * 0.1, -0.1]], 0.012, 0.13, 1);
        }, { deep: 0.7 }),
        folks(o, V * 0.28 * -k.side, 0.11),
        frontLeaves(V, { h: 0.26, kind: kind % 2 ? 'banana' : 'grass', left: 0.95, right: 0.9 }),
      ];
    },
  },
  'any:snow': {
    horizon: 0.42,
    faces: 340,
    moon: [-0.35, 0.6],
    birds: { n: 4, y: 0.6, z: 0.36, size: 0.017, speed: 0.022 },
    snow: true,
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 3);
      const kind = k.n(3);
      const j = () => (k.r() - 0.5) * 0.2;
      return [
        sky(0.6, k.r()),
        sheet(0.08, 0.86, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.78 + j(), 0.6 + k.r() * 0.08, 0.36], [0.0 + j(), 0.58 + k.r() * 0.12, 0.34], [0.72 + j(), 0.6 + k.r() * 0.1, 0.38]], V), { base: 0.4, snow: 0.47, seed: k.s(63) }), { mist: [0.55, 0.5, 0.4] }),
        words(o, V),
        ridge(0.24, PAINT.blueHill, 0.4, 0.03, k.s(331), { mist: 0.6, top: 0.62, draw: (s, at) => {
          for (let x = -W / 2; x < W / 2; x += 0.022) L.pine(s, x, at(x) - 0.012, s.rnd(0.045, 0.075), 0.42);
        } }),
        ridge(0.36, PAINT.forest, 0.31, 0.022, k.s(337), { mist: 0.4, top: 0.56, draw: (s, at) => {
          for (let x = -W / 2; x < W / 2; x += 0.034) L.pine(s, x + s.rnd(-0.01, 0.01), at(x) - 0.012, s.rnd(0.09, 0.15), 0.46);
        } }),
        sheet(0.48, 0.66, kind === 1 ? PAINT.gompa : PAINT.wood, (s) => {
          s.fill(under(L.ridge(s, { y: 0.24, amp: 0.01, freq: 3, seed: k.s(7) })), kind === 1 ? 0.97 : 0.98);
          if (kind === 0) for (const [x, w] of [[V * 0.5, 0.28], [-V * 0.5, 0.2]] as Pt[]) A.chalet(s, x, 0.24, w, 0.5, true);
          if (kind === 1) J.gompa(s, V * 0.46, 0.235, 0.36, 0.8);
          if (kind === 2) J.tierTemple(s, V * 0.46, 0.24, 0.32, 3, 0.6, { flare: 0.014, steps: 2 });
        }, { deep: 0.4, air: 0.5 }),
        sheet(0.6, 0.58, PAINT.forest, (s) => {
          for (const [x, h] of [[-V * 0.96, 0.34], [-V * 0.72, 0.24], [V * 0.98, 0.32]] as Pt[]) L.pine(s, x, 0.18, h, 0.5);
        }),
        ridge(0.72, PAINT.snow, 0.17, 0.014, k.s(347), { top: 0.28, deep: 0.5, tone: 0.6 }),
        folks(o, -V * 0.2, 0.106),
        frontLeaves(V, { h: 0.24, kind: 'pine', left: 1, right: 0.75 }),
      ];
    },
  },
  'any:desert': {
    horizon: 0.36,
    faces: 265,
    moon: [-0.45, 0.54],
    birds: { n: 5, y: 0.57, z: 0.4, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 4);
      const fort = k.r() > 0.4;
      return [
        sky(0.58, k.r()),
        ridge(0.1, PAINT.dune, 0.36, 0.02, k.s(349), { mist: 0.65, top: 0.5 }),
        words(o, V),
        ridge(0.28, PAINT.gold, 0.31, 0.012, k.s(353), { mist: 0.45, top: 0.62, add: L.bump(V * 0.4, 0.26, 0.08), draw: (s, at) => {
          if (!fort) return;
          const x = V * 0.4;
          B.wall(s, x - 0.24, x + 0.24, at(x) - 0.03, at(x) - 0.03, 0.07, { towers: 5, tone: 0.58 });
          I.cupola(s, x - 0.06, at(x) + 0.05, 0.05, 0.7);
          I.cupola(s, x + 0.08, at(x) + 0.05, 0.06, 0.7);
        } }),
        sheet(0.46, 0.42, PAINT.dune, (s) => dunes(s, [{ x: -V * (0.6 + k.r() * 0.3), y: 0.33, w: 0.42 }, { x: V * (0.8 + k.r() * 0.3), y: 0.31, w: 0.46 }, { x: V * 0.1, y: 0.27, w: 0.4 }], 0.2, 0.5), { mist: [0.3, 0.3, 0.16] }),
        sheet(0.56, 0.46, PAINT.wood, (s) => {
          for (const [x, y, h, r] of [[-V * 0.4, 0.246, 0.12, 1], [-V * 0.06, 0.24, 0.12, 0]] as const) J.camel(s, x, y, h, 1, !!r, 0.44);
        }, { deep: 0.5 }),
        sheet(0.68, 0.34, PAINT.dune, (s) => dunes(s, [{ x: V * 0.5, y: 0.25, w: 0.62 }, { x: -V * 0.8, y: 0.21, w: 0.52 }], 0.06, 0.46), { deep: 0.6 }),
        sheet(0.76, 0.5, PAINT.tent, (s) => J.campTent(s, V * 0.72, 0.17, 0.22, 0.7), { deep: 0.4, air: 0.3 }),
        folks(o, -V * 0.2, 0.106),
        frontLeaves(V, { h: 0.2, kind: 'grass' }),
      ];
    },
  },
  'any:heritage': heritage(null),
  'any:gopuram': heritage(0),
  'any:shikhara': heritage(1),
  'any:fort': heritage(2),
  'any:backwaters': {
    horizon: 0.36,
    faces: 255,
    moon: [0.1, 0.53],
    birds: { n: 6, y: 0.52, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 6);
      return [
        sky(0.54, k.r()),
        words(o, V),
        sheet(0.3, 0.68, PAINT.palm, (s) => {
          s.fill(rect(-W / 2, -0.2, W, 0.53), 0.4);
          for (let x = -W / 2; x < W / 2; x += 0.08) L.palm(s, x + s.rnd(-0.02, 0.02), 0.31, 0.13 + 0.12 * Math.min(1, Math.abs(x) / V) + s.rnd(0, 0.05), s.rnd(-0.14, 0.14), 0.46 + s.rnd(-0.08, 0.08), 8);
          J.hut(s, V * 0.4 * k.side, 0.325, 0.1, 0.9);
        }, { mist: [0.4, 0.4, 0.28], sway: 0.002 }),
        sea([0, 5], { ramp: PAINT.lagoon, y: [0.05, 0.325], strips: 8, wave: 0.55 }),
        afloat(0.6, -V * 0.05, 0.176, 0.6, 0.19, PAINT.stone, (s) => B.houseboat(s, 0, 0.176, 0.56, 0.55), { drift: 0.03, bob: 0.002, turn: 0.004 }),
        sea([5, 8], { ramp: PAINT.lagoon, y: [0.05, 0.325], strips: 8, wave: 0.6 }),
        folks(o, V * 0.36, 0.104),
        sheet(0.94, 0.98, PAINT.palm, (s) => L.palm(s, -V - 0.04, 0.05, 0.6, 0.16, 0.5, 10), { sway: 0.006, deep: 0.85 }),
        frontLeaves(V, { h: 0.24, left: 0.9, right: 1 }),
      ];
    },
  },
  'any:city': {
    horizon: 0.34,
    faces: 255,
    moon: [-0.35, 0.55],
    birds: { n: 6, y: 0.55, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 7);
      const f = 6 + k.r() * 7;
      const river = k.r() > 0.5;
      return [
        sky(0.55, k.r()),
        sheet(0.1, 0.68, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.22, 0.38, { n: Math.round(W * 26), tone: 0.52, lit: 0.5, profile: (t) => 0.35 + 0.55 * Math.sin(t * f + k.r()) ** 2 }), { mist: [0.65, 0.46, 0.28] }),
        words(o, V),
        sheet(0.3, 0.74, PAINT.city, (s) => {
          B.skyline(s, V * 0.02, W / 2, 0.2, 0.46, { n: Math.round(W * 10), tone: 0.48, lit: 0.65, profile: (t) => 0.4 + 0.6 * Math.sin(0.6 + t * 4) ** 2 });
          B.skyline(s, -W / 2, -V * 0.02, 0.2, 0.3, { n: Math.round(W * 9), tone: 0.5, lit: 0.6, profile: (t) => 0.9 - 0.5 * t });
        }, { mist: [0.5, 0.4, 0.22] }),
        sheet(0.46, 0.44, PAINT.forest, (s) => {
          s.fill(rect(-W / 2, -0.2, W, 0.44), 0.42);
          for (let x = -W / 2; x < W / 2; x += 0.055) L.bush(s, x, 0.22, 0.032 + s.rnd(0, 0.016), 0.48 + s.rnd(-0.1, 0.1));
        }, { mist: [0.25, 0.34, 0.2] }),
        river
          ? sea([2, 8], { ramp: PAINT.river, y: [0.04, 0.27], strips: 8, wave: 0.6 })
          : sheet(0.62, 0.34, PAINT.tea, (s) => {
              s.fill(under(L.ridge(s, { y: 0.2, amp: 0.006, freq: 3, seed: 3 })), 0.6);
              L.road(s, [[V * 0.4, 0.2], [V * 0.1, 0.16], [V * 0.3, 0.1], [0, -0.1]], 0.03, 0.2, 0.98);
            }),
        kites([{ x: -V * 0.5, y: 0.52, w: 0.028, tone: 0.55 }]),
        sheet(0.8, 0.94, PAINT.bloom, (s) => L.leafTree(s, k.side * (V + 0.02), 0.1, 0.5, { tone: 0.56, leaf: 0.06, spread: 1.15 }), { sway: 0.003, deep: 0.5, air: 0.4 }),
        folks(o, -V * 0.26 * k.side, 0.105),
        frontLeaves(V, { h: 0.22 }),
      ];
    },
  },
  'any:plain': {
    horizon: 0.4,
    faces: 262,
    moon: [-0.2, 0.56],
    birds: { n: 8, y: 0.58, z: 0.38, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => {
      const k = pick(o.seed ?? 8);
      return [
        sky(0.58, k.r()),
        ridge(0.1, PAINT.haze, 0.44, 0.04, k.s(367), { mist: 0.8, top: 0.64 }),
        words(o, V),
        ridge(0.24, PAINT.blueHill, 0.38, 0.03, k.s(373), { mist: 0.65, top: 0.56 }),
        ridge(0.36, PAINT.greenHill, 0.325, 0.02, k.s(379), { mist: 0.45, top: 0.48, draw: (s, at) => {
          for (let x = -W / 2; x < W / 2; x += 0.045) L.bush(s, x, at(x) - 0.022, 0.024 + s.rnd(0, 0.014), 0.42);
        } }),
        // An open road.
        sheet(0.52, 0.4, PAINT.olive, (s) => {
          s.fill(under(L.ridge(s, { y: 0.28, amp: 0.01, freq: 2, seed: k.s(5) })), 0.62);
          for (let i = 0; i < 7; i++) s.line(path((p) => {
            p.moveTo(-W / 2, 0.26 - i * 0.026);
            p.quadraticCurveTo(0, 0.275 - i * 0.027, W / 2, 0.255 - i * 0.026);
          }), 0.003, 0.3);
          L.road(s, [[V * 0.3, 0.286], [V * 0.06, 0.25], [V * 0.24, 0.2], [-V * 0.1, 0.12], [V * 0.06, -0.1]], 0.008, 0.2, 1);
          s.line(path((p) => {
            p.moveTo(V * 0.08, 0.252);
            p.quadraticCurveTo(V * 0.24, 0.22, V * 0.2, 0.19);
            p.quadraticCurveTo(V * 0.02, 0.13, -V * 0.03, 0.09);
          }), 0.0036, 0.1);
        }, { mist: [0.3, 0.32, 0.18] }),
        sheet(0.66, 0.84, PAINT.leaf, (s) => {
          L.leafTree(s, V * 0.86, 0.16, 0.42, { tone: 0.5, leaf: 0.075, spread: 1.1 });
          L.leafTree(s, -V * 0.96, 0.16, 0.34, { tone: 0.5, leaf: 0.08, spread: 1.05 });
          s.fill(rect(-W / 2, -0.2, W, 0.34), 0.38);
        }, { sway: 0.003 }),
        folks(o, -V * 0.3, 0.106),
        frontLeaves(V, { h: 0.22, kind: 'grass' }),
      ];
    },
  },
};
void clouds;
