// Landmarks of India for the paper world. Each stands on (x, y), centred, and is h tall or w wide.
import { finial } from './built';
import { arch, circle, curve, dome, leaf, mix, oval, path, poly, type Pt, rect, type Sheet } from './sheet';

const box = (s: Sheet, x: number, y: number, w: number, h: number, tone: number) => s.fill(rect(x - w / 2, y, w, h), tone);
const lamp = (s: Sheet, x: number, y: number, r: number, order = 0.9) => s.glow(circle(x, y, r), order, 0.9);
/** A small pillared dome, as on every palace roof. */
export function cupola(s: Sheet, x: number, y: number, w: number, tone: number, bulge = 0.08) {
  box(s, x, y, w, w * 0.08, tone + 0.2);
  for (const k of [-0.38, 0, 0.38]) box(s, x + k * w, y + w * 0.08, w * 0.11, w * 0.42, tone);
  box(s, x, y + w * 0.5, w * 1.2, w * 0.09, tone + 0.34);
  s.fill(dome(x, y + w * 0.58, w * 0.92, w * 0.6, bulge), tone + 0.12);
  finial(s, x, y + w * 1.16, w * 0.32, 1);
}

// ---------- Mumbai ----------
export function gateway(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    box(s, 0, 0, 1.08, 0.03, tone + 0.25);
    box(s, 0, 0.03, 1.02, 0.02, tone - 0.1);
    box(s, 0, 0.05, 0.96, 0.56, tone);
    for (const sd of [-1, 1]) {
      const cx = sd * 0.345;
      s.glow(arch(cx, 0.05, 0.17, 0.36, 'point'), 0.75, tone - 0.38);
      s.cut(arch(cx, 0.05, 0.115, 0.29, 'point'));
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) s.glow(rect(cx - 0.074 + i * 0.041, 0.45 + r * 0.05, 0.022, 0.034), 0.3 + s.r() * 0.6, tone - 0.35);
      box(s, sd * 0.475, 0.05, 0.03, 0.56, tone + 0.16);
    }
    box(s, 0, 0.58, 1.0, 0.024, tone + 0.38);
    for (let i = 0; i < 24; i++) box(s, -0.47 + i * 0.041, 0.604, 0.02, 0.022, tone + 0.1);
    s.fill(dome(0, 0.7, 0.3, 0.14, 0.02), tone - 0.05);
    box(s, 0, 0.05, 0.42, 0.68, tone + 0.1);
    box(s, 0, 0.7, 0.45, 0.026, tone + 0.42);
    for (let i = 0; i < 9; i++) s.glow(arch(-0.148 + i * 0.037, 0.62, 0.02, 0.055, 'round'), 0.5 + s.r() * 0.4, tone - 0.35);
    s.glow(arch(0, 0.05, 0.29, 0.54, 'point'), 0.96, tone - 0.4);
    s.cut(arch(0, 0.05, 0.215, 0.45, 'point'));
    for (const cx of [-0.225, -0.13, 0.13, 0.225]) {
      const big = Math.abs(cx) > 0.2;
      box(s, cx, 0.05, big ? 0.05 : 0.036, big ? 0.8 : 0.7, tone + 0.2);
      if (big) {
        for (const yy of [0.3, 0.5, 0.72]) box(s, cx, yy, 0.062, 0.014, tone + 0.42);
        box(s, cx, 0.85, 0.066, 0.014, tone + 0.42);
        s.fill(dome(cx, 0.864, 0.056, 0.05, 0.1), tone + 0.1);
        finial(s, cx, 0.912, 0.04, 1);
      } else {
        s.fill(dome(cx, 0.75, 0.04, 0.036, 0.1), tone + 0.1);
        finial(s, cx, 0.784, 0.034, 1);
      }
    }
  });
}
/** A bridge hung from tall towers by straight cables. */
export function cableBridge(s: Sheet, x0: number, x1: number, y: number, h: number, towers: number[], o: { tone?: number; span?: number; deck?: number } = {}) {
  const tone = o.tone ?? 0.5;
  const deck = o.deck ?? h * 0.055;
  const span = o.span ?? h * 1.25;
  for (const tx of towers) {
    for (let i = 1; i <= 11; i++) {
      const top = y + h * (0.93 - i * 0.028);
      for (const sd of [-1, 1]) s.line(poly([[tx, top], [tx + (sd * span * i) / 11, y + deck]], false), h * 0.0065, tone + 0.28);
    }
    s.fill(poly([[tx - h * 0.12, y - h * 0.5], [tx - h * 0.02, y + h * 0.66], [tx - h * 0.016, y + h], [tx + h * 0.016, y + h], [tx + h * 0.02, y + h * 0.66], [tx + h * 0.12, y - h * 0.5], [tx + h * 0.075, y - h * 0.5], [tx, y + h * 0.54], [tx - h * 0.075, y - h * 0.5]]), tone);
    lamp(s, tx, y + h * 1.0, h * 0.014, 1);
  }
  s.fill(rect(x0, y, x1 - x0, deck), tone + 0.3);
  s.fill(rect(x0, y - deck * 0.5, x1 - x0, deck * 0.5), tone - 0.25);
  const n = Math.round((x1 - x0) / (h * 0.16));
  for (let i = 0; i < n; i++) {
    const cx = x0 + ((x1 - x0) * (i + 0.5)) / n;
    s.fill(rect(cx - h * 0.003, y + deck, h * 0.006, h * 0.07), tone);
    lamp(s, cx, y + deck + h * 0.075, h * 0.011, 0.45 + s.r() * 0.5);
    if (i % 4 === 0 && !towers.some((t) => Math.abs(t - cx) < h * 0.14)) s.fill(rect(cx - h * 0.02, y - h * 0.5, h * 0.04, h * 0.5), tone - 0.2);
  }
}
/** The grand old hotel on the harbour. w wide. */
export function harbourHotel(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    box(s, 0, 0, 1, 0.27, tone);
    for (let f = 0; f < 4; f++) {
      box(s, 0, 0.055 + f * 0.062, 1.01, 0.007, tone + 0.34);
      for (let i = 0; i < 26; i++) s.glow(arch(-0.47 + i * 0.0376, 0.012 + f * 0.062, 0.018, 0.036, f % 2 ? 'round' : 'point'), 0.25 + s.r() * 0.7, tone - 0.38);
    }
    for (const cx of [-0.47, -0.2, 0.2, 0.47]) {
      box(s, cx, 0, 0.075, 0.31, tone + 0.14);
      for (let f = 0; f < 4; f++) s.glow(arch(cx, 0.018 + f * 0.066, 0.03, 0.044, 'round'), 0.4 + s.r() * 0.6, tone - 0.35);
      box(s, cx, 0.305, 0.09, 0.012, tone + 0.4);
      s.fill(dome(cx, 0.317, 0.076, 0.075, 0.12), tone - 0.28);
      finial(s, cx, 0.388, 0.04, 1);
    }
    box(s, 0, 0.27, 0.2, 0.05, tone + 0.1);
    for (let i = 0; i < 7; i++) s.glow(arch(-0.075 + i * 0.025, 0.277, 0.014, 0.034, 'round'), 0.9, tone - 0.35);
    box(s, 0, 0.318, 0.21, 0.01, tone + 0.4);
    s.fill(dome(0, 0.327, 0.185, 0.14, 0.03), tone - 0.3);
    s.inside(dome(0, 0.327, 0.185, 0.14, 0.03), () => {
      for (let i = -3; i <= 3; i++) s.line(path((p) => {
        p.moveTo(i * 0.03, 0.327);
        p.quadraticCurveTo(i * 0.03, 0.41, i * 0.006, 0.467);
      }), 0.004, tone + 0.05);
    });
    box(s, 0, 0.46, 0.036, 0.03, tone + 0.2);
    s.fill(dome(0, 0.49, 0.036, 0.026), tone - 0.28);
    finial(s, 0, 0.512, 0.05, 1);
  });
}

