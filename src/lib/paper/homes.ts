// The ten cities people start from. Each looks at its own landmark, with its own ground: no hills behind Chennai.
import * as A from './abroad';
import * as B from './built';
import * as I from './india';
import * as J from './india2';
import { afloat, folks, frontLeaves, kites, type Place, ridge, sea, sheet, sky, words } from './kit';
import * as L from './land';
import { PAINT } from './paints';
import { circle, poly, rect, under } from './sheet';

export const HOMES: Record<string, Place> = {
  bengaluru: {
    horizon: 0.33,
    faces: 250,
    moon: [0.42, 0.53],
    birds: { n: 7, y: 0.56, z: 0.4, size: 0.022, speed: 0.03 },
    layers: (o, W, V) => [
      sky(0.52, 0.1),
      sheet(0.12, 0.66, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.2, 0.36, { n: Math.round(W * 24), tone: 0.5, lit: 0.45, profile: (t) => 0.52 + 0.3 * Math.sin(t * 9) ** 2 }), { mist: [0.75, 0.46, 0.24] }),
      words(o, V),
      sheet(0.3, 0.72, PAINT.city, (s) => {
        const side = (a: number, b: number) => B.skyline(s, a, b, 0.2, 0.4, { n: Math.max(4, Math.round((b - a) * 19)), tone: 0.46, lit: 0.6, profile: (t) => (a < 0 ? 1 - t * 0.72 : 0.28 + t * 0.72) });
        side(-W / 2, -0.1);
        side(0.1, W / 2);
      }, { mist: [0.6, 0.4, 0.2] }),
      sheet(0.42, 0.44, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.47), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.062) L.bush(s, x + s.rnd(-0.01, 0.01), 0.24 + s.rnd(-0.01, 0.012), 0.044 + s.rnd(0, 0.014), 0.5 + s.rnd(-0.1, 0.1));
      }, { mist: [0.35, 0.36, 0.2] }),
      sheet(0.52, 0.6, PAINT.white, (s) => B.vidhana(s, 0.0, 0.232, 0.78), { air: 0.6 }),
      sheet(0.66, 0.36, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.232, amp: 0.006, freq: 3, seed: 3 })), 0.62);
        for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) L.bush(s, sd * (0.15 + i * 0.075 + (V > 0.6 ? 0.1 : 0)), 0.2 - i * 0.002, 0.026 + i * 0.004, 0.42);
        s.fill(poly([[-0.045, 0.236], [0.045, 0.236], [0.17, -0.2], [-0.17, -0.2]]), 0.98);
      }),
      sheet(0.8, 0.92, PAINT.bloom, (s) => {
        // Gulmohar lines the avenue.
        L.leafTree(s, -V - 0.02, 0.1, 0.56, { tone: 0.55, leaf: 0.06, spread: 1.15 });
        if (V > 0.55) L.leafTree(s, V + 0.02, 0.08, 0.5, { tone: 0.6, leaf: 0.06, spread: 1.1 });
      }, { sway: 0.003, air: 0.4, deep: 0.55 }),
      folks(o, V * 0.38, 0.105),
      frontLeaves(V, { h: 0.24 }),
    ],
  },
  mumbai: {
    horizon: 0.35,
    faces: 255,
    moon: [-0.3, 0.55],
    birds: { n: 6, y: 0.52, z: 0.5, size: 0.022, speed: 0.032 },
    layers: (o, W, V) => [
      sky(0.55, 0.3),
      sheet(0.1, 0.64, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.24, 0.32, { n: Math.round(W * 26), tone: 0.5, lit: 0.5, profile: (t) => 0.4 + 0.5 * Math.sin(t * 11 + 1) ** 2 }), { mist: [0.6, 0.44, 0.33] }),
      words(o, V),
      sea([0, 4], { y: [0.06, 0.35] }),
      sheet(0.32, 0.6, PAINT.steel, (s) => I.cableBridge(s, -W / 2, V * 0.3, 0.345, 0.19, [-V * 0.55 - (V > 0.6 ? 0.1 : 0)], { span: 0.26 }), { mist: [0.35, 0.36, 0.28], air: 0.6 }),
      sea([3, 5], { y: [0.06, 0.35] }),
      afloat(0.42, -0.2, 0.262, 0.13, 0.13, PAINT.boat, (s) => B.boat(s, 0, 0.262, 0.13, { sail: true, tone: 0.4 }), { speed: 0.005 }),
      sheet(0.5, 0.66, PAINT.brick, (s) => {
        I.harbourHotel(s, Math.max(V * 0.78, 0.34), 0.262, 0.62, 0.62);
        s.fill(rect(0.02, 0.0, W, 0.264), 0.3);
      }, { air: 0.55, mist: [0.2, 0.34, 0.2] }),
      sheet(0.57, 0.68, PAINT.stone, (s) => {
        s.fill(rect(V * 0.02, -0.2, W, 0.43), 0.36);
        s.fill(rect(V * 0.02 - 0.01, 0.222, W, 0.014), 0.86);
        for (let i = 0; i < 16; i++) s.fill(rect(V * 0.05 + i * 0.05, 0.15, 0.022, 0.05), 0.18);
        I.gateway(s, V * 0.34 + (V > 0.6 ? 0.04 : 0), 0.236, 0.4);
      }, { air: 0.4 }),
      sea([5, 9], { y: [0.06, 0.35] }),
      afloat(0.68, V * 0.42, 0.158, 0.22, 0.1, PAINT.boat, (s) => B.boat(s, 0, 0.158, 0.22, { people: 3, tone: 0.3 }), { drift: 0.04, bob: 0.004 }),
      folks(o, -V * 0.34, 0.104),
      frontLeaves(V, { h: 0.22, kind: 'palm', left: 0.8, right: 1 }),
    ],
  },
  delhi: {
    horizon: 0.32,
    faces: 262,
    moon: [-0.18, 0.53],
    birds: { n: 8, y: 0.57, z: 0.4, size: 0.018, speed: 0.03 },
    layers: (o, W, V) => [
      sky(0.56, 0.42),
      sheet(0.12, 0.6, PAINT.cityFar, (s) => {
        B.skyline(s, -W / 2, W / 2, 0.2, 0.26, { n: Math.round(W * 22), tone: 0.52, lit: 0.4, profile: (t) => 0.35 + 0.35 * Math.sin(t * 8) ** 2 });
        B.mughal(s, -V * 0.02, 0.28, 0.2);
      }, { mist: [0.65, 0.44, 0.28] }),
      words(o, V),
      kites([{ x: V * 0.1, y: 0.6, w: 0.034, tone: 0.6 }, { x: V * 0.74, y: 0.55, w: 0.026, tone: 0.2 }]),
      sheet(0.34, 0.42, PAINT.forest, (s) => {
        s.fill(rect(-W / 2, -0.2, W, 0.48), 0.4);
        for (let x = -W / 2; x < W / 2; x += 0.058) L.bush(s, x + s.rnd(-0.01, 0.01), 0.25 + s.rnd(-0.01, 0.014), 0.04 + s.rnd(0, 0.016), 0.5 + s.rnd(-0.1, 0.1));
      }, { mist: [0.45, 0.36, 0.2] }),
      sheet(0.42, 0.82, PAINT.brick, (s) => I.qutub(s, -V * 0.6, 0.23, 0.465, 0.56), { air: 0.6, mist: [0.3, 0.34, 0.22] }),
      sheet(0.55, 0.72, PAINT.stone, (s) => I.indiaGate(s, V * 0.32, 0.222, 0.42), { air: 0.45 }),
      sheet(0.68, 0.34, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.225, amp: 0.005, freq: 3, seed: 5 })), 0.62);
        s.fill(poly([[V * 0.32 - 0.06, 0.228], [V * 0.32 + 0.06, 0.228], [V * 0.1 + 0.2, -0.2], [V * 0.1 - 0.24, -0.2]]), 0.98);
        for (let i = 0; i < 6; i++) L.bush(s, -V + i * V * 0.16, 0.19, 0.026, 0.42);
      }),
      sheet(0.82, 0.96, PAINT.gold, (s) => L.leafTree(s, V + 0.03, 0.09, 0.44, { tone: 0.6, leaf: 0.055, spread: 1.2 }), { sway: 0.003, deep: 0.5, air: 0.4 }),
      folks(o, -V * 0.3, 0.105),
      frontLeaves(V, { h: 0.2, kind: 'grass' }),
    ],
  },
  hyderabad: {
    horizon: 0.33,
    faces: 255,
    moon: [-0.3, 0.54],
    birds: { n: 9, y: 0.57, z: 0.42, size: 0.018, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.54, 0.2),
      ridge(0.1, PAINT.haze, 0.38, 0.03, 6, { mist: 0.6, top: 0.62, add: L.bump(-V * 0.7, 0.18, 0.11), draw: (s, at) => {
        // Golconda on its granite hill.
        B.wall(s, -V * 1.1, -V * 0.4, at(-V * 0.7) - 0.05, at(-V * 0.7) - 0.05, 0.05, { towers: 4, tone: 0.35 });
      } }),
      words(o, V),
      sheet(0.3, 0.5, PAINT.slate, (s) => {
        for (let x = -W / 2; x < W / 2; x += 0.13) L.boulders(s, x + s.rnd(-0.03, 0.03), 0.26 + s.rnd(-0.01, 0.02), 0.034 + s.rnd(0, 0.018), 5, 0.5);
        s.fill(rect(-W / 2, -0.2, W, 0.48), 0.36);
      }, { mist: [0.5, 0.4, 0.24] }),
      sheet(0.44, 0.56, PAINT.ochre, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.115, i++) J.riverHouse(s, x + 0.05, 0.225, 0.1, 0.1 + s.rnd(0, 0.09), 0.42 + (i % 3) * 0.12);
      }, { mist: [0.3, 0.36, 0.22], air: 0.6 }),
      sheet(0.55, 0.78, PAINT.temple, (s) => I.charminar(s, V * 0.28, 0.215, 0.445, 0.66), { air: 0.45 }),
      sheet(0.68, 0.34, PAINT.sand, (s) => {
        s.fill(under(L.ridge(s, { y: 0.215, amp: 0.004, freq: 3, seed: 2 })), 0.5);
        // Bazaar awnings with lights strung between them.
        for (let i = 0; i < Math.round(W / 0.1); i++) {
          const x = -W / 2 + i * 0.1 + 0.04;
          if (Math.abs(x - V * 0.28) < 0.17) continue;
          s.fill(rect(x - 0.03, 0.16, 0.06, 0.05), 0.16);
          s.fill(poly([[x - 0.042, 0.205], [x + 0.042, 0.205], [x + 0.034, 0.232], [x - 0.034, 0.232]]), i % 2 ? 0.98 : 0.24);
          for (let k = 0; k < 3; k++) {
            s.fill(rect(x - 0.021 + k * 0.021 - 0.0008, 0.186, 0.0016, 0.02), 0.5);
            s.glow(circle(x - 0.021 + k * 0.021, 0.184, 0.0062), 0.4 + s.r() * 0.6, 0.98);
            s.fill(circle(x - 0.02 + k * 0.02, 0.168, 0.0075), [0.98, 0.7, 0.3][k]);
          }
        }
      }),
      afloat(0.8, -0.3, 0.115, 0.12, 0.1, PAINT.bus, (s) => A.rickshaw(s, 0, 0.115, 0.115), { speed: 0.022, bob: 0.0006, turn: 0.0008 }),
      folks(o, -V * 0.4, 0.105),
      frontLeaves(V, { h: 0.2, left: 0.8, right: 1 }),
    ],
  },
  chennai: {
    horizon: 0.36,
    faces: 90,
    moon: [-0.35, 0.53],
    birds: { n: 6, y: 0.5, z: 0.44, size: 0.02, speed: 0.03 },
    layers: (o, W, V) => [
      sky(0.52, 0.12),
      words(o, V),
      sea([0, 5]),
      afloat(0.34, -0.24, 0.315, 0.11, 0.12, PAINT.boat, (s) => B.boat(s, 0, 0.315, 0.11, { sail: true, tone: 0.4 }), { speed: 0.004 }),
      afloat(0.38, 0.1, 0.29, 0.07, 0.08, PAINT.boat, (s) => B.boat(s, 0, 0.29, 0.07, { sail: true, tone: 0.4 }), { speed: 0.003, phase: 2 }),
      sheet(0.46, 0.7, PAINT.temple, (s) => {
        B.gopuram(s, V * 0.86, 0.3, 0.32, 6);
        B.house(s, V * 0.5, 0.3, 0.07, { floors: 1 });
      }, { air: 0.55 }),
      sheet(0.52, 0.86, PAINT.brick, (s) => B.lighthouse(s, V * 0.42, 0.27, 0.45, 0.9), { air: 0.4 }),
      sheet(0.56, 0.78, PAINT.palm, (s) => {
        L.palm(s, V * 0.68, 0.28, 0.24, -0.12);
        L.palm(s, V * 1.06, 0.28, 0.28, 0.08);
        for (let i = 0; i < 7; i++) L.bush(s, V * (0.24 + i * 0.15), 0.27, 0.02, 0.4);
        s.fill(rect(V * 0.2, -0.2, W, 0.486), 0.34);
      }, { sway: 0.004 }),
      sheet(0.72, 0.34, PAINT.sand, (s) => {
        // The long, wide beach.
        s.fill(under(L.ridge(s, { y: 0.205, amp: 0.004, freq: 2, seed: 4, add: (x) => 0.075 / (1 + Math.exp(-(x - V * 0.1) * 12)) })), 0.62);
        for (let i = 0; i < 40; i++) s.fill(rect(s.rnd(-W / 2, W / 2), s.rnd(0.08, 0.2), 0.012, 0.0022), 0.4);
      }, { deep: 0.6 }),
      sheet(0.78, 0.36, PAINT.wood, (s) => {
        B.boat(s, -V * 0.62, 0.165, 0.26, { tone: 0.5 });
        B.boat(s, V * 0.72, 0.15, 0.22, { tone: 0.42 });
      }, { deep: 0.6 }),
      kites([{ x: -V * 0.45, y: 0.52, w: 0.03, tone: 0.55 }]),
      folks(o, V * 0.1, 0.102),
      frontLeaves(V, { h: 0.2, kind: 'palm', left: 1, right: 0.7 }),
    ],
  },
  pune: {
    horizon: 0.36,
    faces: 265,
    moon: [-0.25, 0.55],
    birds: { n: 7, y: 0.56, z: 0.4, size: 0.02, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.56, 0.62),
      ridge(0.1, PAINT.haze, 0.42, 0.04, 14, { mist: 0.7, top: 0.7, add: (x) => 0.1 * Math.max(0, 1 - Math.abs(x + V * 0.5) / 0.3) }),
      words(o, V),
      ridge(0.24, PAINT.blueHill, 0.34, 0.03, 9, { mist: 0.55, top: 0.62, add: (x) => 0.12 / (1 + Math.exp(-(0.24 - Math.abs(x - V * 0.75)) * 36)), draw: (s, at) => B.wall(s, V * 0.38, V * 1.2, at(V * 0.75) - 0.008, at(V * 0.75) - 0.008, 0.028, { towers: 4, tone: 0.4 }) }),
      ridge(0.36, PAINT.greenHill, 0.29, 0.018, 4, { mist: 0.4, draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.05) L.bush(s, x, at(x) - 0.02, 0.03 + s.rnd(0, 0.014), 0.42 + s.rnd(-0.1, 0.1));
      } }),
      sheet(0.54, 0.72, PAINT.stone, (s) => I.fortGate(s, V * 0.22 + (V > 0.6 ? 0.1 : 0), 0.225, 0.5), { air: 0.45 }),
      sheet(0.68, 0.36, PAINT.tea, (s) => {
        s.fill(under(L.ridge(s, { y: 0.225, amp: 0.005, freq: 3, seed: 12 })), 0.6);
        const c = V * 0.22 + (V > 0.6 ? 0.1 : 0);
        s.fill(poly([[c - 0.055, 0.228], [c + 0.055, 0.228], [c + 0.16, -0.2], [c - 0.2, -0.2]]), 0.98);
        for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) L.bush(s, c + sd * (0.12 + i * 0.075), 0.19, 0.024 + i * 0.003, 0.4);
      }),
      sheet(0.8, 0.94, PAINT.leaf, (s) => L.leafTree(s, -V - 0.01, 0.1, 0.5, { tone: 0.5, leaf: 0.075, spread: 1.15 }), { sway: 0.003, deep: 0.6 }),
      folks(o, V * 0.46, 0.104),
      frontLeaves(V, { h: 0.24, left: 0.6, right: 1 }),
    ],
  },
  kolkata: {
    horizon: 0.36,
    faces: 255,
    moon: [-0.12, 0.56],
    birds: { n: 7, y: 0.6, z: 0.4, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.58, 0.72),
      sheet(0.1, 0.56, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.26, 0.2, { n: Math.round(W * 24), tone: 0.52, lit: 0.45, profile: (t) => 0.3 + 0.4 * Math.sin(t * 9 + 2) ** 2 }), { mist: [0.6, 0.42, 0.33] }),
      words(o, V),
      sea([0, 4], { ramp: PAINT.river, wave: 0.6 }),
      sheet(0.32, 0.7, PAINT.steel, (s) => I.howrah(s, -Math.max(V, 0.42) - 0.12, Math.max(V, 0.42) * 0.9 + 0.12, 0.345, 0.23, 0.46), { air: 0.6, mist: [0.3, 0.38, 0.3] }),
      sea([3, 6], { ramp: PAINT.river, wave: 0.6 }),
      afloat(0.46, -0.1, 0.235, 0.15, 0.15, PAINT.boat, (s) => B.boat(s, 0, 0.235, 0.15, { sail: true, tone: 0.4 }), { speed: 0.005 }),
      sheet(0.56, 0.58, PAINT.marble, (s) => {
        s.fill(rect(V * 0.12, -0.2, W, 0.42), 0.2);
        I.memorial(s, V * 0.56, 0.218, 0.42);
      }, { air: 0.5 }),
      sheet(0.6, 0.42, PAINT.leaf, (s) => {
        for (let i = 0; i < 9; i++) L.bush(s, V * 0.12 + i * 0.07, 0.19, 0.032 + s.rnd(0, 0.01), 0.5);
        s.fill(rect(V * 0.1, -0.2, W, 0.41), 0.36);
      }),
      sea([6, 9], { ramp: PAINT.river, wave: 0.7 }),
      afloat(0.7, -V * 0.4, 0.148, 0.24, 0.09, PAINT.boat, (s) => B.boat(s, 0, 0.148, 0.24, { people: 3, tone: 0.3 }), { drift: 0.04, bob: 0.004, phase: 1 }),
      folks(o, V * 0.34, 0.104),
      afloat(0.94, 0.2, 0.08, 0.17, 0.09, PAINT.taxi, (s) => A.car(s, 0, 0.08, 0.16), { speed: 0.03, bob: 0.0005, turn: 0.0006 }),
      frontLeaves(V, { h: 0.2, left: 1, right: 0.7 }),
    ],
  },
  ahmedabad: {
    horizon: 0.34,
    faces: 262,
    moon: [-0.5, 0.52],
    birds: { n: 6, y: 0.47, z: 0.4, size: 0.017, speed: 0.026 },
    layers: (o, W, V) => [
      sky(0.55, 0.36),
      sheet(0.12, 0.58, PAINT.cityFar, (s) => B.skyline(s, -W / 2, W / 2, 0.24, 0.22, { n: Math.round(W * 24), tone: 0.5, lit: 0.5, profile: (t) => 0.4 + 0.4 * Math.sin(t * 7) ** 2 }), { mist: [0.6, 0.42, 0.3] }),
      words(o, V),
      kites([{ x: -V * 0.72, y: 0.57, w: 0.036, tone: 0.55 }, { x: -V * 0.3, y: 0.51, w: 0.028, tone: 0.16 }, { x: -V * 0.02, y: 0.585, w: 0.032, tone: 0.92 }, { x: V * 0.86, y: 0.6, w: 0.026, tone: 0.5 }]),
      sheet(0.34, 0.5, PAINT.ochre, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.105, i++) J.riverHouse(s, x + 0.05, 0.28, 0.094, 0.06 + s.rnd(0, 0.08), 0.42 + (i % 3) * 0.13);
      }, { mist: [0.4, 0.38, 0.26], air: 0.6 }),
      sea([3, 9], { ramp: PAINT.river, wave: 0.5, y: [0.05, 0.34] }),
      sheet(0.48, 0.42, PAINT.white, (s) => {
        // The footbridge, a loose weave of steel.
        const y = (x: number) => 0.262 + 0.05 * Math.cos(((x + V * 0.2) / (V * 1.5)) * Math.PI) ** 2;
        for (let i = 0; i < 46; i++) {
          const x = -W / 2 + (W * i) / 46;
          s.line(poly([[x, 0.255], [x + W / 46, y(x + W / 46)]], false), 0.0026, i % 3 ? 0.8 : 0.1);
          s.line(poly([[x, y(x)], [x + W / 46, 0.255]], false), 0.0026, i % 2 ? 0.9 : 0.2);
          s.line(poly([[x, y(x)], [x + W / 46, y(x + W / 46)]], false), 0.005, 0.6);
          if (i % 3 === 0) s.glow(rect(x, 0.252, 0.008, 0.006), 0.4 + s.r() * 0.6, 0.9);
        }
        s.fill(rect(-W / 2, 0.248, W, 0.007), 0.8);
        for (let i = 0; i < 5; i++) s.fill(rect(-V * 1.1 + i * V * 0.55, 0.1, 0.018, 0.15), 0.3);
      }, { air: 0.5 }),
      sheet(0.66, 0.76, PAINT.temple, (s) => {
        const w = 0.28;
        const x = V * 0.46;
        s.fill(rect(x - w * 0.72, -0.2, W, 0.4), 0.36);
        I.treeWindow(s, x, 0.16, w, 0.37, 0.55);
      }, { air: 0.3, deep: 0.55 }),
      folks(o, -V * 0.42, 0.104),
      frontLeaves(V, { h: 0.2, kind: 'grass' }),
    ],
  },
  kochi: {
    horizon: 0.36,
    faces: 265,
    moon: [0.12, 0.54],
    birds: { n: 6, y: 0.5, z: 0.44, size: 0.02, speed: 0.03 },
    layers: (o, W, V) => [
      sky(0.52, 0.5),
      ridge(0.12, PAINT.greenHill, 0.355, 0.008, 3, { mist: 0.6, top: 0.5, add: (x) => (x < -V * 0.2 ? 0.012 : 0), draw: (s, at) => {
        for (let x = -W / 2; x < W / 2; x += 0.05) L.palm(s, x + s.rnd(-0.015, 0.015), at(x) - 0.01, 0.06 + s.rnd(0, 0.03), s.rnd(-0.1, 0.1), 0.45, 6);
      } }),
      words(o, V),
      sea([0, 5], { ramp: PAINT.lagoon }),
      sheet(0.48, 0.66, PAINT.white, (s) => {
        s.fill(rect(V * 0.26, -0.2, W, 0.47), 0.2);
        B.church(s, Math.max(V * 0.74, 0.3), 0.23, 0.36, 0.9, false);
      }, { air: 0.55 }),
      sheet(0.54, 0.76, PAINT.palm, (s) => {
        L.palm(s, V * 0.42, 0.24, 0.34, -0.1);
        L.palm(s, V * 1.1, 0.24, 0.36, 0.05);
        for (let i = 0; i < 7; i++) L.bush(s, V * (0.24 + i * 0.15), 0.225, 0.024 + s.rnd(0, 0.01), 0.42);
        s.fill(rect(V * 0.22, -0.2, W, 0.445), 0.34);
      }, { sway: 0.004 }),
      sheet(0.6, 0.84, PAINT.wood, (s) => {
        I.chineseNet(s, -V * 0.28, 0.17, 0.5, 1, 0.5);
        if (V > 0.6) I.chineseNet(s, -V * 0.82, 0.2, 0.36, 1, 0.5);
      }, { deep: 0.5 }),
      sea([5, 9], { ramp: PAINT.lagoon }),
      afloat(0.7, V * 0.4, 0.15, 0.2, 0.08, PAINT.boat, (s) => B.boat(s, 0, 0.15, 0.2, { people: 2, tone: 0.3 }), { drift: 0.04, bob: 0.004 }),
      folks(o, V * 0.36, 0.104),
      frontLeaves(V, { h: 0.24, kind: 'palm', left: 1, right: 0.9 }),
    ],
  },
  jaipur: {
    horizon: 0.36,
    faces: 268,
    moon: [-0.55, 0.54],
    birds: { n: 8, y: 0.6, z: 0.42, size: 0.018, speed: 0.028 },
    layers: (o, W, V) => [
      sky(0.58, 0.05),
      ridge(0.12, PAINT.haze, 0.42, 0.05, 23, { mist: 0.7, top: 0.7 }),
      words(o, V),
      ridge(0.26, PAINT.dune, 0.37, 0.035, 17, { mist: 0.55, top: 0.66, add: L.bump(-V * 0.55, 0.26, 0.1), draw: (s, at) => {
        // The fort wall follows the ridge.
        for (let x = -W / 2; x < W / 2; x += 0.012) {
          s.fill(rect(x, at(x) - 0.03, 0.0125, 0.046), 0.7);
          s.fill(rect(x, at(x) + 0.016, 0.007, 0.008), 0.7);
        }
        for (let x = -W / 2 + 0.05; x < W / 2; x += 0.14) {
          s.fill(rect(x - 0.018, at(x) - 0.05, 0.036, 0.085), 0.84);
          I.cupola(s, x, at(x) + 0.034, 0.034, 0.7);
        }
      } }),
      kites([{ x: -V * 0.62, y: 0.55, w: 0.034, tone: 0.55 }, { x: -V * 0.2, y: 0.6, w: 0.026, tone: 0.16 }]),
      sheet(0.42, 0.5, PAINT.pink, (s) => {
        for (let x = -W / 2, i = 0; x < W / 2; x += 0.13, i++) J.riverHouse(s, x + 0.05, 0.23, 0.12, 0.1 + s.rnd(0, 0.06), 0.4 + (i % 2) * 0.12);
      }, { mist: [0.3, 0.36, 0.24], air: 0.55 }),
      sheet(0.55, 0.78, PAINT.pink, (s) => I.windPalace(s, V * 0.3, 0.215, 0.54, 0.6), { air: 0.35 }),
      sheet(0.68, 0.34, PAINT.sand, (s) => {
        s.fill(under(L.ridge(s, { y: 0.218, amp: 0.003, freq: 3, seed: 3 })), 0.45);
        for (let i = 0; i < 9; i++) {
          const x = -W / 2 + ((i + 0.5) * W) / 9;
          if (Math.abs(x - V * 0.3) < 0.1) continue;
          s.fill(rect(x - 0.034, 0.165, 0.068, 0.045), 0.14);
          for (let k = 0; k < 3; k++) {
            s.fill(rect(x - 0.022 + k * 0.022 - 0.0008, 0.188, 0.0016, 0.018), 0.5);
            s.glow(circle(x - 0.022 + k * 0.022, 0.186, 0.0064), 0.4 + s.r() * 0.6, 0.98);
            s.fill(circle(x - 0.021 + k * 0.021, 0.17, 0.008), [0.3, 0.98, 0.7][k]);
          }
          s.fill(poly([[x - 0.046, 0.204], [x + 0.046, 0.204], [x + 0.036, 0.23], [x - 0.036, 0.23]]), i % 2 ? 0.98 : 0.3);
        }
      }),
      sheet(0.8, 0.4, PAINT.bloom, (s) => {
        for (let i = 0; i < 5; i++) L.bush(s, -V - 0.04 + i * 0.05, 0.12 + (i % 2) * 0.05, 0.05, 0.56);
      }, { deep: 0.5, sway: 0.003 }),
      folks(o, -V * 0.28, 0.104),
      frontLeaves(V, { h: 0.2, left: 0.7, right: 0.95 }),
    ],
  },
};
