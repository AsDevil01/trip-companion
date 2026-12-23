// More of India: palaces, forts, ghats, hill towns, monasteries, and the animals and huts around them.
import { finial } from './built';
import { cupola } from './india';
import { tube } from './land';
import { arch, blob, circle, curve, dome, leaf, mix, oval, path, poly, type Pt, rect, type Sheet } from './sheet';

const box = (s: Sheet, x: number, y: number, w: number, h: number, tone: number) => s.fill(rect(x - w / 2, y, w, h), tone);
const lamp = (s: Sheet, x: number, y: number, r: number, order = 0.9) => s.glow(circle(x, y, r), order, 0.9);

// ---------- Mysuru ----------
/** The palace that is outlined in bulbs after dark. w wide. */
export function lightPalace(s: Sheet, x: number, y: number, w: number, tone = 0.55) {
  s.at(x, y, w, () => {
    const bulbs = (x0: number, x1: number, yy: number, n: number) => {
      for (let i = 0; i <= n; i++) lamp(s, mix(x0, x1, i / n), yy, 0.0036, 0.35 + s.r() * 0.6);
    };
    box(s, 0, 0, 1.04, 0.02, tone + 0.25);
    box(s, 0, 0.02, 0.96, 0.2, tone);
    for (let i = 0; i < 17; i++) {
      const cx = -0.44 + i * 0.055;
      s.glow(arch(cx, 0.024, 0.038, 0.076, 'cusp'), 0.35 + s.r() * 0.6, tone - 0.4);
      s.glow(arch(cx, 0.124, 0.032, 0.062, 'round'), 0.35 + s.r() * 0.6, tone - 0.4);
    }
    box(s, 0, 0.106, 0.98, 0.01, tone + 0.36);
    box(s, 0, 0.21, 0.99, 0.014, tone + 0.4);
    bulbs(-0.49, 0.49, 0.111, 60);
    bulbs(-0.49, 0.49, 0.219, 60);
    // Wings and corner towers.
    for (const cx of [-0.47, -0.27, 0.27, 0.47]) {
      const big = Math.abs(cx) > 0.4;
      const tw = big ? 0.085 : 0.07;
      box(s, cx, 0.02, tw, 0.31, tone + 0.12);
      for (const yy of [0.04, 0.13, 0.24]) s.glow(arch(cx, yy, tw * 0.42, 0.06, 'round'), 0.6 + s.r() * 0.3, tone - 0.38);
      box(s, cx, 0.325, tw * 1.25, 0.011, tone + 0.4);
      s.fill(dome(cx, 0.336, tw * 1.05, tw * 1.05, 0.14), tone - 0.24);
      finial(s, cx, 0.336 + tw * 1.0, 0.05, 1);
      bulbs(cx - tw * 0.62, cx + tw * 0.62, 0.334, 6);
      for (let k = 0; k <= 6; k++) {
        const a = (Math.PI * k) / 6;
        lamp(s, cx + Math.cos(a) * tw * 0.5, 0.34 + Math.sin(a) * tw * 0.66, 0.003, 0.5 + s.r() * 0.45);
      }
    }
    box(s, 0, 0.02, 0.36, 0.27, tone + 0.1);
    for (let i = 0; i < 7; i++) s.glow(arch(-0.144 + i * 0.048, 0.024, 0.036, 0.12, 'cusp'), 0.5 + s.r() * 0.45, tone - 0.4);
    for (let i = 0; i < 9; i++) s.glow(arch(-0.144 + i * 0.036, 0.178, 0.022, 0.066, 'round'), 0.4 + s.r() * 0.5, tone - 0.4);
    box(s, 0, 0.158, 0.38, 0.011, tone + 0.4);
    box(s, 0, 0.284, 0.39, 0.013, tone + 0.42);
    bulbs(-0.19, 0.19, 0.164, 24);
    bulbs(-0.19, 0.19, 0.292, 24);
    for (const cx of [-0.15, 0.15]) cupola(s, cx, 0.297, 0.056, tone);
    // The five storeys under the gilded dome.
    let yy = 0.297;
    for (const [bw, bh] of [[0.2, 0.052], [0.16, 0.05], [0.122, 0.046]]) {
      box(s, 0, yy, bw, bh, tone + 0.06);
      const n = Math.round(bw / 0.024);
      for (let i = 0; i < n; i++) s.glow(arch(-bw / 2 + (bw * (i + 0.5)) / n, yy + 0.008, 0.013, bh * 0.66, 'round'), 0.6 + s.r() * 0.35, tone - 0.36);
      box(s, 0, yy + bh - 0.004, bw + 0.026, 0.01, tone + 0.42);
      bulbs(-bw / 2 - 0.01, bw / 2 + 0.01, yy + bh, Math.round(bw / 0.016));
      yy += bh + 0.006;
    }
    const d = dome(0, yy, 0.12, 0.12, 0.12);
    s.fill(d, tone + 0.34);
    s.inside(d, () => s.fill(rect(0.018, yy, 0.1, 0.2), tone + 0.06));
    for (let k = 0; k <= 10; k++) {
      const a = (Math.PI * k) / 10;
      lamp(s, Math.cos(a) * 0.058, yy + 0.012 + Math.sin(a) * 0.086, 0.0036, 0.6 + s.r() * 0.35);
    }
    finial(s, 0, yy + 0.112, 0.07, 1);
  });
}