// ---------- Delhi ----------
export function indiaGate(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    box(s, 0, 0, 0.86, 0.035, tone + 0.25);
    box(s, 0, 0.035, 0.76, 0.09, tone - 0.06);
    box(s, 0, 0.115, 0.79, 0.016, tone + 0.34);
    box(s, 0, 0.13, 0.7, 0.62, tone);
    // light and shade on the two piers
    s.fill(rect(0.18, 0.13, 0.17, 0.62), tone - 0.16);
    s.glow(arch(0, 0.035, 0.36, 0.62, 'round'), 0.95, tone - 0.42);
    s.cut(arch(0, 0.035, 0.28, 0.57, 'round'));
    for (const sd of [-1, 1]) {
      s.fill(arch(sd * 0.27, 0.16, 0.085, 0.26, 'round'), tone - 0.32);
      s.fill(circle(sd * 0.27, 0.53, 0.03), tone + 0.32);
    }
    box(s, 0, 0.66, 0.74, 0.02, tone + 0.42);
    box(s, 0, 0.745, 0.78, 0.028, tone + 0.42);
    for (let i = 0; i < 22; i++) box(s, -0.336 + i * 0.032, 0.7, 0.014, 0.028, tone - 0.24);
    box(s, 0, 0.773, 0.56, 0.055, tone + 0.06);
    box(s, 0, 0.828, 0.4, 0.05, tone - 0.06);
    box(s, 0, 0.876, 0.43, 0.014, tone + 0.38);
    box(s, 0, 0.89, 0.24, 0.045, tone + 0.05);
    s.fill(path((p) => {
      p.moveTo(-0.1, 0.99);
      p.quadraticCurveTo(-0.08, 0.93, 0, 0.93);
      p.quadraticCurveTo(0.08, 0.93, 0.1, 0.99);
      p.closePath();
    }), tone + 0.36);
  });
}
export function qutub(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    let yy = 0;
    let w = 0.2;
    for (const [i, th] of [0.32, 0.22, 0.17, 0.13, 0.09].entries()) {
      const nw = w * (0.8 - i * 0.01);
      const p = poly([[-w / 2, yy], [w / 2, yy], [nw / 2, yy + th], [-nw / 2, yy + th]]);
      s.fill(p, i > 2 ? tone + 0.26 : tone);
      s.inside(p, () => {
        const n = 7;
        for (let k = 0; k < n; k++) {
          const u = Math.sin(((k + 0.5) / n - 0.5) * 2.7) / 2;
          s.line(poly([[u * w * 1.02, yy], [u * nw * 1.02, yy + th]], false), w * (0.055 - Math.abs(u) * 0.06), tone + (k % 2 ? 0.3 : -0.24));
        }
        s.fill(poly([[w * 0.2, yy], [w, yy], [w, yy + th], [nw * 0.2, yy + th]]), tone - 0.2);
        s.fill(rect(-w, yy + th * 0.42, w * 2, 0.012), tone + 0.4);
      });
      s.fill(poly([[-nw / 2 - 0.006, yy + th - 0.022], [nw / 2 + 0.006, yy + th - 0.022], [nw / 2 + 0.03, yy + th + 0.004], [-nw / 2 - 0.03, yy + th + 0.004]]), tone - 0.3);
      box(s, 0, yy + th + 0.002, nw + 0.066, 0.012, tone + 0.42);
      s.glow(arch(0, yy + 0.02, w * 0.16, th * 0.24, 'round'), 0.4 + i * 0.14, tone - 0.4);
      yy += th + 0.012;
      w = nw * 0.92;
    }
    s.fill(dome(0, yy, w * 0.7, 0.025), tone);
  });
}

