// Places abroad.
import * as A from './abroad';
import * as B from './built';
import * as J from './india2';
import { afloat, clouds, dunes, folks, frontLeaves, type Place, ridge, sea, sheet, sky, words } from './kit';
import * as L from './land';
import { PAINT } from './paints';
import { cliff, shore, spread } from './places';
import { path, poly, type Pt, rect, under } from './sheet';

const wide = (V: number) => V > 0.6;

export const AWAY: Record<string, Place> = {
  bali: {
    horizon: 0.42,
    faces: 60,
    moon: [-0.4, 0.57],
    birds: { n: 6, y: 0.59, z: 0.36, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.6, 0.3),
      // The volcano, standing alone.
      sheet(0.1, 0.72, PAINT.blueHill, (s) => {
        const x = V * 0.1;
        const line: Pt[] = [];
        for (let i = 0; i <= 80; i++) {
          const px = -W / 2 + (W * i) / 80;
          const d = Math.abs(px - x);
          line.push([px, 0.37 + 0.27 * Math.max(0, 1 - Math.max(0, d - 0.028) / 0.46) ** 1.9 + (s.r() - 0.5) * 0.003]);
        }
        s.fill(under(line), 0.56);
        s.inside(under(line), () => {
          for (let i = 0; i < 9; i++) s.line(path((p) => {
            const k = (i - 4) / 4;
            p.moveTo(x + k * 0.03, 0.65);
            p.quadraticCurveTo(x + k * 0.1, 0.52, x + k * 0.34, 0.36);
          }), 0.006, i > 4 ? 0.2 : 0.8);
        });
      }, { mist: [0.75, 0.52, 0.38] }),
      words(o, V),
      ridge(0.22, PAINT.greenHill, 0.38, 0.02, 201, { mist: 0.6, top: 0.54, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.055) L.palm(s, x + s.rnd(-0.02, 0.02), at(x) - 0.012, 0.07 + s.rnd(0, 0.03), s.rnd(-0.12, 0.12), 0.42, 6);
      } }),
      // Rice terraces stepping down.
      sheet(0.38, 0.5, PAINT.tea, (s) => {
        for (let i = 0; i < 9; i++) {
          const y = 0.4 - i * 0.028;
          const line = L.ridge(s, { y, amp: 0.008 + i * 0.0012, freq: 2.2 + (i % 3) * 0.6, seed: 205 + i, add: (x) => (0.06 - i * 0.005) * Math.sin((x / V) * 1.7 + i * 0.5) });
          s.fill(under(line), 0.42 + (i % 2) * 0.26);
          s.line(path((p) => line.forEach(([px, py], k) => (k ? p.lineTo(px, py) : p.moveTo(px, py)))), 0.004, 0.95);
          s.line(path((p) => line.forEach(([px, py], k) => (k ? p.lineTo(px, py - 0.007) : p.moveTo(px, py - 0.007)))), 0.004, 0.12);
        }
      }, { mist: [0.35, 0.4, 0.2] }),
      sheet(0.54, 0.84, PAINT.redRock, (s) => A.splitGate(s, V * 0.4, 0.185, 0.42, 0.42), { air: 0.4, deep: 0.4 }),
      sheet(0.6, 0.86, PAINT.palm, (s) => {
        s.fill(under(L.ridge(s, { y: 0.19, amp: 0.006, freq: 3, seed: 5 })), 0.4);
        L.palm(s, V * 0.94, 0.18, 0.42, 0.06);
        L.palm(s, -V * 0.92, 0.18, 0.36, -0.05);
        for (const x of [-V * 0.4, -V * 0.62, V * 0.08, V * 0.72]) L.bush(s, x, 0.17, 0.03, 0.46);
        // Offerings on the steps: tall bamboo poles that bend over.
      }, { sway: 0.004 }),
      sheet(0.64, 0.68, PAINT.gold, (s) => {
        for (const [x, d] of [[V * 0.02, 1], [V * 0.8, -1]] as Pt[]) {
          s.line(path((p) => {
            p.moveTo(x, 0.17);
            p.bezierCurveTo(x, 0.4, x + d * 0.01, 0.56, x + d * 0.085, 0.53);
          }), 0.006, 0.5);
          for (let i = 0; i < 9; i++) s.line(poly([[x + d * 0.002, 0.24 + i * 0.028], [x + d * 0.022, 0.23 + i * 0.028]], false), 0.004, 0.95);
          s.fill(poly([[x + d * 0.083, 0.53], [x + d * 0.087, 0.53], [x + d * 0.097, 0.44], [x + d * 0.073, 0.44]]), 0.95);
        }
      }, { deep: 0.3, sway: 0.005 }),
      folks(o, -V * 0.26, 0.106),
      frontLeaves(V, { h: 0.27, left: 1, right: 0.9 }),
    ],
  },
  phuket: {
    horizon: 0.37,
    faces: 265,
    moon: [-0.05, 0.53],
    birds: { n: 5, y: 0.53, z: 0.4, size: 0.02, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.53, 0.1),
      sheet(0.12, 0.66, PAINT.blueHill, (s) => {
        A.karst(s, -V * 0.4, 0.34, 0.14, 0.13);
        A.karst(s, V * 0.0, 0.34, 0.09, 0.14);
        A.karst(s, V * 0.98, 0.34, 0.2, 0.18);
      }, { mist: [0.6, 0.44, 0.34] }),
      words(o, V),
      sea([0, 4], { ramp: PAINT.lagoon, y: [0.05, 0.37] }),
      sheet(0.36, 0.8, PAINT.karst, (s) => {
        A.karst(s, V * 0.58, 0.29, 0.4, 0.2);
        A.karst(s, V * 0.92, 0.28, 0.26, 0.2);
        A.karst(s, -V * 0.78, 0.29, 0.24, 0.18);
      }, { air: 0.6, mist: [0.2, 0.34, 0.26] }),
      sea([4, 9], { ramp: PAINT.lagoon, y: [0.05, 0.37] }),
      afloat(0.6, -V * 0.1, 0.2, 0.3, 0.14, PAINT.boat, (s) => A.longtail(s, 0, 0.2, 0.3), { drift: 0.05, bob: 0.004 }),
      sheet(0.8, 0.3, PAINT.sand, (s) => shore(s, V, W), { deep: 0.6 }),
      folks(o, -V * 0.42, 0.116, { ground: false, add: (x) => -0.05 * Math.max(0, x + V * 0.3) }),
      sheet(0.94, 0.96, PAINT.palm, (s) => L.palm(s, V + 0.06, 0.05, 0.58, -0.18, 0.5, 10), { sway: 0.006, deep: 0.85 }),
      frontLeaves(V, { h: 0.22, left: 1, right: 0.7 }),
    ],
  },
  bangkok: {
    horizon: 0.36,
    faces: 265,
    moon: [-0.4, 0.55],
    birds: { n: 6, y: 0.56, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.55, 0.74),
      sheet(0.1, 0.72, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.26, 0.4, { n: Math.round(W * 26), tone: 0.52, lit: 0.55, profile: (t) => 0.35 + 0.5 * Math.sin(t * 10 + 0.6) ** 2 }), { mist: [0.65, 0.46, 0.32] }),
      words(o, V),
      sea([0, 4], { ramp: PAINT.river, y: [0.04, 0.35], wave: 0.6 }),
      sheet(0.42, 0.84, PAINT.temple, (s) => {
        s.fill(rect(-V * 0.2, -0.2, W, 0.49), 0.2);
        A.prang(s, V * 0.42, 0.275, 0.47, 0.62);
      }, { air: 0.5 }),
      sheet(0.48, 0.5, PAINT.leaf, (s) => {
        s.fill(rect(-V * 0.24, -0.2, W, 0.465), 0.36);
        for (let x = -V * 0.2; x < W / 2; x += 0.05) L.bush(s, x, 0.25, 0.02 + s.rnd(0, 0.012), 0.46);
      }),
      sea([4, 9], { ramp: PAINT.river, y: [0.04, 0.35], wave: 0.7 }),
      afloat(0.6, -V * 0.36, 0.206, 0.3, 0.14, PAINT.boat, (s) => A.longtail(s, 0, 0.206, 0.3), { speed: 0.012, bob: 0.004 }),
      sheet(0.72, 0.3, PAINT.ochre, (s) => {
        // Floating lights.
        for (let i = 0; i < 14; i++) {
          const x = s.rnd(-W / 2, W / 2);
          const y = s.rnd(0.12, 0.17);
          for (let k = 0; k < 5; k++) s.fill(path((p) => p.ellipse(x + (k - 2) * 0.004, y + 0.004, 0.0036, 0.008, (k - 2) * -0.4, 0, 6.29)), 0.4 + (k % 2) * 0.4);
          s.glow(path((p) => p.ellipse(x, y + 0.013, 0.0026, 0.006, 0, 0, 6.29)), 0.4 + s.r() * 0.6, 0.96);
        }
      }, { deep: 0.4, air: 0.2 }),
      folks(o, -V * 0.1, 0.104),
      frontLeaves(V, { h: 0.24, left: 0.8, right: 1 }),
    ],
  },
  singapore: {
    horizon: 0.35,
    faces: 120,
    moon: [-0.45, 0.55],
    birds: { n: 6, y: 0.55, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.55, 0.26),
      sheet(0.1, 0.7, PAINT.cityFar, (s) => B.skyline(s, -W / 2, V * 0.1, 0.26, 0.42, { n: Math.round(W * 13), tone: 0.5, lit: 0.65, profile: (t) => 0.55 + 0.45 * Math.sin(t * 7) ** 2 }), { mist: [0.6, 0.44, 0.32] }),
      words(o, V),
      sheet(0.32, 0.72, PAINT.white, (s) => A.skyDeck(s, V * 0.44, 0.3, Math.min(0.54, V * 1.3), 0.58), { air: 0.6, mist: [0.25, 0.38, 0.3] }),
      sea([1, 5], { ramp: PAINT.lagoon, y: [0.05, 0.33], strips: 7, wave: 0.5 }),
      sheet(0.5, 0.36, PAINT.forest, (s) => {
        s.fill(under(L.ridge(s, { y: 0.22, amp: 0.008, freq: 3, seed: 5 })), 0.42);
        for (let x = -W / 2; x < W / 2; x += 0.05) L.bush(s, x, 0.21, 0.026 + s.rnd(0, 0.016), 0.46 + s.rnd(-0.1, 0.1));
      }),
      sheet(0.6, 0.72, PAINT.jacaranda, (s) => {
        A.superTree(s, -V * 0.66, 0.18, 0.42, 0.5);
        A.superTree(s, -V * 0.2, 0.18, 0.3, 0.5);
        A.superTree(s, V * 0.78, 0.18, 0.34, 0.5);
        if (wide(V)) A.superTree(s, V * 0.3, 0.18, 0.26, 0.5);
        // The walkway between them.
        s.line(path((p) => {
          p.moveTo(-V * 0.66, 0.38);
          p.quadraticCurveTo(-V * 0.42, 0.36, -V * 0.2, 0.36);
        }), 0.007, 0.95);
      }, { deep: 0.4, air: 0.3 }),
      ridge(0.74, PAINT.tea, 0.15, 0.01, 211, { top: 0.28, deep: 0.7, draw: (s) => {
        for (let i = 0; i < 9; i++) L.bush(s, -W / 2 + ((i + 0.5) * W) / 9, 0.13, 0.03, 0.4);
      } }),
      folks(o, V * 0.18, 0.106),
      frontLeaves(V, { h: 0.28, left: 0.9, right: 1.05 }),
    ],
  },
  dubai: {
    horizon: 0.35,
    faces: 262,
    moon: [-0.5, 0.55],
    layers: (o, W, V) => [
      sky(0.55, 0.42),
      sheet(0.1, 0.7, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.26, 0.34, { n: Math.round(W * 26), tone: 0.52, lit: 0.6, profile: (t) => 0.25 + 0.55 * Math.exp(-(((t - 0.62) / 0.24) ** 2)) + 0.2 * Math.sin(t * 13) ** 2 }), { mist: [0.65, 0.44, 0.32] }),
      words(o, V),
      sheet(0.28, 0.98, PAINT.city, (s) => {
        A.needle(s, V * 0.42, 0.28, 0.62, 0.6);
        A.sailTower(s, -V * 0.62, 0.28, 0.26, 0.86);
        B.skyline(s, V * 0.02, V * 0.34, 0.26, 0.22, { n: 5, tone: 0.5, lit: 0.6 });
        B.skyline(s, V * 0.54, V * 1.2, 0.26, 0.26, { n: 8, tone: 0.46, lit: 0.6 });
      }, { mist: [0.45, 0.42, 0.28] }),
      sheet(0.44, 0.44, PAINT.dune, (s) => dunes(s, [{ x: -V * 0.8, y: 0.34, w: 0.42 }, { x: V * 0.7, y: 0.325, w: 0.46 }, { x: V * 0.0, y: 0.29, w: 0.36 }], 0.2, 0.5), { mist: [0.35, 0.34, 0.2] }),
      sheet(0.56, 0.46, PAINT.wood, (s) => {
        J.camel(s, -V * 0.3, 0.246, 0.12, 1, true, 0.44);
        J.camel(s, V * 0.02, 0.24, 0.115, 1, false, 0.44);
      }, { deep: 0.5 }),
      sheet(0.68, 0.36, PAINT.dune, (s) => dunes(s, [{ x: V * 0.5, y: 0.25, w: 0.62 }, { x: -V * 0.75, y: 0.22, w: 0.52 }], 0.06, 0.46), { deep: 0.6 }),
      sheet(0.78, 0.36, PAINT.bus, (s) => {
        // The dune car.
        const x = V * 0.62;
        const y = 0.172;
        s.at(x, y, 0.2, () => {
          s.fill(poly([[-0.5, 0.12], [-0.5, 0.3], [-0.42, 0.46], [0.08, 0.46], [0.2, 0.3], [0.48, 0.27], [0.5, 0.12]]), 0.97);
          s.glow(poly([[-0.4, 0.31], [-0.36, 0.42], [-0.17, 0.42], [-0.17, 0.31]]), 0.8, 0.12);
          s.glow(poly([[-0.12, 0.31], [-0.12, 0.42], [0.05, 0.42], [0.13, 0.31]]), 0.9, 0.12);
          for (const k of [-0.3, 0.3]) {
            s.fill(path((p) => p.arc(k, 0.11, 0.12, 0, 6.29)), 0.04);
            s.fill(path((p) => p.arc(k, 0.11, 0.055, 0, 6.29)), 0.8);
          }
          s.fill(rect(-0.4, 0.46, 0.46, 0.02), 0.1);
          s.glow(path((p) => p.arc(0.485, 0.22, 0.025, 0, 6.29)), 1, 0.97);
        });
      }, { deep: 0.4 }),
      folks(o, -V * 0.34, 0.106),
      frontLeaves(V, { h: 0.18, kind: 'grass' }),
    ],
  },
  'sri lanka': {
    horizon: 0.42,
    faces: 80,
    moon: [-0.42, 0.58],
    birds: { n: 6, y: 0.59, z: 0.36, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.6, 0.58),
      // Sigiriya, far off.
      sheet(0.1, 0.72, PAINT.haze, (s) => {
        s.fill(under(L.ridge(s, { y: 0.4, amp: 0.03, freq: 2.4, seed: 221 })), 0.5);
        const x = V * 0.55;
        s.fill(path((p) => {
          p.moveTo(x - 0.16, 0.36);
          p.quadraticCurveTo(x - 0.13, 0.42, x - 0.12, 0.54);
          p.quadraticCurveTo(x - 0.02, 0.57, x + 0.1, 0.55);
          p.quadraticCurveTo(x + 0.13, 0.44, x + 0.17, 0.36);
          p.closePath();
        }), 0.34);
      }, { mist: [0.7, 0.5, 0.36] }),
      words(o, V),
      ridge(0.22, PAINT.greenHill, 0.4, 0.03, 223, { mist: 0.6, top: 0.6, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.05) L.palm(s, x + s.rnd(-0.02, 0.02), at(x) - 0.012, 0.08 + s.rnd(0, 0.03), s.rnd(-0.1, 0.1), 0.42, 6);
      } }),
      afloat(0.38, 0, 0.406, 0.62, 0.12, PAINT.train, (s) => J.toyTrain(s, 0.24, 0.406, 0.054, 5), { speed: 0.02, bob: 0.0002, turn: 0 }),
      sheet(0.42, 0.46, PAINT.stone, (s) => J.viaduct(s, -W / 2, W / 2, 0.16, 0.246, Math.max(6, Math.round(W * 6)), 0.46), { mist: [0.3, 0.3, 0.12], air: 0.6 }),
      sheet(0.52, 0.42, PAINT.tea, (s) => {
        L.rows(s, V * 0.95, 0.02, 0.5, 0.3, { tilt: -0.26, n: 14, tone: 0.52 });
        L.rows(s, -V * 0.95, 0.0, 0.5, 0.3, { tilt: 0.26, n: 14, tone: 0.46 });
        s.fill(rect(-W / 2, -0.2, W, 0.32), 0.44);
      }, { mist: [0.25, 0.3, 0.1] }),
      sheet(0.6, 0.86, PAINT.palm, (s) => {
        L.palm(s, -V * 0.92, 0.18, 0.44, -0.04);
        L.palm(s, V * 1.0, 0.18, 0.38, 0.08);
      }, { sway: 0.004 }),
      sheet(0.72, 0.36, PAINT.tea, (s) => {
        L.rows(s, V * 0.1, -0.06, 0.66, 0.26, { tilt: 0.12, n: 14, tone: 0.36 });
        s.fill(rect(-W / 2, -0.2, W, 0.2), 0.34);
      }, { deep: 0.7 }),
      folks(o, V * 0.24, 0.112),
      frontLeaves(V, { h: 0.26, left: 1, right: 0.85 }),
    ],
  },
  maldives: {
    horizon: 0.38,
    faces: 265,
    moon: [-0.2, 0.54],
    birds: { n: 4, y: 0.53, z: 0.4, size: 0.02, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.52, 0.5),
      sheet(0.12, 0.48, PAINT.greenHill, (s) => {
        s.fill(under(L.ridge(s, { y: 0.375, amp: 0.002, freq: 2, seed: 6 }).map(([x, y]) => [x, x < -V * 0.1 ? y : y - 0.04] as Pt)), 0.9);
        for (let i = 0; i < 9; i++) L.palm(s, -V * 1.05 + i * V * 0.115, 0.375, 0.055 + s.rnd(0, 0.025), s.rnd(-0.16, 0.16), 0.4, 6);
      }, { mist: [0.35, 0.42, 0.36] }),
      words(o, V),
      sea([0, 3], { ramp: PAINT.lagoon, y: [0.04, 0.38], wave: 0.7 }),
      sheet(0.3, 0.54, PAINT.stone, (s) => {
        for (let i = 0; i < 5; i++) A.villa(s, V * (1.02 - i * 0.27), 0.345 - i * 0.004, 0.115 + i * 0.012, 0.6, false);
        A.boardwalk(s, -V * 0.16, W / 2, 0.343, 0.03, 0.6);
      }, { air: 0.6 }),
      sea([2, 6], { ramp: PAINT.lagoon, y: [0.04, 0.38], wave: 0.7 }),
      sheet(0.5, 0.58, PAINT.hut, (s) => {
        A.villa(s, V * 0.56, 0.242, 0.4, 0.6);
        A.boardwalk(s, V * 0.56 + 0.18, W / 2 + 0.1, 0.27, 0.06, 0.6);
      }, { air: 0.4, deep: 0.4 }),
      sea([5, 9], { ramp: PAINT.lagoon, y: [0.04, 0.38], wave: 0.8 }),
      afloat(0.66, -V * 0.44, 0.166, 0.22, 0.11, PAINT.boat, (s) => A.longtail(s, 0, 0.166, 0.22), { drift: 0.05, bob: 0.004 }),
      sheet(0.8, 0.3, PAINT.white, (s) => shore(s, V, W), { deep: 0.45, air: 0.2 }),
      folks(o, -V * 0.32, 0.116, { ground: false, add: (x) => -0.05 * Math.max(0, x + V * 0.3) }),
      sheet(0.94, 0.8, PAINT.palm, (s) => L.palm(s, -V - 0.1, 0.09, 0.46, 0.5, 0.5, 10), { sway: 0.006, deep: 0.85 }),
      frontLeaves(V, { h: 0.2, left: 0.9, right: 0.7 }),
    ],
  },
  'kathmandu and pokhara': {
    horizon: 0.42,
    faces: 350,
    moon: [-0.45, 0.6],
    birds: { n: 9, y: 0.58, z: 0.4, size: 0.017, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.6, 0.06),
      sheet(0.08, 0.84, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.75, 0.62, 0.36], [-0.1, 0.7, 0.32], [0.55, 0.62, 0.32], [1.05, 0.64, 0.36]], V), { base: 0.4, snow: 0.46, seed: 47 }), { mist: [0.6, 0.5, 0.4] }),
      words(o, V),
      ridge(0.22, PAINT.blueHill, 0.4, 0.03, 227, { mist: 0.65, top: 0.6 }),
      sheet(0.34, 0.66, PAINT.brick, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.1, i++) B.house(s, x + 0.04, 0.29, 0.085, { floors: 1 + (i % 2), roof: 0.4, tone: 0.5 });
        J.tierTemple(s, -V * 0.62, 0.285, 0.3, 3, 0.5, { steps: 3 });
        if (wide(V)) J.tierTemple(s, -V * 0.2, 0.285, 0.24, 2, 0.5, { steps: 3 });
      }, { mist: [0.35, 0.4, 0.28], air: 0.6 }),
      sheet(0.5, 0.78, PAINT.stupa, (s) => A.stupa(s, V * 0.34, 0.21, Math.min(0.56, V * 1.4), 0.78), { air: 0.4 }),
      ridge(0.6, PAINT.forest, 0.205, 0.004, 229, { top: 0.3, draw: (s) => {
        for (let x = -W / 2; x < W / 2; x += 0.06) L.bush(s, x, 0.185, 0.02 + s.rnd(0, 0.01), 0.46);
      } }),
      sheet(0.66, 0.78, PAINT.flags, (s) => {
        const top: Pt = [V * 0.34, 0.7];
        for (const [x, y] of [[-V - 0.1, 0.34], [-V * 0.36, 0.22], [V + 0.12, 0.3]] as Pt[]) L.flags(s, top, [x, y], 0.03, 0.022, 17);
      }, { deep: 0.3, air: 0.3, sway: 0.003 }),
      ridge(0.74, PAINT.stone, 0.15, 0.004, 233, { top: 0.24, deep: 0.6, tone: 0.6 }),
      folks(o, -V * 0.34, 0.106),
      frontLeaves(V, { h: 0.22, left: 0.9, right: 0.9 }),
    ],
  },
  bhutan: {
    horizon: 0.42,
    faces: 90,
    moon: [-0.45, 0.58],
    birds: { n: 5, y: 0.6, z: 0.36, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.38),
      sheet(0.08, 0.74, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.8, 0.58, 0.34], [-0.2, 0.55, 0.3], [0.6, 0.6, 0.36]], V), { base: 0.42, snow: 0.5, seed: 53 }), { mist: [0.75, 0.52, 0.42] }),
      words(o, V),
      ridge(0.2, PAINT.blueHill, 0.42, 0.04, 239, { mist: 0.75, top: 0.62 }),
      ridge(0.3, PAINT.greenHill, 0.36, 0.03, 241, { mist: 0.55, top: 0.6, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.026) L.pine(s, x + s.rnd(-0.006, 0.006), at(x) - 0.012, s.rnd(0.05, 0.085), 0.42);
      } }),
      // The nest on its cliff.
      sheet(0.42, 0.76, PAINT.slate, (s) => cliff(s, (x) => 0.36 / (1 + Math.exp(-(x - V * 0.14) * 34)) + 0.2 / (1 + Math.exp(-(x - V * 0.92) * 34)), W, 11), { mist: [0.35, 0.34, 0.16], air: 0.6 }),
      sheet(0.48, 0.78, PAINT.gompa, (s) => A.cliffMonastery(s, V * 0.52, 0.355, Math.min(0.44, V * 1.1), 0.8), { air: 0.35 }),
      sheet(0.54, 0.56, PAINT.forest, (s) => {
        s.fill(under(L.ridge(s, { y: 0.2, amp: 0.016, freq: 3, seed: 13 })), 0.42);
        for (let x = -W / 2; x < W / 2; x += 0.055) L.pine(s, x + s.rnd(-0.014, 0.014), 0.18, s.rnd(0.1, 0.19), 0.48);
      }, { mist: [0.25, 0.32, 0.14] }),
      ridge(0.68, PAINT.tea, 0.155, 0.012, 251, { top: 0.26, deep: 0.7 }),
      sheet(0.78, 0.66, PAINT.flags, (s) => {
        L.flags(s, [-V - 0.1, 0.52], [V * 0.34, 0.26], 0.06, 0.034, 18);
        L.flags(s, [-V - 0.1, 0.42], [V * 0.1, 0.2], 0.05, 0.034, 15);
      }, { sway: 0.006, deep: 0.35, air: 0.2 }),
      folks(o, -V * 0.22, 0.106),
      frontLeaves(V, { h: 0.22, kind: 'pine', left: 0.8, right: 0.9 }),
    ],
  },
  vietnam: {
    horizon: 0.38,
    faces: 90,
    moon: [-0.4, 0.55],
    birds: { n: 5, y: 0.55, z: 0.36, size: 0.019, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.55, 0.66),
      sheet(0.1, 0.66, PAINT.haze, (s) => {
        for (const [x, h, w] of [[-0.95, 0.2, 0.2], [-0.55, 0.13, 0.18], [-0.1, 0.17, 0.2], [0.35, 0.11, 0.2], [0.78, 0.2, 0.22], [1.2, 0.14, 0.2]] as const) A.karst(s, V * x, 0.345, h, w);
      }, { mist: [0.65, 0.48, 0.36] }),
      words(o, V),
      sea([0, 3], { ramp: PAINT.lagoon, y: [0.05, 0.38], wave: 0.7 }),
      sheet(0.32, 0.74, PAINT.karst, (s) => {
        A.karst(s, -V * 0.85, 0.32, 0.26, 0.22);
        A.karst(s, V * 0.86, 0.315, 0.34, 0.24);
        A.karst(s, V * 0.42, 0.32, 0.18, 0.18);
      }, { air: 0.65, mist: [0.3, 0.38, 0.3] }),
      sea([3, 6], { ramp: PAINT.lagoon, y: [0.05, 0.38], wave: 0.7 }),
      afloat(0.42, -V * 0.62, 0.285, 0.13, 0.12, PAINT.junk, (s) => A.junk(s, 0, 0.285, 0.13), { drift: 0.04, phase: 2 }),
      afloat(0.56, V * 0.06, 0.2, 0.42, 0.34, PAINT.junk, (s) => A.junk(s, 0, 0.2, 0.42), { drift: 0.05, bob: 0.004, turn: 0.012 }),
      sea([6, 9], { ramp: PAINT.lagoon, y: [0.05, 0.38], wave: 0.8 }),
      afloat(0.72, V * 0.62, 0.142, 0.18, 0.08, PAINT.boat, (s) => B.boat(s, 0, 0.142, 0.18, { people: 2, tone: 0.3 }), { drift: 0.05, bob: 0.004 }),
      folks(o, -V * 0.32, 0.104),
      sheet(0.95, 1.02, PAINT.brick, (s) => {
        // Silk lanterns hanging from above.
        for (const [x, y, k, t] of [[-V * 0.88, 0.5, 0.05, 0.5], [-V * 0.62, 0.42, 0.04, 0.9], [V * 0.92, 0.46, 0.05, 0.66]] as const) {
          s.fill(rect(x - 0.0016, y + k, 0.0032, 0.62), 0.05);
          s.glow(path((p) => p.ellipse(x, y, k * 0.86, k, 0, 0, 6.29)), 0.9, t);
          for (const d of [-0.5, 0, 0.5]) s.line(path((p) => p.ellipse(x, y, Math.abs(d) * k * 0.86 + 0.0005, k, 0, 0, 6.29)), 0.0018, 0.05);
          s.fill(rect(x - k * 0.34, y + k * 0.92, k * 0.68, k * 0.18), 0.05);
          s.fill(rect(x - k * 0.34, y - k * 1.1, k * 0.68, k * 0.18), 0.05);
          for (let i = -2; i <= 2; i++) s.fill(rect(x + i * k * 0.09 - 0.0012, y - k * 1.9, 0.0024, k * 0.82), 0.9);
        }
      }, { deep: 0.3, air: 0, sway: 0 }),
      frontLeaves(V, { h: 0.24, left: 0.8, right: 1 }),
    ],
  },
  almaty: {
    horizon: 0.4,
    faces: 180,
    moon: [-0.45, 0.6],
    birds: { n: 6, y: 0.58, z: 0.4, size: 0.018, speed: 0.026 },
    snow: true,
    layers: (o, W, V) => [
      sky(0.6, 0.18),
      sheet(0.08, 0.86, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.85, 0.66, 0.38], [-0.2, 0.6, 0.3], [0.35, 0.7, 0.4], [1.0, 0.66, 0.38]], V), { base: 0.38, snow: 0.45, seed: 59 }), { mist: [0.5, 0.48, 0.36] }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.37, 0.025, 257, { mist: 0.6, top: 0.54, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.02) L.pine(s, x, at(x) - 0.012, s.rnd(0.035, 0.06), 0.42);
      } }),
      sheet(0.34, 0.54, PAINT.city, (s) => {
        B.skyline(s, -W / 2, V * 0.0, 0.26, 0.17, { n: Math.round(W * 9), tone: 0.5, lit: 0.6 });
        B.skyline(s, V * 0.66, W / 2, 0.26, 0.17, { n: Math.round(W * 6), tone: 0.5, lit: 0.6 });
      }, { mist: [0.4, 0.38, 0.26] }),
      sheet(0.5, 0.84, PAINT.cathedral, (s) => A.tentCathedral(s, V * 0.34, 0.22, 0.44, 0.62), { air: 0.35 }),
      sheet(0.58, 0.6, PAINT.forest, (s) => {
        for (const [x, h] of [[-V * 0.96, 0.32], [-V * 0.74, 0.25], [-V * 0.5, 0.2], [V * 0.86, 0.26], [V * 1.06, 0.32]] as Pt[]) L.pine(s, x, 0.2, h, 0.5);
        s.fill(rect(-W / 2, -0.2, W, 0.41), 0.4);
      }),
      ridge(0.7, PAINT.snow, 0.17, 0.012, 263, { top: 0.28, deep: 0.5, tone: 0.6 }),
      sheet(0.78, 0.56, PAINT.bloom, (s) => {
        // Apple trees, the city's own.
        L.leafTree(s, V * 0.94, 0.12, 0.28, { tone: 0.5, leaf: 0.06, spread: 1.1 });
      }, { deep: 0.45, sway: 0.003 }),
      folks(o, -V * 0.22, 0.106),
      frontLeaves(V, { h: 0.22, kind: 'pine', left: 1, right: 0.7 }),
    ],
  },
  langkawi: {
    horizon: 0.4,
    faces: 265,
    moon: [-0.3, 0.55],
    birds: { n: 5, y: 0.56, z: 0.36, size: 0.019, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.56, 0.02),
      sheet(0.1, 0.62, PAINT.haze, (s) => {
        for (const [x, w, h] of [[-0.8, 0.34, 0.12], [0.0, 0.3, 0.08], [0.8, 0.4, 0.15]] as const) s.fill(path((p) => {
          p.moveTo(V * x - w, 0.36);
          p.quadraticCurveTo(V * x - w * 0.3, 0.38 + h, V * x, 0.38 + h);
          p.quadraticCurveTo(V * x + w * 0.4, 0.38 + h * 0.9, V * x + w, 0.36);
          p.closePath();
        }), 0.5);
      }, { mist: [0.65, 0.48, 0.38] }),
      words(o, V),
      sea([0, 5], { ramp: PAINT.lagoon, y: [0.05, 0.38], wave: 0.7 }),
      ridge(0.42, PAINT.greenHill, 0.2, 0.02, 269, { mist: 0.35, top: 0.76, freq: 4, add: (x) => 0.32 / (1 + Math.exp(-(x - V * 0.62) * 22)) + 0.24 / (1 + Math.exp((x + V * 0.78) * 22)), draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.032) L.bush(s, x, at(x) - 0.024, 0.024 + s.rnd(0, 0.018), 0.4 + s.rnd(-0.12, 0.14));
      } }),
      sheet(0.5, 0.92, PAINT.steel, (s) => A.skyWalk(s, -V * 0.9, V * 0.8, 0.455, 0.24, 0.6), { air: 0.4, deep: 0.3 }),
      sea([5, 9], { ramp: PAINT.lagoon, y: [0.05, 0.38], wave: 0.8 }),
      afloat(0.66, V * 0.1, 0.16, 0.22, 0.11, PAINT.boat, (s) => A.longtail(s, 0, 0.16, 0.22), { drift: 0.05, bob: 0.004 }),
      sheet(0.8, 0.3, PAINT.sand, (s) => shore(s, V, W, 1), { deep: 0.6 }),
      folks(o, V * 0.3, 0.106),
      frontLeaves(V, { h: 0.28, left: 1.05, right: 0.9 }),
    ],
  },
  paris: {
    horizon: 0.34,
    faces: 270,
    moon: [-0.4, 0.55],
    birds: { n: 6, y: 0.55, z: 0.4, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.56, 0.32),
      sheet(0.1, 0.5, PAINT.cityFar, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.07, i++) B.house(s, x + 0.03, 0.28, 0.068, { floors: 2 + (i % 2), roof: 0.42 });
      }, { mist: [0.6, 0.44, 0.3] }),
      words(o, V),
      sheet(0.34, 0.96, PAINT.stone, (s) => A.latticeTower(s, V * 0.4, 0.24, 0.62, 0.3), { air: 0.6, mist: [0.3, 0.38, 0.24] }),
      sheet(0.46, 0.5, PAINT.stone, (s) => J.frenchRow(s, -W / 2, -V * 0.1, 0.23, 0.2, 0.66), { air: 0.5 }),
      sheet(0.54, 0.44, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.42), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.055) L.bush(s, x, 0.215, 0.028 + s.rnd(0, 0.01), 0.46);
      }),
      sea([3, 7], { ramp: PAINT.river, y: [0.04, 0.27], strips: 7, wave: 0.5 }),
      afloat(0.62, -V * 0.2, 0.166, 0.3, 0.1, PAINT.ferry, (s) => {
        s.at(0, 0.166, 0.3, () => {
          s.fill(rect(-0.36, 0.05, 0.66, 0.1), 0.95);
          for (let i = 0; i < 12; i++) s.glow(rect(-0.345 + i * 0.053, 0.06, 0.04, 0.07), 0.4 + s.r() * 0.6, 0.2);
          s.fill(rect(-0.38, 0.145, 0.7, 0.014), 0.5);
          s.fill(poly([[-0.48, 0.055], [0.5, 0.055], [0.4, -0.05], [-0.42, -0.05]]), 0.2);
        });
      }, { speed: 0.01, bob: 0.002 }),
      sheet(0.76, 0.34, PAINT.stone, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.34), 0.5);
        s.fill(rect(-W / 2, 0.136, W, 0.008), 0.95);
      }, { deep: 0.6 }),
      folks(o, -V * 0.24, 0.106),
      frontLeaves(V, { h: 0.22, left: 0.8, right: 1 }),
    ],
  },
  london: {
    horizon: 0.34,
    faces: 250,
    moon: [-0.4, 0.55],
    birds: { n: 6, y: 0.55, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.54, 0.44),
      sheet(0.1, 0.56, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.26, 0.24, { n: Math.round(W * 24), tone: 0.52, lit: 0.5 }), { mist: [0.65, 0.44, 0.3] }),
      words(o, V),
      sheet(0.4, 0.88, PAINT.ochre, (s) => {
        s.fill(rect(-V * 0.5, 0.2, V * 0.9, 0.17), 0.5);
        for (let i = 0; i < 16; i++) {
          const x = -V * 0.48 + i * V * 0.056;
          s.glow(path((p) => {
            p.moveTo(x, 0.26);
            p.lineTo(x, 0.31);
            p.quadraticCurveTo(x + 0.006, 0.33, x + 0.012, 0.31);
            p.lineTo(x + 0.012, 0.26);
            p.closePath();
          }), 0.3 + s.r() * 0.7, 0.12);
          s.fill(poly([[x - 0.003, 0.37], [x + 0.005, 0.37], [x + 0.001, 0.395]]), 0.8);
        }
        A.clockTower(s, V * 0.46, 0.24, 0.52, 0.5);
      }, { air: 0.5, mist: [0.2, 0.34, 0.24] }),
      sea([2, 7], { ramp: PAINT.river, y: [0.04, 0.29], strips: 7, wave: 0.5 }),
      sheet(0.6, 0.3, PAINT.stone, (s) => {
        s.fill(rect(-W / 2, 0.205, W, 0.03), 0.62);
        s.fill(rect(-W / 2, 0.234, W, 0.007), 0.98);
        for (let i = 0; i < Math.round(W * 6); i++) {
          const x = -W / 2 + ((i + 0.5) * W) / Math.round(W * 6);
          s.fill(rect(x - 0.012, 0.06, 0.024, 0.15), 0.4);
          s.glow(path((p) => p.arc(x, 0.262, 0.008, 0, 6.29)), 0.8, 0.95);
          s.fill(rect(x - 0.0014, 0.24, 0.0028, 0.018), 0.1);
        }
      }, { deep: 0.5 }),
      afloat(0.62, 0, 0.24, 0.12, 0.1, PAINT.brick, (s) => {
        // The red double-decker.
        s.at(0, 0.24, 0.12, () => {
          s.fill(rect(-0.5, 0.08, 1, 0.66), 0.5);
          for (let i = 0; i < 6; i++) {
            s.glow(rect(-0.45 + i * 0.155, 0.5, 0.12, 0.15), 0.4 + s.r() * 0.6, 0.1);
            s.glow(rect(-0.45 + i * 0.155, 0.2, 0.12, 0.17), 0.4 + s.r() * 0.6, 0.1);
          }
          s.fill(rect(-0.5, 0.41, 1, 0.05), 0.98);
          for (const k of [-0.3, 0.3]) s.fill(path((p) => p.arc(k, 0.08, 0.09, 0, 6.29)), 0.02);
        });
      }, { speed: 0.018, bob: 0.0004, turn: 0 }),
      folks(o, -V * 0.26, 0.106),
      frontLeaves(V, { h: 0.2, left: 0.9, right: 0.8 }),
    ],
  },
  japan: {
    horizon: 0.38,
    faces: 200,
    moon: [-0.45, 0.58],
    birds: { n: 6, y: 0.57, z: 0.36, size: 0.018, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.54),
      // The mountain.
      sheet(0.1, 0.78, PAINT.snowPeak, (s) => {
        const x = V * 0.16;
        const h = (px: number) => 0.33 + 0.37 * Math.max(0, 1 - Math.max(0, Math.abs(px - x) - 0.036) / 0.56) ** 1.75;
        const line: Pt[] = [];
        for (let i = 0; i <= 100; i++) line.push([-W / 2 + (W * i) / 100, h(-W / 2 + (W * i) / 100)]);
        s.fill(under(line), 0.46);
        s.inside(under(line), () => {
          const low: Pt[] = [];
          for (let i = 0; i <= 26; i++) low.push([x - 0.24 + (i * 0.48) / 26, 0.545 + (i % 2 ? 0.032 : -0.012) + Math.abs(i - 13) * 0.0012]);
          s.fill(poly([[x - 0.24, 0.8], [x + 0.24, 0.8], ...low.reverse()]), 1);
          s.fill(poly([[x + 0.012, 0.8], [x + 0.4, 0.8], [x + 0.4, 0.3], [x + 0.13, 0.3], [x + 0.07, 0.5]]), 0.2);
          s.fill(poly([[x + 0.012, 0.8], [x + 0.2, 0.8], [x + 0.2, 0.57], [x + 0.13, 0.53], [x + 0.11, 0.57], [x + 0.07, 0.52], [x + 0.045, 0.58]]), 0.78);
        });
      }, { mist: [0.55, 0.46, 0.36] }),
      words(o, V),
      ridge(0.22, PAINT.blueHill, 0.36, 0.016, 271, { mist: 0.55, top: 0.48 }),
      sea([0, 9], { ramp: PAINT.lake, y: [0.05, 0.345], wave: 0.5, z: [0.24, 0.72] }),
      sheet(0.48, 0.84, PAINT.brick, (s) => {
        s.fill(under(L.ridge(s, { y: 0.0, amp: 0.004, freq: 4, seed: 6, add: (x) => 0.265 / (1 + Math.exp(-(x - V * 0.5) * 34)) })), 0.08);
        J.tierTemple(s, V * 0.84, 0.255, 0.44, 5, 0.6, { flare: 0.05, steps: 1 });
      }, { air: 0.5 }),
      sheet(0.6, 0.48, PAINT.brick, (s) => A.toriiGate(s, -V * 0.3, 0.17, 0.27, 0.56), { deep: 0.3, air: 0.3 }),
      sheet(0.76, 0.98, PAINT.blossom, (s) => {
        L.leafTree(s, V * 1.08, 0.12, 0.62, { tone: 0.6, leaf: 0.045, spread: 1.25, depth: 4 });
        if (wide(V)) L.leafTree(s, -V * 1.04, 0.12, 0.5, { tone: 0.6, leaf: 0.045, spread: 1.25, depth: 4 });
      }, { deep: 0.3, sway: 0.003, air: 0.2 }),
      folks(o, V * 0.1, 0.104),
      frontLeaves(V, { h: 0.22, kind: 'grass' }),
    ],
  },
  turkey: {
    horizon: 0.36,
    faces: 255,
    moon: [-0.35, 0.55],
    birds: { n: 8, y: 0.53, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.55, 0.12),
      ridge(0.1, PAINT.haze, 0.37, 0.02, 277, { mist: 0.6, top: 0.5 }),
      words(o, V),
      afloat(0.24, -V * 0.66, 0.52, 0.12, 0.17, PAINT.bloom, (s) => A.balloon(s, 0, 0.52, 0.15, 0.5), { drift: 0.03, bob: 0.01, turn: 0.02 }),
      afloat(0.3, V * 0.86, 0.6, 0.1, 0.13, PAINT.gold, (s) => A.balloon(s, 0, 0.6, 0.11, 0.5), { drift: 0.03, bob: 0.012, phase: 2, turn: 0.02 }),
      sheet(0.38, 0.8, PAINT.stone, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.075, i++) B.house(s, x + 0.03, 0.25 + 0.03 * Math.exp(-(((x - V * 0.2) / 0.4) ** 2)), 0.07, { floors: 1 + (i % 2), roof: 0.4 });
        A.domesAndMinarets(s, V * 0.2, 0.32, Math.min(0.56, V * 1.4), 0.62);
      }, { air: 0.55, mist: [0.3, 0.38, 0.26] }),
      sea([2, 9], { y: [0.05, 0.3], strips: 9, wave: 0.8 }),
      afloat(0.58, -V * 0.1, 0.2, 0.26, 0.13, PAINT.ferry, (s) => {
        s.at(0, 0.2, 0.26, () => {
          s.fill(rect(-0.36, 0.06, 0.66, 0.13), 0.96);
          for (let i = 0; i < 10; i++) s.glow(rect(-0.34 + i * 0.063, 0.085, 0.045, 0.06), 0.4 + s.r() * 0.6, 0.2);
          s.fill(rect(-0.24, 0.19, 0.4, 0.08), 0.96);
          for (let i = 0; i < 6; i++) s.glow(rect(-0.22 + i * 0.063, 0.205, 0.045, 0.045), 0.4 + s.r() * 0.6, 0.2);
          s.fill(rect(-0.05, 0.27, 0.08, 0.13), 0.5);
          s.fill(poly([[-0.48, 0.07], [0.48, 0.07], [0.4, -0.05], [-0.42, -0.05]]), 0.1);
        });
      }, { speed: 0.01, bob: 0.003 }),
      folks(o, V * 0.14, 0.104),
      frontLeaves(V, { h: 0.2, left: 1, right: 0.8 }),
    ],
  },
  egypt: {
    horizon: 0.34,
    faces: 262,
    moon: [-0.5, 0.53],
    layers: (o, W, V) => [
      sky(0.55, 0.7),
      words(o, V),
      sheet(0.2, 0.7, PAINT.gold, (s) => A.pyramids(s, [{ x: -V * 0.62, w: 0.4 }, { x: V * 1.0, w: 0.46 }], 0.29, 0.5), { mist: [0.55, 0.46, 0.3] }),
      sheet(0.32, 0.74, PAINT.dune, (s) => A.pyramids(s, [{ x: V * 0.3, w: 0.62 }], 0.27, 0.5), { mist: [0.35, 0.4, 0.26], air: 0.7 }),
      sheet(0.46, 0.42, PAINT.dune, (s) => dunes(s, [{ x: -V * 0.7, y: 0.31, w: 0.44 }, { x: V * 0.85, y: 0.3, w: 0.46 }, { x: V * 0.1, y: 0.265, w: 0.4 }], 0.18, 0.5), { mist: [0.3, 0.32, 0.18] }),
      sheet(0.58, 0.46, PAINT.wood, (s) => {
        for (const [x, y, h, r] of [[-V * 0.5, 0.236, 0.12, 1], [-V * 0.14, 0.228, 0.12, 1], [V * 0.2, 0.232, 0.115, 0]] as const) J.camel(s, x, y, h, 1, !!r, 0.44);
      }, { deep: 0.5 }),
      sheet(0.7, 0.34, PAINT.dune, (s) => dunes(s, [{ x: V * 0.4, y: 0.23, w: 0.66 }, { x: -V * 0.85, y: 0.2, w: 0.5 }], 0.05, 0.44), { deep: 0.6 }),
      sheet(0.8, 0.86, PAINT.palm, (s) => {
        L.palm(s, V * 0.94, 0.09, 0.44, -0.1);
        L.palm(s, V * 1.12, 0.09, 0.52, -0.02);
      }, { sway: 0.005, deep: 0.8 }),
      folks(o, -V * 0.2, 0.106),
      frontLeaves(V, { h: 0.18, kind: 'grass' }),
    ],
  },
  switzerland: {
    horizon: 0.42,
    faces: 190,
    moon: [-0.45, 0.6],
    birds: { n: 5, y: 0.6, z: 0.36, size: 0.017, speed: 0.024 },
    layers: (o, W, V) => [
      sky(0.6, 0.46),
      sheet(0.08, 0.88, PAINT.snowPeak, (s) => L.peaks(s, spread([[-0.7, 0.6, 0.36], [0.02, 0.62, 0.3], [0.5, 0.75, 0.32], [1.05, 0.62, 0.34]], V), { base: 0.4, snow: 0.47, seed: 61 }), { mist: [0.5, 0.5, 0.4] }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.4, 0.03, 281, { mist: 0.6, top: 0.58, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.022) L.pine(s, x, at(x) - 0.012, s.rnd(0.04, 0.065), 0.42);
      } }),
      afloat(0.42, 0, 0.318, 0.56, 0.1, PAINT.brick, (s) => J.toyTrain(s, 0.22, 0.318, 0.045, 5), { speed: 0.02, bob: 0.0002, turn: 0 }),
      sheet(0.46, 0.46, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.312, amp: 0.002, freq: 2, seed: 5 })), 0.66);
        for (let i = 0; i < 5; i++) s.line(path((p) => {
          p.moveTo(-W / 2, 0.28 - i * 0.034);
          p.quadraticCurveTo(0, 0.31 - i * 0.036, W / 2, 0.27 - i * 0.03);
        }), 0.005, 0.36);
      }, { mist: [0.25, 0.34, 0.2] }),
      sheet(0.56, 0.56, PAINT.wood, (s) => {
        A.chalet(s, V * 0.5, 0.226, 0.3, 0.55, false);
        A.chalet(s, -V * 0.62, 0.246, 0.2, 0.5, false);
        if (wide(V)) A.chalet(s, V * 0.02, 0.24, 0.22, 0.5, false);
      }, { deep: 0.4, air: 0.4 }),
      sheet(0.66, 0.6, PAINT.forest, (s) => {
        for (const [x, h] of [[-V * 1.0, 0.36], [V * 0.94, 0.34], [V * 1.12, 0.42]] as Pt[]) L.pine(s, x, 0.17, h, 0.5);
      }),
      sheet(0.74, 0.34, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.17, amp: 0.016, freq: 2.4, seed: 283 })), 0.6);
        for (let i = 0; i < 130; i++) s.fill(path((p) => p.arc(s.rnd(-W / 2, W / 2), s.rnd(0.08, 0.17), 0.0032, 0, 6.29)), 1);
      }, { deep: 0.6 }),
      folks(o, -V * 0.18, 0.108),
      frontLeaves(V, { h: 0.2, kind: 'grass' }),
    ],
  },
};
void clouds;