// ---------- Mahabalipuram and Hampi ----------
/** A granite temple by the sea: two stepped pyramids. h tall. */
export function shoreTemple(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    const spire = (cx: number, k: number, t: number) => {
      let yy = 0.05;
      let w = 0.52 * k;
      box(s, cx, yy, w, 0.17 * k, t);
      s.glow(arch(cx, yy, w * 0.22, 0.13 * k, 'flat'), 0.95, t - 0.42);
      for (const p of [-0.38, -0.24, 0.24, 0.38]) box(s, cx + p * w, yy, w * 0.045, 0.16 * k, t + 0.26);
      yy += 0.17 * k;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const th = 0.1 * k * (1 - i * 0.05);
        box(s, cx, yy, w * 1.06, th * 0.24, t + 0.36);
        box(s, cx, yy + th * 0.24, w * 0.9, th * 0.76, t - 0.06);
        const m = Math.max(2, 6 - i);
        for (let j = 0; j < m; j++) s.fill(arch(cx - w * 0.4 + (w * 0.8 * (j + 0.5)) / m, yy + th * 0.22, (w / m) * 0.62, th * 0.72, 'round'), t + 0.18);
        s.fill(rect(cx + w * 0.16, yy, w * 0.37, th), t - 0.16);
        yy += th;
        w *= 0.8;
      }
      s.fill(dome(cx, yy, w * 1.25, 0.075 * k, 0.1), t + 0.12);
      finial(s, cx, yy + 0.066 * k, 0.09 * k, 0.85);
    };
    box(s, 0.02, 0, 1.24, 0.05, tone + 0.2);
    spire(-0.27, 0.66, tone - 0.1);
    spire(0.14, 1.06, tone);
    // The wall with its row of sitting bulls.
    box(s, 0.02, 0.05, 1.18, 0.05, tone + 0.06);
    for (let i = 0; i < 12; i++) {
      const cx = -0.53 + i * 0.1;
      s.fill(blob([[cx - 0.036, 0.1], [cx - 0.034, 0.13], [cx, 0.138], [cx + 0.018, 0.152], [cx + 0.036, 0.142], [cx + 0.03, 0.118], [cx + 0.034, 0.1]]), tone + 0.22);
    }
  });
}
/** The stone chariot. w wide. */
export function chariot(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    box(s, 0, 0, 1.1, 0.07, tone + 0.2);
    box(s, 0, 0.12, 0.8, 0.1, tone);
    box(s, 0, 0.21, 0.86, 0.03, tone + 0.36);
    for (const k of [-0.27, 0.27]) {
      s.fill(circle(k, 0.2, 0.15), tone - 0.24);
      s.line(circle(k, 0.2, 0.135), 0.034, tone + 0.2);
      for (let i = 0; i < 8; i++) s.line(poly([[k, 0.2], [k + Math.cos((i * Math.PI) / 4) * 0.12, 0.2 + Math.sin((i * Math.PI) / 4) * 0.12]], false), 0.018, tone + 0.2);
      s.fill(circle(k, 0.2, 0.034), tone + 0.36);
    }
    box(s, 0, 0.24, 0.5, 0.26, tone + 0.06);
    for (const k of [-0.32, -0.2, 0.2, 0.32]) box(s, k, 0.24, 0.05, 0.26, tone + 0.26);
    s.glow(arch(0, 0.24, 0.16, 0.22, 'flat'), 0.95, tone - 0.42);
    s.fill(poly([[-0.47, 0.5], [0.47, 0.5], [0.4, 0.57], [-0.4, 0.57]]), tone + 0.4);
    box(s, 0, 0.57, 0.6, 0.06, tone);
    box(s, 0, 0.63, 0.44, 0.05, tone + 0.2);
    s.fill(dome(0, 0.68, 0.3, 0.13, 0.08), tone + 0.05);
    finial(s, 0, 0.8, 0.09, 0.95);
  });
}

// ---------- Udaipur ----------
/** A white palace that stands in the water. w wide. */
export function lakePalace(s: Sheet, x: number, y: number, w: number, tone = 0.62) {
  s.at(x, y, w, () => {
    box(s, 0, -0.05, 1.04, 0.07, tone + 0.2);
    box(s, 0, 0.02, 0.98, 0.115, tone);
    for (let i = 0; i < 21; i++) s.glow(arch(-0.465 + i * 0.0465, 0.03, 0.027, 0.066, 'cusp'), 0.3 + s.r() * 0.65, tone - 0.4);
    box(s, 0, 0.128, 1.0, 0.012, tone + 0.36);
    box(s, -0.1, 0.14, 0.62, 0.1, tone + 0.06);
    for (let i = 0; i < 13; i++) s.glow(arch(-0.38 + i * 0.0467, 0.152, 0.026, 0.056, 'cusp'), 0.3 + s.r() * 0.65, tone - 0.4);
    box(s, -0.1, 0.232, 0.65, 0.012, tone + 0.38);
    box(s, 0.02, 0.244, 0.26, 0.07, tone);
    for (let i = 0; i < 5; i++) s.glow(arch(-0.07 + i * 0.045, 0.252, 0.026, 0.046, 'cusp'), 0.5 + s.r() * 0.45, tone - 0.38);
    box(s, 0.02, 0.31, 0.29, 0.012, tone + 0.38);
    for (const [cx, cy, k] of [[-0.46, 0.14, 0.06], [0.46, 0.14, 0.06], [-0.39, 0.244, 0.054], [0.2, 0.244, 0.05], [-0.09, 0.322, 0.05], [0.13, 0.322, 0.05], [0.32, 0.14, 0.05]] as const) cupola(s, cx, cy, k, tone);
    cupola(s, 0.02, 0.322, 0.082, tone + 0.06);
  });
}

// ---------- Varanasi ----------
/** Stone steps going down into the river, with platforms and parasols. */
export function ghats(s: Sheet, x0: number, x1: number, y0: number, y1: number, tone = 0.5) {
  const n = 11;
  const L = x1 - x0;
  s.fill(rect(x0, y0 - 0.2, L, y1 - y0 + 0.2), tone);
  for (let i = 0; i < n; i++) {
    const yy = mix(y0, y1, i / n);
    const st = (y1 - y0) / n;
    s.fill(rect(x0, yy + st * 0.62, L, st * 0.38), tone + 0.34);
    s.fill(rect(x0, yy, L, st * 0.18), tone - 0.24);
  }
  for (let i = 0; i < Math.round(L * 7); i++) {
    const cx = x0 + ((i + 0.5) / Math.round(L * 7)) * L + s.rnd(-0.02, 0.02);
    const w = s.rnd(0.03, 0.055);
    const top = mix(y0, y1, s.rnd(0.35, 0.85));
    s.fill(rect(cx - w / 2, y0 - 0.02, w, top - y0 + 0.02), tone + 0.12);
    s.fill(rect(cx + w * 0.16, y0 - 0.02, w * 0.34, top - y0 + 0.02), tone - 0.1);
    s.fill(rect(cx - w * 0.6, top - 0.004, w * 1.2, 0.009), tone + 0.42);
  }
}
/** A flat bamboo parasol. */
export function parasol(s: Sheet, x: number, y: number, h: number, tone = 0.85, tilt = 0.2) {
  s.at(x, y, h, () => {
    s.fill(rect(-0.014, 0, 0.028, 0.9), tone - 0.45);
    s.at(0, 0.88, 1, () => {
      const p = path((q) => {
        q.moveTo(-0.6, -0.1);
        q.quadraticCurveTo(-0.2, 0.12, 0, 0.14);
        q.quadraticCurveTo(0.2, 0.12, 0.6, -0.1);
        q.quadraticCurveTo(0, -0.19, -0.6, -0.1);
        q.closePath();
      });
      s.fill(p, tone);
      s.inside(p, () => {
        for (let i = -4; i <= 4; i++) s.line(poly([[0, 0.14], [i * 0.15, -0.2]], false), 0.012, tone - 0.3);
        s.fill(poly([[0, 0.14], [0.24, -0.2], [0.7, -0.2], [0.7, 0.1]]), tone - 0.2);
      });
    }, 1, tilt);
  });
}
/** A mandir block for the riverfront: tall wall, little windows and a spire. w wide. */
export function riverHouse(s: Sheet, x: number, y: number, w: number, h: number, tone = 0.5, spire = 0) {
  s.fill(rect(x - w / 2, y - 0.03, w, h + 0.03), tone);
  s.fill(rect(x + w * 0.2, y - 0.03, w * 0.3, h + 0.03), tone - 0.14);
  const rows = Math.max(1, Math.round(h / 0.045));
  const cols = Math.max(2, Math.round(w / 0.034));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (s.r() > 0.16) s.glow(arch(x - w / 2 + (w * (c + 0.5)) / cols, y + (h * (r + 0.22)) / rows, (w / cols) * 0.42, (h / rows) * 0.5, 'cusp'), 0.2 + s.r() * 0.75, tone - 0.36);
  s.fill(rect(x - w * 0.54, y + h - 0.004, w * 1.08, 0.01), tone + 0.36);
  if (!spire) for (let i = 0; i < 6; i++) s.fill(arch(x - w * 0.45 + (w * 0.9 * (i + 0.5)) / 6, y + h + 0.005, (w / 6) * 0.6, 0.012, 'round'), tone + 0.1);
}