// ---------- Hyderabad ----------
export function charminar(s: Sheet, x: number, y: number, h: number, tone = 0.6) {
  s.at(x, y, h, () => {
    const minar = (cx: number, t: number, k: number) => {
      const w = 0.075 * k;
      s.fill(poly([[cx - w * 0.62, 0.02], [cx + w * 0.62, 0.02], [cx + w * 0.46, 0.86], [cx - w * 0.46, 0.86]]), t);
      s.fill(poly([[cx + w * 0.12, 0.02], [cx + w * 0.62, 0.02], [cx + w * 0.46, 0.86], [cx + w * 0.1, 0.86]]), t - 0.18);
      for (const yy of [0.4, 0.545, 0.665, 0.77]) {
        s.fill(poly([[cx - w * 0.55, yy - 0.016], [cx + w * 0.55, yy - 0.016], [cx + w * 0.86, yy], [cx - w * 0.86, yy]]), t - 0.3);
        box(s, cx, yy, w * 1.76, 0.012, t + 0.32);
      }
      for (const yy of [0.58, 0.69]) s.glow(arch(cx, yy, w * 0.36, 0.05, 'round'), 0.7, t - 0.4);
      s.fill(dome(cx, 0.86, w * 1.02, 0.082, 0.18), t + 0.14);
      finial(s, cx, 0.936, 0.062, 1);
    };
    minar(-0.215, tone - 0.24, 0.86);
    minar(0.215, tone - 0.24, 0.86);
    box(s, 0, 0, 0.78, 0.022, tone + 0.25);
    box(s, 0, 0.02, 0.62, 0.52, tone);
    s.glow(arch(0, 0.02, 0.3, 0.38, 'point'), 0.97, tone - 0.4);
    s.cut(arch(0, 0.02, 0.23, 0.32, 'point'));
    for (const sd of [-1, 1]) s.fill(arch(sd * 0.225, 0.05, 0.075, 0.24, 'point'), tone - 0.24);
    s.fill(circle(0, 0.435, 0.02), tone + 0.36);
    box(s, 0, 0.4, 0.68, 0.014, tone + 0.4);
    for (let i = 0; i < 11; i++) s.glow(arch(-0.245 + i * 0.049, 0.462, 0.03, 0.058, 'round'), 0.35 + s.r() * 0.55, tone - 0.36);
    box(s, 0, 0.535, 0.66, 0.014, tone + 0.4);
    for (let i = 0; i < 17; i++) s.glow(arch(-0.264 + i * 0.033, 0.55, 0.019, 0.034, 'round'), 0.3 + s.r() * 0.6, tone - 0.2);
    box(s, 0, 0.586, 0.62, 0.01, tone + 0.3);
    minar(-0.33, tone + 0.04, 1);
    minar(0.33, tone + 0.04, 1);
  });
}

// ---------- Kolkata ----------
export function howrah(s: Sheet, x0: number, x1: number, y: number, h: number, tone = 0.5) {
  const L = x1 - x0;
  const a = x0 + L * 0.27;
  const b = x0 + L * 0.73;
  const top = (x: number) => {
    if (x <= a) return mix(0.16, 1, ((x - x0) / (a - x0)) ** 1.7);
    if (x >= b) return mix(0.16, 1, ((x1 - x) / (x1 - b)) ** 1.7);
    const u = (x - a) / (b - a);
    return 1 - 0.7 * (1 - Math.abs(2 * u - 1) ** 2.1);
  };
  const n = 26;
  const P = (i: number): [number, number, number] => {
    const x = x0 + (L * i) / n;
    return [x, y + h * 0.12, y + h * (0.12 + 0.88 * top(x))];
  };
  for (let i = 0; i < n; i++) {
    const [xa, la, ta] = P(i);
    const [xb, lb, tb] = P(i + 1);
    s.line(poly([[xa, ta], [xb, tb]], false), h * 0.045, tone + 0.14);
    s.line(poly([[xa, la], [xa, ta]], false), h * 0.018, tone);
    const ym = (la + ta) / 2;
    const yn = (lb + tb) / 2;
    if (ta - la > h * 0.3) {
      s.line(poly([[xa, la], [xb, yn]], false), h * 0.014, tone - 0.12);
      s.line(poly([[xa, ta], [xb, yn]], false), h * 0.014, tone - 0.12);
      void ym;
    } else s.line(i % 2 ? poly([[xa, la], [xb, tb]], false) : poly([[xa, ta], [xb, lb]], false), h * 0.014, tone - 0.12);
  }
  s.fill(rect(x0 - 0.2, y + h * 0.085, L + 0.4, h * 0.05), tone + 0.3);
  s.fill(rect(x0 - 0.2, y + h * 0.05, L + 0.4, h * 0.035), tone - 0.25);
  for (const t of [a, b]) {
    s.fill(poly([[t - h * 0.05, y - h * 0.2], [t - h * 0.028, y + h * 1.02], [t + h * 0.028, y + h * 1.02], [t + h * 0.05, y - h * 0.2]]), tone + 0.18);
    s.fill(rect(t - h * 0.12, y - h * 0.4, h * 0.24, h * 0.3), tone - 0.2);
    lamp(s, t, y + h * 1.03, h * 0.022, 1);
  }
  for (let i = 0; i < 22; i++) lamp(s, x0 + (L * (i + 0.5)) / 22, y + h * 0.16, h * 0.014, 0.3 + s.r() * 0.65);
}
/** A white marble memorial: one great dome between four corner towers. w wide. */
export function memorial(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  s.at(x, y, w, () => {
    box(s, 0, 0, 1.06, 0.03, tone + 0.25);
    box(s, 0, 0.03, 0.94, 0.17, tone);
    for (let i = 0; i < 18; i++) if (Math.abs(-0.44 + i * 0.0518) > 0.17) s.glow(arch(-0.44 + i * 0.0518, 0.045, 0.026, 0.1, 'round'), 0.3 + s.r() * 0.6, tone - 0.38);
    box(s, 0, 0.19, 0.97, 0.015, tone + 0.38);
    for (const sd of [-1, 1]) {
      box(s, sd * 0.44, 0.03, 0.12, 0.22, tone + 0.1);
      s.glow(arch(sd * 0.44, 0.05, 0.05, 0.13, 'round'), 0.7, tone - 0.38);
      box(s, sd * 0.44, 0.245, 0.135, 0.013, tone + 0.4);
      cupola(s, sd * 0.44, 0.255, 0.075, tone);
      cupola(s, sd * 0.21, 0.205, 0.062, tone);
    }
    box(s, 0, 0.03, 0.3, 0.24, tone + 0.12);
    s.glow(arch(0, 0.03, 0.15, 0.2, 'round'), 0.98, tone - 0.42);
    for (const k of [-0.115, 0.115]) box(s, k, 0.03, 0.028, 0.2, tone + 0.34);
    box(s, 0, 0.262, 0.32, 0.016, tone + 0.4);
    box(s, 0, 0.278, 0.23, 0.07, tone);
    for (let i = 0; i < 8; i++) s.glow(arch(-0.09 + i * 0.0257, 0.286, 0.014, 0.05, 'round'), 0.88, tone - 0.36);
    box(s, 0, 0.345, 0.245, 0.012, tone + 0.4);
    const d = dome(0, 0.357, 0.215, 0.16, 0.015);
    s.fill(d, tone + 0.16);
    s.inside(d, () => {
      s.fill(poly([[0.03, 0.35], [0.2, 0.35], [0.2, 0.53], [0.01, 0.53], [0.06, 0.46]]), tone - 0.1);
      for (let i = -3; i <= 3; i++) s.line(path((p) => {
        p.moveTo(i * 0.034, 0.357);
        p.quadraticCurveTo(i * 0.034, 0.46, i * 0.006, 0.518);
      }), 0.0035, tone - 0.16);
    });
    box(s, 0, 0.51, 0.05, 0.035, tone + 0.1);
    s.fill(dome(0, 0.545, 0.052, 0.032), tone + 0.2);
    finial(s, 0, 0.572, 0.05, 1);
  });
}