// ---------- desert ----------
/** A camel walking, with someone on its back if you like. h tall at the hump. */
export function camel(s: Sheet, x: number, y: number, h: number, flip = 1, rider = true, tone = 0.5) {
  s.at(x, y, h * flip, () => {
    const leg = (pts: Pt[], t: number) => s.fill(tube(pts, [0.055, 0.03, 0.022, 0.028]), t);
    leg([[-0.27, 0.55], [-0.33, 0.33], [-0.27, 0.17], [-0.3, 0.01]], tone - 0.2);
    leg([[0.2, 0.52], [0.27, 0.3], [0.31, 0.16], [0.3, 0.01]], tone - 0.2);
    leg([[-0.22, 0.55], [-0.22, 0.32], [-0.17, 0.17], [-0.17, 0.01]], tone);
    leg([[0.16, 0.52], [0.14, 0.3], [0.1, 0.16], [0.06, 0.01]], tone);
    s.fill(blob([[-0.34, 0.56], [-0.3, 0.72], [-0.13, 0.86], [-0.03, 0.96], [0.07, 0.84], [0.2, 0.72], [0.28, 0.62], [0.24, 0.5], [0.0, 0.43], [-0.22, 0.45]]), tone);
    s.fill(tube([[0.2, 0.62], [0.36, 0.56], [0.44, 0.74], [0.45, 0.94]], [0.1, 0.07, 0.042, 0.036]), tone);
    s.fill(blob([[0.4, 0.94], [0.43, 1.0], [0.5, 1.0], [0.6, 0.94], [0.605, 0.905], [0.5, 0.9], [0.43, 0.89]]), tone);
    s.fill(leaf(0.44, 0.98, 0.41, 1.05, 0.014), tone);
    s.fill(tube([[-0.33, 0.62], [-0.4, 0.52], [-0.39, 0.4]], [0.016, 0.01, 0.018]), tone - 0.1);
    // Saddle cloth with a cut border.
    s.fill(path((p) => {
      p.moveTo(-0.17, 0.83);
      p.quadraticCurveTo(-0.03, 1.02, 0.12, 0.8);
      p.lineTo(0.14, 0.55);
      p.lineTo(-0.18, 0.55);
      p.closePath();
    }), 0.96);
    for (let i = 0; i < 6; i++) {
      s.fill(poly([[-0.165 + i * 0.05, 0.57], [-0.115 + i * 0.05, 0.57], [-0.14 + i * 0.05, 0.63]]), 0.35);
      s.fill(circle(-0.14 + i * 0.052, 0.53, 0.012), 0.96);
    }
    s.fill(rect(-0.17, 0.66, 0.31, 0.018), 0.35);
    if (rider) {
      s.fill(path((p) => {
        p.moveTo(-0.1, 0.92);
        p.quadraticCurveTo(-0.11, 1.12, -0.05, 1.2);
        p.lineTo(0.03, 1.2);
        p.quadraticCurveTo(0.08, 1.1, 0.06, 0.92);
        p.closePath();
      }), tone - 0.1);
      s.fill(tube([[0.03, 1.16], [0.12, 1.06], [0.24, 1.02]], [0.026, 0.022, 0.016]), tone - 0.1);
      s.fill(circle(-0.01, 1.255, 0.045), 0.75);
      s.fill(oval(-0.012, 1.285, 0.062, 0.042, 0.12), 0.96);
      s.fill(oval(-0.012, 1.276, 0.062, 0.01, 0.12), 0.5);
    }
  }, h);
}
/** A swagged desert tent. w wide. */
export function campTent(s: Sheet, x: number, y: number, w: number, tone = 0.7) {
  s.at(x, y, w, () => {
    s.fill(poly([[-0.42, 0], [0.42, 0], [0.38, 0.34], [-0.38, 0.34]]), tone);
    for (let i = 0; i < 7; i++) s.fill(rect(-0.4 + i * 0.12, 0, 0.05, 0.36), tone - 0.24);
    const p = path((q) => {
      q.moveTo(-0.52, 0.3);
      q.quadraticCurveTo(-0.18, 0.42, 0, 0.72);
      q.quadraticCurveTo(0.18, 0.42, 0.52, 0.3);
      for (let i = 0; i < 8; i++) q.quadraticCurveTo(0.52 - (1.04 * (i + 0.5)) / 8, 0.235, 0.52 - (1.04 * (i + 1)) / 8, 0.3);
      q.closePath();
    });
    s.fill(p, tone + 0.25);
    s.inside(p, () => {
      for (const k of [-0.33, 0.12]) s.fill(poly([[0, 0.74], [k, 0.2], [k + 0.2, 0.2]]), tone - 0.1);
    });
    s.glow(path((q) => {
      q.moveTo(-0.13, 0);
      q.quadraticCurveTo(-0.07, 0.2, 0, 0.29);
      q.quadraticCurveTo(0.07, 0.2, 0.13, 0);
      q.closePath();
    }), 0.96, 0.1);
    s.fill(rect(-0.005, 0.7, 0.01, 0.12), 0.3);
    s.fill(poly([[0, 0.82], [0.13, 0.785], [0, 0.75]]), 1);
  });
}