// ---------- Ahmedabad ----------
/** A stone window carved as a tree, light coming through the leaves. w wide, h tall. */
export function treeWindow(s: Sheet, x: number, y: number, w: number, h: number, tone = 0.5) {
  const wall = path((p) => {
    p.moveTo(x - w * 0.66, y);
    p.lineTo(x - w * 0.66, y + h * 1.13);
    p.lineTo(x + w * 0.66, y + h * 1.13);
    p.lineTo(x + w * 0.66, y);
    p.closePath();
  });
  s.fill(wall, tone);
  s.fill(rect(x - w * 0.72, y + h * 1.1, w * 1.44, h * 0.05), tone + 0.35);
  for (let i = 0; i < 12; i++) s.fill(arch(x - w * 0.6 + (w * 1.2 * (i + 0.5)) / 12, y + h * 1.15, w * 0.075, h * 0.06, 'point'), tone);
  const win = arch(x, y + h * 0.1, w, h * 0.92, 'round');
  s.line(win, w * 0.05, tone + 0.34);
  s.fill(win, tone + 0.12);
  s.inside(win, () => {
    // Cut every gap between the branches: leaves and curls.
    const foot = y + h * 0.1;
    const trunk = (t: number) => foot + h * 0.62 * t;
    const holes: [number, number, number, number][] = [];
    for (let r = 0; r < 9; r++) {
      const n = 4 + r;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.06 + (0.88 * (i + 0.5)) / n);
        const d = 0.1 + r * 0.1;
        holes.push([x + Math.cos(a) * d * w * 0.56, foot + h * 0.12 + Math.sin(a) * d * h * 0.92, a, 0.036 + r * 0.0022]);
      }
    }
    for (const [hx, hy, a, k] of holes) {
      const g = a + 0.55 * (hx > x ? 1 : -1);
      const L = w * k;
      s.cut(leaf(hx - Math.cos(g) * L, hy - Math.sin(g) * L, hx + Math.cos(g) * L, hy + Math.sin(g) * L, L * 0.52, 0.5));
    }
    for (let i = 0; i < 7; i++) for (const sd of [-1, 1]) s.cut(circle(x + sd * w * (0.07 + i * 0.066), foot + h * 0.05, w * 0.017));
    // The trunk and boughs, left as stone.
    s.line(path((p) => curve(p, [[x, foot], [x - w * 0.02, trunk(0.3)], [x + w * 0.015, trunk(0.6)], [x, trunk(1)]])), w * 0.034, tone + 0.2);
    for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) s.line(path((p) => curve(p, [[x, trunk(0.12 + i * 0.17)], [x + sd * w * 0.17, trunk(0.3 + i * 0.2)], [x + sd * w * (0.4 - i * 0.05), trunk(0.34 + i * 0.27)], [x + sd * w * (0.45 - i * 0.07), trunk(0.16 + i * 0.27)]])), w * 0.013, tone + 0.2);
  });
}

// ---------- Kochi ----------
/** A cantilevered fishing net, dipping in and out of the harbour. */
export function chineseNet(s: Sheet, x: number, y: number, h: number, flip = 1, tone = 0.4) {
  s.at(x, y, h * flip, () => {
    const pole = (a: Pt, b: Pt, w = 0.014) => s.line(poly([a, b], false), w, tone);
    // Legs and platform.
    pole([0.1, -0.12], [0.16, 0.2], 0.022);
    pole([0.32, -0.12], [0.26, 0.2], 0.022);
    s.fill(rect(0.04, 0.16, 0.36, 0.022), tone + 0.2);
    // The great arm.
    pole([0.2, 0.18], [-0.24, 0.98], 0.022);
    pole([0.28, 0.18], [-0.24, 0.98], 0.016);
    pole([0.2, 0.18], [0.56, 0.72], 0.016);
    pole([0.56, 0.72], [-0.24, 0.98], 0.008);
    for (let i = 0; i < 4; i++) {
      s.line(poly([[0.5 - i * 0.045, 0.66 - i * 0.068], [0.5 - i * 0.045, 0.5 - i * 0.07]], false), 0.005, tone);
      s.fill(oval(0.5 - i * 0.045, 0.47 - i * 0.07, 0.024, 0.03), tone - 0.2);
    }
    // Four bent ribs and the net between them.
    const tip: Pt = [-0.24, 0.98];
    const c: Pt[] = [[-0.66, 0.5], [-0.42, 0.34], [-0.06, 0.36], [0.12, 0.54]];
    const net = path((p) => {
      p.moveTo(c[0][0], c[0][1]);
      p.quadraticCurveTo(-0.5, 0.36, c[1][0], c[1][1]);
      p.quadraticCurveTo(-0.24, 0.2, c[2][0], c[2][1]);
      p.quadraticCurveTo(0.06, 0.42, c[3][0], c[3][1]);
      p.quadraticCurveTo(-0.26, 0.3, c[0][0], c[0][1]);
      p.closePath();
    });
    s.inside(net, () => {
      for (let i = -22; i < 22; i++) {
        s.line(poly([[i * 0.036 - 0.25, 0], [i * 0.036 + 0.2, 0.7]], false), 0.0042, tone + 0.3);
        s.line(poly([[i * 0.036 + 0.2, 0], [i * 0.036 - 0.25, 0.7]], false), 0.0042, tone + 0.3);
      }
    });
    s.line(net, 0.009, tone + 0.2);
    for (const k of c) s.line(path((p) => {
      p.moveTo(tip[0], tip[1]);
      p.quadraticCurveTo(mix(tip[0], k[0], 0.75), mix(tip[1], k[1], 0.25), k[0], k[1]);
    }), 0.009, tone);
    // Fishermen.
    for (const [px, k] of [[0.1, 1], [0.34, 0.9]] as const) {
      s.fill(oval(px, 0.255, 0.018, 0.07 * k), tone - 0.15);
      s.fill(circle(px, 0.345 * k + 0.03 * (1 - k), 0.018), tone - 0.15);
    }
  }, h);
}