// ---------- mountains ----------
/** White monastery blocks climbing a rock, red at the top. w wide. */
export function gompa(s: Sheet, x: number, y: number, w: number, tone = 0.7) {
  s.at(x, y, w, () => {
    const block = (cx: number, yy: number, bw: number, bh: number, o: { red?: boolean; n?: number } = {}) => {
      const p = poly([[cx - bw / 2, yy], [cx + bw / 2, yy], [cx + bw * 0.45, yy + bh], [cx - bw * 0.45, yy + bh]]);
      s.fill(p, o.red ? 0.14 : tone);
      s.inside(p, () => s.fill(rect(cx + bw * 0.2, yy, bw, bh), o.red ? 0.04 : tone - 0.16));
      s.fill(poly([[cx - bw * 0.47, yy + bh * 0.86], [cx + bw * 0.47, yy + bh * 0.86], [cx + bw * 0.465, yy + bh], [cx - bw * 0.465, yy + bh]]), 0.1);
      s.fill(rect(cx - bw * 0.49, yy + bh - 0.004, bw * 0.98, 0.012), tone + 0.3);
      const rows = Math.max(1, Math.round(bh / 0.095));
      const n = o.n ?? Math.max(2, Math.round(bw / 0.065));
      for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
        const wx = cx - bw * 0.4 + (bw * 0.8 * (i + 0.5)) / n;
        const wy = yy + bh * 0.1 + (r * bh * 0.76) / rows;
        s.fill(poly([[wx - 0.017, wy - 0.006], [wx + 0.017, wy - 0.006], [wx + 0.012, wy + 0.052], [wx - 0.012, wy + 0.052]]), 0.06);
        s.glow(rect(wx - 0.0075, wy, 0.015, 0.038), 0.25 + s.r() * 0.7, 0.2);
      }
    };
    const roof = (cx: number, yy: number, bw: number) => {
      s.fill(path((p) => {
        p.moveTo(cx - bw * 0.62, yy);
        p.quadraticCurveTo(cx - bw * 0.36, yy + 0.02, cx - bw * 0.3, yy + 0.06);
        p.lineTo(cx + bw * 0.3, yy + 0.06);
        p.quadraticCurveTo(cx + bw * 0.36, yy + 0.02, cx + bw * 0.62, yy);
        p.closePath();
      }), 0.42);
      finial(s, cx, yy + 0.056, 0.06, 0.5);
    };
    block(-0.36, 0.02, 0.24, 0.16);
    block(0.4, 0.0, 0.2, 0.14);
    block(0.24, 0.06, 0.28, 0.2);
    block(-0.18, 0.08, 0.3, 0.24);
    block(0.06, 0.16, 0.3, 0.26);
    block(-0.1, 0.3, 0.22, 0.2, { red: true });
    block(0.1, 0.38, 0.2, 0.18, { red: true });
    roof(-0.1, 0.505, 0.22);
    roof(0.1, 0.565, 0.2);
  });
}
/** A small whitewashed stupa. */
export function chorten(s: Sheet, x: number, y: number, h: number, tone = 0.72) {
  s.at(x, y, h, () => {
    box(s, 0, 0, 0.62, 0.08, tone - 0.1);
    box(s, 0, 0.08, 0.5, 0.17, tone);
    s.fill(rect(0.08, 0.08, 0.17, 0.17), tone - 0.18);
    box(s, 0, 0.24, 0.58, 0.035, tone + 0.2);
    for (let i = 0; i < 3; i++) box(s, 0, 0.275 + i * 0.03, 0.46 - i * 0.05, 0.032, tone - (i % 2) * 0.12);
    s.fill(path((p) => {
      p.moveTo(-0.15, 0.36);
      p.bezierCurveTo(-0.23, 0.5, -0.17, 0.6, 0, 0.6);
      p.bezierCurveTo(0.17, 0.6, 0.23, 0.5, 0.15, 0.36);
      p.closePath();
    }), tone + 0.12);
    s.fill(arch(0, 0.4, 0.09, 0.12, 'round'), 0.15);
    box(s, 0, 0.6, 0.11, 0.045, tone);
    s.fill(poly([[-0.05, 0.645], [0.05, 0.645], [0.018, 0.86], [-0.018, 0.86]]), 0.3);
    for (let i = 0; i < 6; i++) box(s, 0, 0.66 + i * 0.034, 0.1 - i * 0.011, 0.012, 0.5);
    box(s, 0, 0.855, 0.12, 0.02, 0.4);
    s.fill(circle(0, 0.92, 0.036), 0.5);
  });
}
/** A wooden temple with stacked, sloping roofs. h tall. */
export function tierTemple(s: Sheet, x: number, y: number, h: number, tiers = 3, tone = 0.45, o: { flare?: number; steps?: number } = {}) {
  s.at(x, y, h, () => {
    const st = o.steps ?? 1;
    for (let i = 0; i < st; i++) box(s, 0, i * 0.04, 0.96 - i * 0.1, 0.042, tone + (i % 2 ? 0.1 : 0.26));
    let yy = st * 0.04;
    let w = 0.42;
    let rw = 0.88;
    const fl = o.flare ?? 0.05;
    for (let i = 0; i < tiers; i++) {
      const bh = (i ? 0.075 : 0.2) * (3.4 / (tiers + 0.4));
      const rh = 0.16 * (3.2 / (tiers + 0.2));
      box(s, 0, yy, w, bh + 0.02, tone + 0.12);
      if (i === 0) {
        s.glow(arch(0, yy, w * 0.24, bh * 0.72, 'flat'), 0.95, tone - 0.3);
        for (const k of [-0.33, 0.33]) s.glow(rect(k * w - 0.028, yy + bh * 0.28, 0.056, bh * 0.36), 0.7, tone - 0.3);
      } else for (let k = 0; k < 5; k++) s.glow(rect(-w * 0.4 + k * w * 0.18, yy + bh * 0.24, w * 0.09, bh * 0.52), 0.6 + s.r() * 0.3, tone - 0.3);
      // struts
      for (const sd of [-1, 1]) s.line(poly([[(sd * w) / 2, yy + bh * 0.4], [sd * rw * 0.42, yy + bh + 0.006]], false), 0.012, tone - 0.1);
      const p = path((q) => {
        q.moveTo(-rw / 2, yy + bh + fl);
        q.quadraticCurveTo(-rw * 0.42, yy + bh, -rw * 0.36, yy + bh + 0.004);
        q.lineTo(rw * 0.36, yy + bh + 0.004);
        q.quadraticCurveTo(rw * 0.42, yy + bh, rw / 2, yy + bh + fl);
        q.quadraticCurveTo(rw * 0.3, yy + bh + rh * 0.42, w * 0.36, yy + bh + rh);
        q.lineTo(-w * 0.36, yy + bh + rh);
        q.quadraticCurveTo(-rw * 0.3, yy + bh + rh * 0.42, -rw / 2, yy + bh + fl);
        q.closePath();
      });
      s.fill(p, tone - 0.24);
      s.inside(p, () => {
        for (let k = -9; k <= 9; k++) s.line(poly([[k * rw * 0.058, yy + bh], [k * w * 0.042, yy + bh + rh]], false), 0.006, tone - 0.05);
        s.fill(rect(-rw, yy + bh, rw * 2, 0.014), tone + 0.3);
      });
      yy += bh + rh * 0.96;
      w *= 0.7;
      rw *= 0.7;
    }
    finial(s, 0, yy, 0.12, 1);
  });
}
/** A rope of steel across a river gorge. Deck at y, towers h tall. */
export function ropeBridge(s: Sheet, x0: number, x1: number, y: number, h: number, tone = 0.5) {
  const sag = (u: number) => y + h * (0.16 + 0.8 * (2 * u - 1) ** 2);
  const X = (u: number) => mix(x0, x1, u);
  const main = path((p) => {
    for (let i = 0; i <= 40; i++) (i ? p.lineTo(X(i / 40), sag(i / 40)) : p.moveTo(X(0), sag(0)));
  });
  s.line(main, h * 0.03, tone + 0.1);
  s.line(poly([[x0, y + h * 0.96], [x0 - h * 1.1, y]], false), h * 0.03, tone + 0.1);
  s.line(poly([[x1, y + h * 0.96], [x1 + h * 1.1, y]], false), h * 0.03, tone + 0.1);
  const n = Math.round((x1 - x0) / (h * 0.11));
  for (let i = 1; i < n; i++) s.line(poly([[X(i / n), y], [X(i / n), sag(i / n)]], false), h * 0.009, tone + 0.2);
  s.fill(rect(x0 - 0.4, y - h * 0.05, x1 - x0 + 0.8, h * 0.05), tone + 0.3);
  s.fill(rect(x0 - 0.4, y - h * 0.085, x1 - x0 + 0.8, h * 0.035), tone - 0.24);
  for (const tx of [x0, x1]) {
    for (const d of [-0.07, 0.07]) s.fill(poly([[tx + h * (d - 0.032), y - h * 0.6], [tx + h * (d - 0.02), y + h], [tx + h * (d + 0.02), y + h], [tx + h * (d + 0.032), y - h * 0.6]]), tone);
    for (const k of [0.3, 0.62, 0.95]) s.fill(rect(tx - h * 0.1, y + h * k, h * 0.2, h * 0.045), tone + 0.22);
    s.glow(circle(tx, y + h * 1.04, h * 0.026), 1, 0.9);
  }
  for (let i = 1; i < n; i += 3) s.glow(circle(X(i / n), y + h * 0.06, h * 0.014), 0.3 + s.r() * 0.6, 0.8);
  // People crossing.
  for (const u of [0.24, 0.3, 0.62]) {
    s.fill(oval(X(u), y + h * 0.075, h * 0.02, h * 0.068), tone - 0.3);
    s.fill(circle(X(u), y + h * 0.165, h * 0.022), tone - 0.3);
  }
}
/** A mountain-railway bridge: tall arches you can see through. Its deck is at y + h. */
export function viaduct(s: Sheet, x0: number, x1: number, y: number, h: number, n: number, tone = 0.5) {
  const L = x1 - x0;
  const w = L / n;
  s.fill(rect(x0, y - 0.1, L, h + 0.1), tone);
  for (let r = 0; r < 12; r++) for (let i = 0; i < n * 5; i++) if (s.r() > 0.55) s.fill(rect(x0 + ((i + (r % 2) * 0.5) * w) / 5, y + (h * r) / 12, w * 0.12, h * 0.018), tone - 0.12);
  for (let i = 0; i < n; i++) {
    const a = arch(x0 + w * (i + 0.5), y - 0.12, w * 0.7, h * 0.84 + 0.12, 'round');
    s.line(a, w * 0.09, tone + 0.24);
    s.cut(a);
  }
  s.fill(rect(x0, y + h - h * 0.05, L, h * 0.05), tone + 0.36);
  s.fill(rect(x0, y + h - h * 0.075, L, h * 0.025), tone - 0.24);
}
/** The little blue hill train, engine at the right. Its wheels are on y; each car is h tall. */
export function toyTrain(s: Sheet, x: number, y: number, h: number, cars = 3, tone = 0.5) {
  s.at(x, y, h, () => {
    const wheel = (cx: number, r: number) => {
      s.fill(circle(cx, r, r), 0.1);
      s.fill(circle(cx, r, r * 0.45), 0.9);
    };
    for (let c = 0; c < cars; c++) {
      const x1 = -0.75 - c * 1.62;
      s.fill(rect(x1 - 1.5, 0.16, 1.5, 0.62), tone);
      s.fill(rect(x1 - 1.5, 0.3, 1.5, 0.06), 0.95);
      s.fill(path((p) => {
        p.moveTo(x1 - 1.58, 0.78);
        p.quadraticCurveTo(x1 - 1.4, 0.95, x1 - 0.75, 0.95);
        p.quadraticCurveTo(x1 - 0.1, 0.95, x1 + 0.08, 0.78);
        p.closePath();
      }), 0.95);
      for (let i = 0; i < 5; i++) s.glow(rect(x1 - 1.4 + i * 0.275, 0.44, 0.19, 0.26), 0.4 + s.r() * 0.55, 0.16);
      s.fill(rect(x1 - 0.02, 0.22, 0.16, 0.06), 0.1);
      wheel(x1 - 1.2, 0.12);
      wheel(x1 - 0.32, 0.12);
    }
    // Engine.
    s.fill(rect(-0.62, 0.2, 0.52, 0.72), tone);
    s.glow(rect(-0.5, 0.52, 0.28, 0.26), 0.9, 0.16);
    s.fill(rect(-0.7, 0.9, 0.68, 0.07), 0.95);
    s.fill(path((p) => {
      p.moveTo(-0.12, 0.24);
      p.lineTo(0.66, 0.24);
      p.quadraticCurveTo(0.78, 0.44, 0.66, 0.66);
      p.lineTo(-0.12, 0.66);
      p.closePath();
    }), tone - 0.2);
    for (const k of [0.1, 0.34, 0.56]) s.fill(rect(k, 0.24, 0.035, 0.42), 0.95);
    s.fill(poly([[0.44, 0.64], [0.6, 0.64], [0.64, 0.98], [0.4, 0.98]]), 0.1);
    s.fill(dome(0.2, 0.64, 0.2, 0.14), 0.95);
    s.glow(circle(0.74, 0.58, 0.07), 1, 0.95);
    s.fill(poly([[0.62, 0.08], [0.98, 0.08], [0.74, 0.28], [0.62, 0.28]]), 0.95);
    s.fill(rect(-0.66, 0.16, 1.36, 0.07), 0.1);
    wheel(-0.36, 0.17);
    wheel(0.08, 0.17);
    wheel(0.46, 0.13);
  });
}
/** Steam that trails back from the engine. */
export function steam(s: Sheet, x: number, y: number, size: number, tone = 0.8) {
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    s.fill(oval(x - size * (u * 3.6 + 0.1), y + size * (0.35 + u * 0.95 + Math.sin(i * 2.1) * 0.12), size * (0.22 + u * 0.42), size * (0.18 + u * 0.27)), tone);
  }
}