// ---------- Jaipur ----------
/** The palace of winds: storeys of little domed bay windows, stepping up to a crown. w wide. */
export function windPalace(s: Sheet, x: number, y: number, w: number, tone = 0.55) {
  s.at(x, y, w, () => {
    const bay = (cx: number, yy: number, bw: number, bh: number) => {
      s.fill(poly([[cx - bw * 0.42, yy + bh * 0.02], [cx + bw * 0.42, yy + bh * 0.02], [cx + bw * 0.46, yy + bh * 0.66], [cx - bw * 0.46, yy + bh * 0.66]]), tone + 0.14);
      s.fill(poly([[cx + bw * 0.16, yy + bh * 0.02], [cx + bw * 0.42, yy + bh * 0.02], [cx + bw * 0.46, yy + bh * 0.66], [cx + bw * 0.16, yy + bh * 0.66]]), tone - 0.06);
      s.glow(arch(cx - bw * 0.03, yy + bh * 0.2, bw * 0.28, bh * 0.38, 'cusp'), 0.3 + s.r() * 0.68, tone - 0.42);
      for (const k of [-0.31, 0.29]) s.glow(arch(cx + bw * k, yy + bh * 0.24, bw * 0.12, bh * 0.28, 'round'), 0.3 + s.r() * 0.6, tone - 0.36);
      box(s, cx, yy + bh * 0.64, bw * 1.04, bh * 0.05, tone + 0.42);
      s.fill(dome(cx, yy + bh * 0.68, bw * 0.84, bh * 0.24, 0.04), tone + 0.28);
      finial(s, cx, yy + bh * 0.9, bh * 0.16, 1);
    };
    const fl: [number, number, number][] = [[0, 0.22, 11], [0.22, 0.2, 11], [0.42, 0.18, 9], [0.6, 0.16, 5], [0.76, 0.14, 3]];
    box(s, 0, 0, 1.0, 0.02, tone + 0.3);
    for (const [k, [yy, th, n]] of fl.entries()) {
      const fw = (n / 11) * 0.98;
      box(s, 0, yy, fw, th, tone - 0.08);
      box(s, 0, yy + th - 0.012, fw + 0.014, 0.014, tone + 0.38);
      if (k === 0) {
        s.glow(arch(0, 0, 0.09, 0.16, 'cusp'), 0.98, tone - 0.42);
        for (let i = 0; i < n; i++) {
          const cx = -fw / 2 + (fw * (i + 0.5)) / n;
          if (Math.abs(cx) > 0.06) s.glow(arch(cx, 0.03, 0.05, 0.11, 'cusp'), 0.35 + s.r() * 0.5, tone - 0.36);
        }
      } else for (let i = 0; i < n; i++) bay(-fw / 2 + (fw * (i + 0.5)) / n, yy, (fw / n) * 0.95, th);
    }
    box(s, 0, 0.9, 0.1, 0.012, tone + 0.4);
    s.fill(arch(0, 0.9, 0.16, 0.08, 'round'), tone + 0.2);
    for (const k of [-0.06, 0, 0.06]) finial(s, k, 0.97 - Math.abs(k) * 0.4, 0.05, 1);
  }, w * 0.86);
}