// ---------- hill towns ----------
/** A hillside of houses, stacked as the slope climbs. */
export function hillTown(s: Sheet, at: (x: number) => number, x0: number, x1: number, o: { rows?: number; size?: number; tone?: number; roof?: number; snow?: boolean } = {}) {
  const rows = o.rows ?? 4;
  const size = o.size ?? 0.05;
  for (let r = rows - 1; r >= 0; r--) {
    const n = Math.round((x1 - x0) / (size * 1.15));
    for (let i = 0; i < n; i++) {
      if (s.r() < 0.14) continue;
      const cx = x0 + ((i + 0.5 + (r % 2) * 0.4) / n) * (x1 - x0) + s.rnd(-0.008, 0.008);
      const y = at(cx) - (rows - r) * size * 0.72;
      const w = size * s.rnd(0.72, 1.15);
      const h = size * s.rnd(0.55, 1.05);
      const t = (o.tone ?? 0.6) + s.rnd(-0.1, 0.22);
      s.fill(rect(cx - w / 2, y - size * 0.6, w, h + size * 0.6), t);
      s.fill(rect(cx + w * 0.18, y - size * 0.6, w * 0.32, h + size * 0.6), t - 0.14);
      const k = Math.max(2, Math.round(w / 0.017));
      for (let j = 0; j < k; j++) s.glow(rect(cx - w * 0.42 + (w * 0.84 * (j + 0.22)) / k, y + h * 0.3, (w * 0.84 * 0.5) / k, h * 0.34), 0.2 + s.r() * 0.75, 0.12);
      s.fill(poly([[cx - w * 0.6, y + h], [cx - w * 0.22, y + h + size * 0.34], [cx + w * 0.3, y + h + size * 0.34], [cx + w * 0.6, y + h]]), (o.roof ?? 0.14) + (o.snow ? s.pick([0, 0.08, 0.22]) : 0));
      if (o.snow) s.fill(poly([[cx - w * 0.42, y + h + size * 0.16], [cx - w * 0.22, y + h + size * 0.38], [cx + w * 0.3, y + h + size * 0.38], [cx + w * 0.46, y + h + size * 0.18], [cx + w * 0.2, y + h + size * 0.24], [cx - w * 0.06, y + h + size * 0.17]]), 1);
    }
  }
}
/** A hill-station church with a square tower. h tall. */
export function hillChurch(s: Sheet, x: number, y: number, h: number, tone = 0.7) {
  s.at(x, y, h, () => {
    s.fill(rect(-0.08, 0, 0.6, 0.34), tone);
    s.fill(poly([[-0.12, 0.33], [0.56, 0.33], [0.48, 0.52], [-0.04, 0.52]]), 0.14);
    for (let i = 0; i < 4; i++) s.glow(arch(0.06 + i * 0.13, 0.08, 0.06, 0.2, 'point'), 0.5 + s.r() * 0.4, 0.14);
    s.fill(rect(-0.3, 0, 0.26, 0.66), tone + 0.1);
    s.fill(rect(-0.1, 0, 0.06, 0.66), tone - 0.12);
    for (const sd of [-0.3, -0.04]) s.fill(rect(sd - 0.022, 0, 0.044, 0.72), tone + 0.24);
    s.glow(arch(-0.17, 0, 0.11, 0.2, 'point'), 0.95, 0.12);
    s.glow(arch(-0.17, 0.42, 0.1, 0.17, 'point'), 0.8, 0.12);
    s.fill(circle(-0.17, 0.33, 0.045), tone + 0.3);
    s.fill(rect(-0.33, 0.65, 0.32, 0.026), tone + 0.3);
    for (const k of [-0.31, -0.215, -0.125, -0.03]) s.fill(poly([[k - 0.022, 0.676], [k + 0.022, 0.676], [k, 0.8]]), tone + 0.15);
    s.fill(poly([[-0.26, 0.676], [-0.08, 0.676], [-0.17, 0.95]]), 0.14);
    s.fill(rect(-0.176, 0.94, 0.012, 0.08), tone);
    s.fill(rect(-0.196, 0.974, 0.052, 0.012), tone);
  });
}
/** A tiled-roof plantation bungalow with a verandah. w wide. */
export function bungalow(s: Sheet, x: number, y: number, w: number, tone = 0.72) {
  s.at(x, y, w, () => {
    s.fill(rect(-0.44, -0.12, 0.88, 0.34), tone);
    s.fill(rect(-0.5, -0.12, 1, 0.14), tone - 0.3);
    s.fill(rect(-0.5, 0.0, 1, 0.022), tone + 0.2);
    for (const k of [-0.3, -0.12, 0.13, 0.31]) s.glow(rect(k - 0.045, 0.045, 0.09, 0.135), 0.45 + s.r() * 0.5, 0.14);
    s.glow(rect(-0.035, 0.022, 0.07, 0.17), 0.97, 0.1);
    // Verandah roof, then the main roof.
    const r1 = poly([[-0.56, 0.2], [0.56, 0.2], [0.44, 0.31], [-0.44, 0.31]]);
    const r2 = poly([[-0.42, 0.31], [0.42, 0.31], [0.24, 0.53], [-0.24, 0.53]]);
    for (const [p, t] of [[r2, 0.2], [r1, 0.28]] as const) {
      s.fill(p, t);
      s.inside(p, () => {
        for (let i = 0; i < 9; i++) s.line(poly([[-0.6, 0.2 + i * 0.038], [0.6, 0.2 + i * 0.038]], false), 0.009, t - 0.12);
      });
    }
    s.fill(poly([[-0.09, 0.4], [0.09, 0.4], [0, 0.52]]), tone);
    s.glow(circle(0, 0.44, 0.018), 0.6, 0.14);
    s.fill(rect(-0.25, 0.525, 0.5, 0.02), 0.36);
    for (const k of [-0.49, -0.27, -0.09, 0.09, 0.27, 0.49]) s.fill(rect(k - 0.009, 0.02, 0.018, 0.2), tone + 0.2);
    for (let i = 0; i < 26; i++) s.fill(rect(-0.49 + i * 0.0385, 0.022, 0.007, 0.055), tone + 0.2);
    s.fill(rect(-0.49, 0.074, 0.98, 0.01), tone + 0.2);
  });
}

// ---------- coast ----------
/** A beach shack: thatch, stilts, a string of lights. w wide. */
export function shack(s: Sheet, x: number, y: number, w: number, tone = 0.55) {
  s.at(x, y, w, () => {
    for (const k of [-0.42, -0.14, 0.14, 0.42]) s.fill(rect(k - 0.012, -0.1, 0.024, 0.5), tone - 0.3);
    s.fill(rect(-0.4, 0.06, 0.8, 0.12), tone - 0.12);
    for (let i = 0; i < 16; i++) s.fill(rect(-0.4 + i * 0.05, 0.06, 0.006, 0.12), tone - 0.3);
    s.fill(rect(-0.46, 0.17, 0.92, 0.024), tone + 0.3);
    s.glow(rect(-0.38, 0.195, 0.76, 0.15), 0.9, tone - 0.34);
    s.fill(path((p) => {
      p.moveTo(-0.56, 0.32);
      p.quadraticCurveTo(-0.3, 0.42, -0.2, 0.62);
      p.lineTo(0.2, 0.62);
      p.quadraticCurveTo(0.3, 0.42, 0.56, 0.32);
      for (let i = 0; i < 18; i++) {
        p.lineTo(0.56 - (1.12 * (i + 0.5)) / 18, 0.275 + (i % 2) * 0.02);
        p.lineTo(0.56 - (1.12 * (i + 1)) / 18, 0.32);
      }
      p.closePath();
    }), tone + 0.2);
    for (let i = 0; i < 12; i++) s.line(poly([[-0.17 + i * 0.031, 0.6], [-0.46 + i * 0.084, 0.34]], false), 0.007, tone - 0.05);
    s.fill(rect(-0.21, 0.605, 0.42, 0.026), tone - 0.2);
    for (let i = 0; i < 13; i++) {
      const u = i / 12;
      s.glow(circle(mix(-0.46, 0.46, u), 0.265 - 0.045 * Math.sin(Math.PI * ((u * 3) % 1)), 0.012), 0.6 + s.r() * 0.4, 0.95);
    }
  });
}
/** A row of French-quarter houses: tall shutters, arches, a balcony. */
export function frenchRow(s: Sheet, x0: number, x1: number, y: number, h: number, tone = 0.6) {
  const n = Math.max(2, Math.round((x1 - x0) / (h * 0.92)));
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (i + 0.5);
    const hh = h * [1, 0.82, 0.94, 0.86][i % 4];
    const t = tone + [0, 0.2, -0.1, 0.12][i % 4];
    s.fill(rect(cx - w / 2, y - 0.1, w, hh + 0.1), t);
    s.fill(rect(cx - w / 2, y, w, hh * 0.05), t - 0.24);
    for (let k = 0; k < 3; k++) {
      const wx = cx + (k - 1) * w * 0.29;
      const door = k === 1 && i % 2 === 0;
      s.fill(arch(wx, y + hh * (door ? 0.0 : 0.12), w * 0.19, hh * (door ? 0.4 : 0.28), 'round'), 0.97);
      s.glow(arch(wx, y + hh * (door ? 0.0 : 0.14), w * 0.13, hh * (door ? 0.36 : 0.23), 'round'), 0.4 + s.r() * 0.5, 0.14);
      s.fill(arch(wx, y + hh * 0.58, w * 0.19, hh * 0.27, 'round'), 0.97);
      s.glow(arch(wx, y + hh * 0.59, w * 0.12, hh * 0.23, 'round'), 0.3 + s.r() * 0.6, 0.14);
      for (const sd of [-1, 1]) s.fill(rect(wx + sd * w * 0.105 - w * 0.032, y + hh * 0.59, w * 0.05, hh * 0.19), 0.1);
    }
    s.fill(rect(cx - w * 0.5, y + hh * 0.49, w, hh * 0.026), 0.97);
    if (i % 2 === 0) {
      s.fill(rect(cx - w * 0.44, y + hh * 0.545, w * 0.88, hh * 0.022), 0.08);
      s.fill(rect(cx - w * 0.44, y + hh * 0.66, w * 0.88, hh * 0.014), 0.08);
      for (let j = 0; j < 14; j++) s.fill(rect(cx - w * 0.43 + (j * w * 0.86) / 13.4, y + hh * 0.55, w * 0.012, hh * 0.115), 0.08);
    }
    s.fill(rect(cx - w * 0.52, y + hh * 0.955, w * 1.04, hh * 0.045), 0.97);
    if (i % 4 === 0) s.fill(path((p) => {
      p.moveTo(cx - w * 0.2, y + hh);
      p.quadraticCurveTo(cx, y + hh * 1.2, cx + w * 0.2, y + hh);
      p.closePath();
    }), t);
    else for (let j = 0; j < 7; j++) s.fill(rect(cx - w * 0.46 + (j * w * 0.86) / 6, y + hh, w * 0.05, hh * 0.05), 0.97);
  }
}