// ---------- Pune ----------
/** A fort gate between two round bastions. w wide. */
export function fortGate(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    const crown = (a: number, b: number, yy: number, k: number) => {
      const n = Math.round((b - a) / k);
      for (let i = 0; i < n; i++) s.fill(arch(a + ((b - a) * (i + 0.5)) / n, yy, ((b - a) / n) * 0.76, k * 0.95, 'round'), tone + 0.1);
    };
    box(s, 0, -0.05, 1.7, 0.33, tone - 0.1);
    crown(-0.85, 0.85, 0.28, 0.05);
    box(s, 0, 0, 0.5, 0.42, tone + 0.06);
    // Balcony above the gate.
    box(s, 0, 0.42, 0.56, 0.018, tone + 0.38);
    for (let i = 0; i < 7; i++) {
      s.fill(rect(-0.25 + i * 0.0833 - 0.008, 0.438, 0.016, 0.1), tone + 0.2);
      if (i < 6) s.glow(arch(-0.208 + i * 0.0833, 0.438, 0.062, 0.092, 'cusp'), 0.5 + s.r() * 0.45, tone - 0.36);
    }
    box(s, 0, 0.53, 0.54, 0.016, tone + 0.38);
    s.fill(poly([[-0.29, 0.546], [0.29, 0.546], [0.24, 0.6], [-0.24, 0.6]]), tone - 0.24);
    s.glow(arch(0, 0, 0.28, 0.36, 'point'), 0.9, tone - 0.36);
    const door = arch(0, 0, 0.22, 0.31, 'point');
    s.fill(door, 0.08);
    s.inside(door, () => {
      for (let r = 0; r < 6; r++) for (let i = 0; i < 6; i++) s.fill(circle(-0.09 + i * 0.036, 0.03 + r * 0.045, 0.0066), tone + 0.3);
      s.fill(rect(-0.003, 0, 0.006, 0.4), tone);
    });
    for (const sd of [-1, 1]) {
      const cx = sd * 0.37;
      const b = path((p) => {
        p.moveTo(cx - 0.17, -0.05);
        p.quadraticCurveTo(cx - 0.135, 0.2, cx - 0.14, 0.46);
        p.lineTo(cx + 0.14, 0.46);
        p.quadraticCurveTo(cx + 0.135, 0.2, cx + 0.17, -0.05);
        p.closePath();
      });
      s.fill(b, tone + 0.12);
      s.inside(b, () => {
        s.fill(rect(cx + 0.05, -0.1, 0.2, 0.6), tone - 0.12);
        for (let r = 0; r < 9; r++) for (let i = 0; i < 6; i++) if (s.r() > 0.4) s.fill(rect(cx - 0.16 + (i + (r % 2) * 0.5) * 0.056, 0.0 + r * 0.047, 0.03, 0.007), tone - 0.12);
      });
      box(s, cx, 0.45, 0.31, 0.016, tone + 0.38);
      crown(cx - 0.15, cx + 0.15, 0.466, 0.05);
      for (const k of [-0.07, 0, 0.07]) s.fill(arch(cx + k, 0.32, 0.02, 0.06, 'round'), 0.05);
    }
    s.fill(rect(-0.004, 0.6, 0.008, 0.3), 0.3);
    s.fill(path((p) => {
      p.moveTo(0, 0.9);
      p.quadraticCurveTo(0.12, 0.92, 0.23, 0.84);
      p.lineTo(0.13, 0.81);
      p.lineTo(0.22, 0.74);
      p.quadraticCurveTo(0.1, 0.77, 0, 0.74);
      p.closePath();
    }), 1);
  });
}