// ---------- villages and the wild ----------
/** A mud hut with a thick thatch and painted walls. w wide. */
export function hut(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  s.at(x, y, w, () => {
    s.fill(rect(-0.4, -0.08, 0.8, 0.4), tone);
    s.fill(rect(-0.4, -0.08, 0.8, 0.13), tone - 0.26);
    s.glow(arch(0.02, -0.02, 0.15, 0.27, 'round'), 0.95, 0.08);
    s.glow(rect(-0.28, 0.12, 0.11, 0.09), 0.7, 0.1);
    for (const cx of [0.25, -0.1]) {
      for (let i = 0; i < 6; i++) s.fill(leaf(cx, 0.15, cx + Math.cos((i * Math.PI) / 3) * 0.045, 0.15 + Math.sin((i * Math.PI) / 3) * 0.045, 0.012), 0.98);
      s.fill(circle(cx, 0.15, 0.009), 0.98);
    }
    const p = path((q) => {
      q.moveTo(-0.56, 0.2);
      q.quadraticCurveTo(-0.44, 0.52, -0.16, 0.62);
      q.quadraticCurveTo(0, 0.65, 0.16, 0.62);
      q.quadraticCurveTo(0.44, 0.52, 0.56, 0.2);
      q.quadraticCurveTo(0.3, 0.29, 0, 0.29);
      q.quadraticCurveTo(-0.3, 0.29, -0.56, 0.2);
      q.closePath();
    });
    s.fill(p, tone + 0.22);
    s.inside(p, () => {
      for (let i = -11; i <= 11; i++) s.line(path((q) => {
        q.moveTo(i * 0.014, 0.65);
        q.quadraticCurveTo(i * 0.04, 0.45, i * 0.056, 0.18);
      }), 0.006, tone - 0.04);
    });
  });
}
/** An elephant, trunk down or up. h tall. */
export function elephant(s: Sheet, x: number, y: number, h: number, flip = 1, up = false, tone = 0.5) {
  s.at(x, y, h * flip, () => {
    const leg = (a: Pt, b: Pt, t: number) => s.fill(tube([a, [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5)], b], [0.12, 0.092, 0.092]), t);
    leg([-0.36, 0.42], [-0.39, 0.03], tone - 0.22);
    leg([0.2, 0.42], [0.2, 0.03], tone - 0.22);
    s.fill(blob([[-0.56, 0.6], [-0.5, 0.84], [-0.3, 0.97], [0.0, 1.0], [0.26, 0.93], [0.4, 0.74], [0.34, 0.5], [0.12, 0.36], [-0.2, 0.34], [-0.46, 0.4]]), tone);
    leg([-0.24, 0.42], [-0.22, 0.03], tone);
    leg([0.06, 0.42], [0.03, 0.03], tone);
    for (const fx of [-0.22, 0.03]) for (const k of [-0.05, 0, 0.05]) s.fill(circle(fx + k, 0.022, 0.018), tone + 0.42);
    s.fill(blob([[0.24, 0.92], [0.42, 1.0], [0.6, 0.93], [0.66, 0.76], [0.58, 0.6], [0.4, 0.55], [0.26, 0.66]]), tone);
    s.fill(up ? tube([[0.58, 0.72], [0.74, 0.62], [0.88, 0.74], [0.9, 0.96], [0.82, 1.08]], [0.1, 0.07, 0.05, 0.036, 0.026]) : tube([[0.58, 0.72], [0.7, 0.5], [0.7, 0.26], [0.78, 0.1], [0.88, 0.12]], [0.1, 0.074, 0.052, 0.036, 0.026]), tone);
    s.fill(leaf(0.55, 0.6, 0.76, 0.5, 0.022), 1);
    s.fill(blob([[0.22, 0.88], [0.1, 0.82], [0.06, 0.64], [0.14, 0.48], [0.26, 0.52], [0.36, 0.66], [0.34, 0.82]]), tone - 0.2);
    s.line(blob([[0.22, 0.88], [0.1, 0.82], [0.06, 0.64], [0.14, 0.48], [0.26, 0.52], [0.36, 0.66], [0.34, 0.82]]), 0.012, tone + 0.24);
    s.fill(circle(0.52, 0.8, 0.016), 0.02);
    s.fill(tube([[-0.55, 0.7], [-0.62, 0.54], [-0.6, 0.38]], [0.018, 0.012, 0.02]), tone - 0.1);
  }, h);
}
/** A bridge grown from the roots of a fig tree. */
export function rootBridge(s: Sheet, x0: number, x1: number, y: number, h: number, tone = 0.45) {
  const L = x1 - x0;
  const Y = (u: number, k: number) => y - h * 0.14 * 4 * u * (1 - u) + k;
  for (const [k, w, t] of [[0, 0.03, -0.1], [0.02, 0.02, 0.1], [-0.02, 0.018, 0.0], [0.2, 0.014, 0.1], [0.22, 0.01, -0.05]] as const) {
    s.line(path((p) => curve(p, Array.from({ length: 11 }, (_, i) => [x0 + (L * i) / 10, Y(i / 10, k * h) + Math.sin(i * 2.3 + k * 40) * h * 0.012] as Pt))), w * h * 2, tone + t);
  }
  for (let i = 1; i < 22; i++) {
    const u = i / 22;
    s.line(path((p) => {
      p.moveTo(x0 + L * u, Y(u, 0));
      p.quadraticCurveTo(x0 + L * (u + (i % 2 ? 0.02 : -0.02)), Y(u, h * 0.1), x0 + L * (u + (i % 3 ? 0.03 : -0.03)), Y(u, h * 0.21));
    }), h * 0.014, tone + (i % 2 ? 0.1 : -0.1));
  }
  // Hanging roots.
  for (let i = 0; i < 26; i++) {
    const u = s.r();
    const len = h * s.rnd(0.12, 0.42);
    s.line(path((p) => {
      p.moveTo(x0 + L * u, Y(u, 0));
      p.quadraticCurveTo(x0 + L * u + s.rnd(-0.01, 0.01), Y(u, -len * 0.5), x0 + L * u + s.rnd(-0.012, 0.012), Y(u, -len));
    }), h * 0.008, tone);
  }
  for (const [bx, sd] of [[x0, 1], [x1, -1]] as const) for (let i = 0; i < 7; i++) s.line(path((p) => curve(p, [[bx + sd * L * 0.1 * s.r(), y], [bx - sd * h * (0.05 + i * 0.03), y + h * (0.3 + i * 0.03)], [bx - sd * h * (0.1 + i * 0.05), y + h * 0.9], [bx - sd * h * (0.16 + i * 0.04), y + h * 1.7]])), h * (0.05 - i * 0.004), tone + (i % 2 ? 0.1 : -0.08));
}
/** Falling water in loose strands, widening as it drops: draw it on a pale sheet. */
export function falls(s: Sheet, x: number, y0: number, y1: number, w: number, tone = 0.85) {
  const H = y1 - y0;
  const strands = Math.max(3, Math.round(w / 0.009));
  for (let i = 0; i < strands; i++) {
    const u = (i + 0.5) / strands - 0.5;
    const start = y1 - H * (Math.abs(u) * 0.16 + s.r() * 0.05);
    const end = y0 + H * (s.r() * 0.07);
    const xa = x + u * w * 0.62;
    const xb = x + u * w * 1.25 + (s.r() - 0.5) * w * 0.1;
    const wa = (w / strands) * (0.34 + s.r() * 0.2);
    const wb = (w / strands) * (0.62 + s.r() * 0.4);
    const bend = (s.r() - 0.5) * w * 0.12;
    s.fill(path((q) => {
      q.moveTo(xa - wa / 2, start);
      q.bezierCurveTo(xa - wa * 0.6 + bend, mix(start, end, 0.35), xb - wb * 0.6, mix(start, end, 0.6), xb - wb / 2, end);
      q.lineTo(xb + wb / 2, end);
      q.bezierCurveTo(xb + wb * 0.6, mix(start, end, 0.6), xa + wa * 0.6 + bend, mix(start, end, 0.35), xa + wa / 2, start);
      q.closePath();
    }), tone + (i % 2 ? 0.12 : -0.14));
  }
  // Spray where it lands.
  for (let i = 0; i < 9; i++) s.fill(circle(x + (i / 8 - 0.5) * w * 1.9, y0 + w * 0.05 * (1 + Math.sin(i * 2.4)), w * (0.1 + 0.1 * s.r())), tone + 0.1);
}
