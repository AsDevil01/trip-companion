// Buildings, boats and bridges for the paper world. Each stands on (x, y) and is h tall unless it says otherwise.
import { arch, circle, dome, mix, oval, path, poly, rect, type Sheet } from './sheet';

/** The metal pot and spike on top of temples and domes. */
export function finial(s: Sheet, x: number, y: number, h: number, tone = 0.95) {
  s.fill(
    path((p) => {
      p.ellipse(x, y + h * 0.2, h * 0.2, h * 0.17, 0, 0, Math.PI * 2);
      p.ellipse(x, y + h * 0.46, h * 0.11, h * 0.1, 0, 0, Math.PI * 2);
      p.moveTo(x - h * 0.06, y + h * 0.52);
      p.lineTo(x, y + h);
      p.lineTo(x + h * 0.06, y + h * 0.52);
      p.closePath();
      p.rect(x - h * 0.05, y - h * 0.04, h * 0.1, h * 0.12);
    }),
    tone,
  );
}
export function flag(s: Sheet, x: number, y: number, h: number, tone = 1, len = 0.6) {
  s.fill(rect(x - h * 0.018, y, h * 0.036, h), 0.3);
  s.fill(
    path((p) => {
      p.moveTo(x, y + h);
      p.quadraticCurveTo(x + h * len * 0.4, y + h * 1.02, x + h * len, y + h * 0.8);
      p.quadraticCurveTo(x + h * len * 0.45, y + h * 0.82, x, y + h * 0.62);
      p.closePath();
    }),
    tone,
  );
}

// ---------- temples, to mix and match ----------
/** South Indian gateway tower: tapering painted tiers full of little shrines. */
export function gopuram(s: Sheet, x: number, y: number, h: number, tiers = 6, tone = 0.55) {
  s.at(x, y, h, () => {
    const baseH = 0.2;
    s.fill(rect(-0.33, 0, 0.66, baseH), tone);
    for (const px of [-0.27, -0.19, -0.11, 0.11, 0.19, 0.27]) s.fill(rect(px - 0.014, 0.012, 0.028, baseH - 0.03), tone + 0.25);
    s.fill(rect(-0.355, baseH - 0.022, 0.71, 0.026), tone + 0.35);
    s.glow(arch(0, 0, 0.105, 0.15, 'flat'), 0.98, 0.05);
    let yy = baseH + 0.004;
    let w = 0.6;
    const top = 0.84;
    const step = (top - yy) / tiers;
    for (let i = 0; i < tiers; i++) {
      const th = step * (1.12 - i * 0.045);
      const nw = w - 0.066;
      s.fill(poly([[-w / 2, yy], [w / 2, yy], [nw / 2 + 0.008, yy + th], [-nw / 2 - 0.008, yy + th]]), tone - 0.12);
      // Shrines along the tier.
      const n = Math.max(3, Math.round(w / 0.074)) | 1;
      for (let k = 0; k < n; k++) {
        const cx = -w / 2 + (w * (k + 0.5)) / n;
        const mid = k === (n - 1) / 2;
        const sw = (w / n) * (mid ? 0.92 : 0.74);
        const sh = th * (mid ? 0.86 : 0.7);
        s.fill(arch(cx * 0.96, yy + th * 0.06, sw, sh, 'round'), tone + (k % 2 ? 0.14 : 0.32));
        if (mid) s.glow(arch(cx, yy + th * 0.08, sw * 0.44, sh * 0.62, 'flat'), 0.9 - i * 0.06, 0.05);
        else s.fill(arch(cx * 0.96, yy + th * 0.1, sw * 0.42, sh * 0.5, 'round'), tone - 0.34);
      }
      s.fill(rect(-nw / 2 - 0.024, yy + th - 0.018, nw + 0.048, 0.02), tone + 0.4);
      yy += th;
      w = nw;
    }
    // Barrel roof with horned ends and a row of pots.
    const bw = w * 0.98;
    s.fill(
      path((p) => {
        p.moveTo(-bw / 2 - 0.02, yy);
        p.bezierCurveTo(-bw / 2 - 0.05, yy + 0.06, -bw / 2 - 0.02, yy + 0.1, -bw / 2 + 0.03, yy + 0.092);
        p.lineTo(bw / 2 - 0.03, yy + 0.092);
        p.bezierCurveTo(bw / 2 + 0.02, yy + 0.1, bw / 2 + 0.05, yy + 0.06, bw / 2 + 0.02, yy);
        p.closePath();
      }),
      tone + 0.1,
    );
    for (let k = 0; k < 9; k++) s.line(poly([[mix(-bw / 2 + 0.01, bw / 2 - 0.01, k / 8), yy + 0.004], [mix(-bw / 2 + 0.025, bw / 2 - 0.025, k / 8), yy + 0.086]], false), 0.004, tone - 0.25);
    s.fill(arch(0, yy, 0.06, 0.07, 'round'), tone + 0.4);
    for (let k = 0; k < 5; k++) finial(s, mix(-bw / 2 + 0.035, bw / 2 - 0.035, k / 4), yy + 0.09, 0.062, 1);
  });
}

/** North Indian spire: ribbed, curving in to a stone wheel, with a flag. */
export function shikhara(s: Sheet, x: number, y: number, h: number, tone = 0.55, side = true) {
  s.at(x, y, h, () => {
    const spire = (cx: number, base: number, w: number, th: number, t: number) => {
      const p = path((q) => {
        q.moveTo(cx - w / 2, base);
        q.bezierCurveTo(cx - w * 0.52, base + th * 0.42, cx - w * 0.34, base + th * 0.82, cx - w * 0.12, base + th);
        q.lineTo(cx + w * 0.12, base + th);
        q.bezierCurveTo(cx + w * 0.34, base + th * 0.82, cx + w * 0.52, base + th * 0.42, cx + w / 2, base);
        q.closePath();
      });
      s.fill(p, t);
      s.inside(p, () => {
        for (const k of [-0.34, -0.17, 0.17, 0.34]) {
          s.line(
            path((q) => {
              q.moveTo(cx + k * w, base);
              q.bezierCurveTo(cx + k * w * 1.04, base + th * 0.42, cx + k * w * 0.7, base + th * 0.82, cx + k * w * 0.24, base + th);
            }),
            w * 0.028,
            t - 0.3,
          );
        }
        for (let i = 1; i < 12; i++) s.line(poly([[cx - w, base + (th * i) / 12], [cx + w, base + (th * i) / 12]], false), th * 0.006, t + 0.28);
        s.fill(poly([[cx + w * 0.17, base], [cx + w, base], [cx + w, base + th], [cx + w * 0.05, base + th]]), t - 0.2);
      });
      // Stone wheel and pot.
      s.fill(oval(cx, base + th + w * 0.045, w * 0.21, w * 0.065), t + 0.3);
      for (let i = -3; i <= 3; i++) s.line(poly([[cx + i * w * 0.05, base + th], [cx + i * w * 0.05, base + th + w * 0.09]], false), w * 0.014, t - 0.2);
      finial(s, cx, base + th + w * 0.1, w * 0.3, 1);
    };
    // Platform and hall.
    s.fill(rect(-0.4, 0, 0.8, 0.05), tone + 0.2);
    s.fill(rect(-0.36, 0.05, 0.72, 0.035), tone);
    if (side) {
      spire(-0.235, 0.2, 0.17, 0.26, tone - 0.06);
      spire(0.235, 0.2, 0.17, 0.26, tone - 0.06);
    }
    s.fill(rect(-0.32, 0.085, 0.64, 0.125), tone);
    for (const k of [-0.26, -0.15, 0.15, 0.26]) s.glow(arch(k, 0.09, 0.05, 0.09, 'cusp'), 0.5 + s.r() * 0.4);
    s.fill(rect(-0.34, 0.203, 0.68, 0.02), tone + 0.35);
    spire(0, 0.2, 0.34, 0.55, tone);
    s.fill(poly([[-0.1, 0.21], [0.1, 0.21], [0, 0.33]]), tone + 0.3);
    s.glow(arch(0, 0.085, 0.085, 0.115, 'cusp'), 0.99, 0.04);
    flag(s, 0.0, 0.83, 0.17, 1, 0.85);
  });
}

/** Mughal tomb or mosque: onion dome, corner kiosks, optional minarets. h is up to the tip of the dome. */
export function mughal(s: Sheet, x: number, y: number, h: number, o: { minarets?: number; tone?: number; wide?: number } = {}) {
  const tone = o.tone ?? 0.6;
  s.at(x, y, h, () => {
    const W = o.wide ?? 0.62;
    s.fill(rect(-W * 0.92, 0, W * 1.84, 0.055), tone + 0.15);
    for (let i = 0; i < 15; i++) s.fill(arch(-W * 0.86 + (W * 1.72 * (i + 0.5)) / 15, 0.006, 0.05, 0.036, 'point'), tone - 0.3);
    const kiosk = (kx: number, ky: number, kh: number) => {
      for (const d of [-0.36, -0.12, 0.12, 0.36]) s.fill(rect(kx + d * kh - kh * 0.03, ky, kh * 0.06, kh * 0.36), tone);
      s.fill(rect(kx - kh * 0.48, ky + kh * 0.34, kh * 0.96, kh * 0.07), tone + 0.3);
      s.fill(dome(kx, ky + kh * 0.4, kh * 0.74, kh * 0.4, 0.06), tone + 0.12);
      finial(s, kx, ky + kh * 0.78, kh * 0.26, 1);
    };
    kiosk(-W * 0.32, 0.44, 0.2);
    kiosk(W * 0.32, 0.44, 0.2);
    // Drum and dome.
    s.fill(rect(-0.135, 0.46, 0.27, 0.09), tone);
    for (let i = 0; i < 7; i++) s.fill(arch(-0.115 + i * 0.0383, 0.475, 0.022, 0.055, 'point'), tone - 0.28);
    const D = dome(0, 0.545, 0.29, 0.34, 0.12);
    s.fill(D, tone + 0.2);
    s.inside(D, () => {
      s.fill(poly([[0.03, 0.5], [0.4, 0.5], [0.4, 0.95], [0.0, 0.95], [0.07, 0.7]]), tone - 0.06);
      s.line(poly([[-0.2, 0.572], [0.2, 0.572]], false), 0.01, tone - 0.2);
    });
    s.fill(path((p) => {
      p.moveTo(-0.045, 0.858);
      p.quadraticCurveTo(0, 0.815, 0.045, 0.858);
      p.quadraticCurveTo(0.012, 0.866, 0, 0.9);
      p.quadraticCurveTo(-0.012, 0.866, -0.045, 0.858);
    }), 1);
    finial(s, 0, 0.88, 0.12, 1);
    // Body with a tall central arch.
    s.fill(poly([[-W * 0.5, 0.055], [-W * 0.5, 0.4], [-W * 0.44, 0.44], [W * 0.44, 0.44], [W * 0.5, 0.4], [W * 0.5, 0.055]]), tone);
    s.fill(poly([[W * 0.17, 0.055], [W * 0.17, 0.47], [W * 0.44, 0.44], [W * 0.5, 0.4], [W * 0.5, 0.055]]), tone - 0.14);
    s.fill(rect(-W * 0.18, 0.055, W * 0.36, 0.425), tone + 0.16);
    s.fill(rect(-W * 0.2, 0.468, W * 0.4, 0.016), tone + 0.36);
    s.line(arch(0, 0.055, W * 0.265, 0.36, 'ogee'), 0.008, tone - 0.24);
    s.glow(arch(0, 0.055, W * 0.225, 0.325, 'ogee'), 0.99, 0.08);
    s.fill(arch(0, 0.055, W * 0.1, 0.15, 'ogee'), 0.0);
    for (const sx of [-1, 1])
      for (const ax of [0.27, 0.41])
        for (const ay of [0.075, 0.255]) s.glow(arch(sx * W * ax, ay, W * 0.088, 0.135, 'ogee'), 0.45 + s.r() * 0.4, 0.14);
    for (const m of Array.from({ length: o.minarets ?? 0 }, (_, i) => i)) {
      const sx = m % 2 ? 1 : -1;
      const mx = sx * W * (m < 2 ? 0.84 : 0.7);
      const mh = m < 2 ? 0.8 : 0.68;
      s.fill(poly([[mx - 0.026, 0.05], [mx + 0.026, 0.05], [mx + 0.019, mh], [mx - 0.019, mh]]), tone + (m < 2 ? 0.08 : -0.1));
      for (const by of [0.36, 0.7]) s.fill(rect(mx - 0.036, mh * by, 0.072, 0.012), tone + 0.36);
      kiosk(mx, mh, 0.105);
    }
  });
}

/** An open domed pavilion. */
export function chhatri(s: Sheet, x: number, y: number, h: number, tone = 0.55) {
  s.at(x, y, h, () => {
    s.fill(rect(-0.4, 0, 0.8, 0.07), tone + 0.2);
    for (const d of [-0.32, -0.11, 0.11, 0.32]) s.fill(rect(d - 0.028, 0.07, 0.056, 0.36), tone);
    s.fill(path((p) => {
      p.rect(-0.36, 0.4, 0.72, 0.06);
      p.moveTo(-0.46, 0.46);
      p.lineTo(0.46, 0.46);
      p.lineTo(0.38, 0.52);
      p.lineTo(-0.38, 0.52);
      p.closePath();
    }), tone + 0.28);
    s.fill(dome(0, 0.52, 0.62, 0.3, 0.05), tone);
    finial(s, 0, 0.8, 0.2, 1);
  });
}

/** Fort wall between two points, with battlements and round towers. */
export function wall(s: Sheet, x0: number, x1: number, y0: number, y1: number, h: number, o: { towers?: number; tone?: number; gate?: boolean } = {}) {
  const tone = o.tone ?? 0.5;
  const at = (x: number) => mix(y0, y1, (x - x0) / (x1 - x0));
  s.fill(poly([[x0, y0 - 0.3], [x0, y0 + h], [x1, y1 + h], [x1, y1 - 0.3]]), tone);
  const n = Math.round((x1 - x0) / (h * 0.17));
  for (let i = 0; i < n; i++) {
    const cx = mix(x0, x1, (i + 0.5) / n);
    s.fill(arch(cx, at(cx) + h - 0.002, h * 0.105, h * 0.13, 'round'), tone);
  }
  s.line(poly([[x0, y0 + h * 0.86], [x1, y1 + h * 0.86]], false), h * 0.03, tone + 0.3);
  const T = o.towers ?? 3;
  for (let k = 0; k < T; k++) {
    const cx = mix(x0, x1, T === 1 ? 0.5 : k / (T - 1));
    const b = at(cx);
    const w = h * 0.36;
    const th = h * 1.2;
    const p = poly([[cx - w * 0.62, b - 0.3], [cx - w * 0.5, b + th], [cx + w * 0.5, b + th], [cx + w * 0.62, b - 0.3]]);
    s.fill(p, tone + 0.1);
    s.inside(p, () => s.fill(poly([[cx + w * 0.1, b - 0.3], [cx + w * 0.1, b + th], [cx + w, b + th], [cx + w, b - 0.3]]), tone - 0.16));
    s.fill(rect(cx - w * 0.6, b + th - h * 0.02, w * 1.2, h * 0.06), tone + 0.35);
    for (let i = 0; i < 6; i++) s.fill(arch(cx - w * 0.55 + (w * 1.1 * (i + 0.5)) / 6, b + th + h * 0.035, w * 0.13, h * 0.13, 'round'), tone + 0.1);
    s.glow(arch(cx, b + h * 0.72, w * 0.2, h * 0.2, 'ogee'), 0.6 + s.r() * 0.3);
  }
}

// ---------- city ----------
/** Towers between x0 and x1; profile gives the height at 0..1. Windows light up at night. */
export function skyline(s: Sheet, x0: number, x1: number, y: number, hMax: number, o: { n?: number; tone?: number; lit?: number; profile?: (t: number) => number } = {}) {
  const n = o.n ?? 16;
  const tone = o.tone ?? 0.5;
  const prof = o.profile ?? ((t) => 0.5 + 0.5 * Math.sin(t * Math.PI));
  let x = x0;
  while (x < x1) {
    const w = ((x1 - x0) / n) * (0.7 + s.r() * 0.7);
    const t = (x + w / 2 - x0) / (x1 - x0);
    const h = hMax * prof(Math.min(1, t)) * (0.55 + s.r() * 0.5);
    const k = tone + (s.r() - 0.5) * 0.3;
    const kind = s.r();
    s.fill(rect(x, y - 0.3, w * 0.94, h + 0.3), k);
    s.fill(rect(x + w * 0.62, y - 0.3, w * 0.32, h + 0.3), k - 0.14);
    if (kind > 0.72) {
      s.fill(rect(x + w * 0.2, y + h, w * 0.5, h * 0.1), k);
      s.fill(rect(x + w * 0.44, y + h * 1.1, w * 0.035, h * 0.16), k);
    } else if (kind > 0.5) s.fill(poly([[x, y + h], [x + w * 0.94, y + h], [x + w * 0.94, y + h * 1.1]]), k);
    else if (kind > 0.36) s.fill(dome(x + w * 0.47, y + h, w * 0.8, w * 0.42), k);
    const cols = Math.max(2, Math.round(w / 0.0105));
    const rowsN = Math.floor(h / 0.0165);
    const cw = (w * 0.94) / cols;
    for (let c = 0; c < cols; c++)
      for (let r = 1; r < rowsN; r++) {
        if (s.r() > (o.lit ?? 0.62)) continue;
        s.glow(rect(x + cw * (c + 0.24), y + r * 0.0165, cw * 0.52, 0.0082), 0.12 + s.r() * 0.86, k - 0.3);
      }
    x += w;
  }
}

/** Little hillside houses with sloping roofs. */
export function house(s: Sheet, x: number, y: number, w: number, o: { tone?: number; floors?: number; roof?: number } = {}) {
  const tone = o.tone ?? 0.6;
  const f = o.floors ?? 1;
  const h = w * 0.46 * f;
  s.fill(rect(x - w / 2, y - w * 0.4, w, h + w * 0.4), tone + 0.2);
  s.fill(rect(x + w * 0.14, y - w * 0.4, w * 0.36, h + w * 0.4), tone);
  for (let k = 0; k < f; k++) for (const d of [-0.3, 0, 0.32]) s.glow(rect(x + (d - 0.07) * w, y + w * (0.14 + k * 0.46), w * 0.14, w * 0.2), 0.3 + s.r() * 0.65, tone - 0.35);
  s.fill(poly([[x - w * 0.62, y + h - w * 0.02], [x - w * 0.3, y + h + w * (o.roof ?? 0.42)], [x + w * 0.34, y + h + w * (o.roof ?? 0.42)], [x + w * 0.62, y + h - w * 0.02]]), tone - 0.36);
}

/** Bengaluru: Vidhana Soudha. w wide. */
export function vidhana(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  s.at(x, y, w, () => {
    // Steps and plinth.
    s.fill(rect(-0.5, 0, 1, 0.022), tone + 0.2);
    for (let i = 0; i < 6; i++) s.fill(rect(-0.13 + i * 0.006, 0.0 + i * 0.006, 0.26 - i * 0.012, 0.007), tone + (i % 2 ? 0.34 : 0.06));
    const smallDome = (dx: number, dy: number, dw: number) => {
      s.fill(rect(dx - dw * 0.5, dy, dw, dw * 0.24), tone);
      for (let i = 0; i < 4; i++) s.fill(rect(dx - dw * 0.42 + i * dw * 0.24, dy + dw * 0.03, dw * 0.1, dw * 0.17), tone - 0.34);
      s.fill(rect(dx - dw * 0.57, dy + dw * 0.22, dw * 1.14, dw * 0.07), tone + 0.36);
      s.fill(dome(dx, dy + dw * 0.29, dw * 0.86, dw * 0.52, 0.04), tone + 0.1);
      finial(s, dx, dy + dw * 0.79, dw * 0.3, 1);
    };
    smallDome(-0.44, 0.196, 0.085);
    smallDome(0.44, 0.196, 0.085);
    // Wings, two floors of columns.
    s.fill(rect(-0.485, 0.02, 0.97, 0.168), tone);
    s.fill(rect(-0.495, 0.182, 0.99, 0.016), tone + 0.34);
    s.fill(rect(-0.495, 0.1, 0.99, 0.009), tone + 0.26);
    for (const sd of [-1, 1])
      for (let i = 0; i < 11; i++) {
        const cx = sd * (0.175 + i * 0.0288);
        s.glow(arch(cx, 0.03, 0.0155, 0.058, 'round'), 0.3 + s.r() * 0.6, tone - 0.42);
        s.glow(arch(cx, 0.117, 0.0155, 0.054, 'round'), 0.3 + s.r() * 0.6, tone - 0.42);
      }
    // Central block: tall portico, then setbacks, then the great dome.
    smallDome(-0.112, 0.262, 0.062);
    smallDome(0.112, 0.262, 0.062);
    s.fill(rect(-0.155, 0.02, 0.31, 0.235), tone + 0.08);
    s.fill(rect(-0.165, 0.242, 0.33, 0.018), tone + 0.4);
    s.fill(rect(-0.133, 0.035, 0.266, 0.158), tone - 0.4);
    s.glow(rect(-0.12, 0.04, 0.24, 0.12), 0.97, tone - 0.42);
    for (let i = 0; i < 12; i++) s.fill(rect(-0.133 + i * 0.0229, 0.035, 0.0118, 0.158), tone + 0.3);
    s.fill(rect(-0.145, 0.19, 0.29, 0.014), tone + 0.38);
    for (let i = 0; i < 9; i++) s.glow(rect(-0.118 + i * 0.0275, 0.212, 0.013, 0.02), 0.5 + s.r() * 0.4, tone - 0.35);
    s.fill(rect(-0.085, 0.258, 0.17, 0.034), tone);
    s.fill(rect(-0.092, 0.288, 0.184, 0.01), tone + 0.36);
    s.fill(rect(-0.062, 0.298, 0.124, 0.044), tone + 0.05);
    for (let i = 0; i < 6; i++) s.glow(arch(-0.05 + i * 0.02, 0.303, 0.011, 0.031, 'round'), 0.92, tone - 0.38);
    s.fill(rect(-0.07, 0.34, 0.14, 0.01), tone + 0.4);
    const D = dome(0, 0.35, 0.124, 0.084, 0.02);
    s.fill(D, tone + 0.14);
    s.inside(D, () => {
      for (let i = -4; i <= 4; i++) s.line(path((p) => {
        p.moveTo(i * 0.0165, 0.35);
        p.quadraticCurveTo(i * 0.0165, 0.4, i * 0.003, 0.434);
      }), 0.0024, tone - 0.22);
      s.fill(poly([[0.016, 0.34], [0.09, 0.34], [0.09, 0.45], [0.0, 0.45], [0.03, 0.4]]), tone - 0.08);
    });
    // Lions on top.
    s.fill(rect(-0.014, 0.43, 0.028, 0.012), tone + 0.3);
    s.fill(path((p) => {
      p.moveTo(-0.017, 0.441);
      p.quadraticCurveTo(-0.021, 0.465, -0.008, 0.472);
      p.quadraticCurveTo(0, 0.478, 0.008, 0.472);
      p.quadraticCurveTo(0.021, 0.465, 0.017, 0.441);
      p.closePath();
    }), 1);
  });
}

/** Goa: a white church on its zigzag stairs. */
export function church(s: Sheet, x: number, y: number, h: number, tone = 0.85, steps = true) {
  s.at(x, y, h, () => {
    if (steps) {
      s.fill(poly([[-0.62, -0.2], [-0.5, 0.16], [0.5, 0.16], [0.62, -0.2]]), tone - 0.12);
      for (let i = 0; i < 3; i++) {
        const yy = -0.15 + i * 0.1;
        s.fill(poly([[-0.42 + i * 0.05, yy], [-0.06, yy + 0.09], [-0.02, yy + 0.09], [-0.36 + i * 0.05, yy]]), tone - 0.4);
        s.fill(poly([[0.42 - i * 0.05, yy], [0.06, yy + 0.09], [0.02, yy + 0.09], [0.36 - i * 0.05, yy]]), tone - 0.4);
      }
    }
    const b = 0.14;
    s.fill(rect(-0.36, b, 0.72, 0.42), tone);
    // Middle gable.
    s.fill(path((p) => {
      p.moveTo(-0.17, b + 0.42);
      p.quadraticCurveTo(-0.17, b + 0.5, -0.115, b + 0.52);
      p.quadraticCurveTo(-0.1, b + 0.63, -0.055, b + 0.65);
      p.quadraticCurveTo(-0.045, b + 0.71, 0, b + 0.72);
      p.quadraticCurveTo(0.045, b + 0.71, 0.055, b + 0.65);
      p.quadraticCurveTo(0.1, b + 0.63, 0.115, b + 0.52);
      p.quadraticCurveTo(0.17, b + 0.5, 0.17, b + 0.42);
      p.closePath();
    }), tone);
    s.fill(rect(-0.011, b + 0.715, 0.022, 0.13), tone);
    s.fill(rect(-0.042, b + 0.775, 0.084, 0.02), tone);
    s.glow(arch(0, b + 0.5, 0.075, 0.12, 'round'), 0.96, 0.1);
    for (const sd of [-1, 1]) {
      const cx = sd * 0.27;
      s.fill(rect(cx - 0.095, b + 0.4, 0.19, 0.16), tone);
      s.fill(rect(cx - 0.105, b + 0.54, 0.21, 0.02), tone - 0.3);
      s.fill(poly([[cx - 0.1, b + 0.56], [cx + 0.1, b + 0.56], [cx, b + 0.7]]), tone - 0.24);
      s.fill(rect(cx - 0.007, b + 0.69, 0.014, 0.075), tone);
      s.fill(rect(cx - 0.024, b + 0.725, 0.048, 0.012), tone);
      s.glow(arch(cx, b + 0.42, 0.07, 0.1, 'round'), 0.85, 0.12);
    }
    s.fill(rect(-0.37, b + 0.4, 0.74, 0.018), tone - 0.32);
    s.fill(rect(-0.37, b + 0.2, 0.74, 0.014), tone - 0.32);
    for (const k of [-0.27, 0, 0.27]) s.glow(arch(k, b + 0.25, 0.075, 0.115, 'round'), 0.4 + s.r() * 0.5, 0.15);
    s.glow(arch(0, b, 0.12, 0.165, 'round'), 0.99, 0.06);
    for (const k of [-0.27, 0.27]) s.glow(arch(k, b + 0.02, 0.08, 0.12, 'round'), 0.6, 0.15);
    for (const k of [-0.17, 0.17, -0.355, 0.355]) s.fill(rect(k - 0.01, b, 0.02, 0.42), tone - 0.2);
  });
}

export function lighthouse(s: Sheet, x: number, y: number, h: number, tone = 0.85) {
  s.at(x, y, h, () => {
    const p = poly([[-0.09, -0.1], [-0.055, 0.78], [0.055, 0.78], [0.09, -0.1]]);
    s.fill(p, tone);
    s.inside(p, () => {
      for (let i = 0; i < 4; i++) s.fill(rect(-0.2, 0.05 + i * 0.19, 0.4, 0.095), tone - 0.5);
      s.fill(rect(0.02, -0.1, 0.1, 1), tone - 0.25);
    });
    s.fill(rect(-0.085, 0.775, 0.17, 0.022), tone);
    s.glow(rect(-0.046, 0.797, 0.092, 0.095), 1, 0.7);
    for (const d of [-0.046, -0.012, 0.022]) s.fill(rect(d, 0.797, 0.01, 0.095), 0.2);
    s.fill(dome(0, 0.892, 0.13, 0.066), tone - 0.45);
    finial(s, 0, 0.95, 0.07, 0.3);
  });
}

// ---------- boats ----------
/** A wooden fishing boat with a high prow. w long. */
export function boat(s: Sheet, x: number, y: number, w: number, o: { sail?: boolean; tone?: number; people?: number } = {}) {
  const tone = o.tone ?? 0.35;
  s.at(x, y, w, () => {
    if (o.sail) {
      s.fill(rect(-0.03, 0.05, 0.022, 0.86), tone);
      s.fill(path((p) => {
        p.moveTo(-0.2, 0.2);
        p.quadraticCurveTo(-0.05, 0.74, 0.17, 1.02);
        p.quadraticCurveTo(0.34, 0.56, 0.4, 0.2);
        p.quadraticCurveTo(0.1, 0.12, -0.2, 0.2);
      }), tone + 0.55);
      s.fill(path((p) => {
        p.moveTo(0.1, 0.17);
        p.quadraticCurveTo(0.2, 0.6, 0.17, 1.02);
        p.quadraticCurveTo(0.34, 0.56, 0.4, 0.2);
        p.closePath();
      }), tone + 0.3);
    }
    for (let i = 0; i < (o.people ?? 0); i++) {
      const px = -0.2 + i * 0.17;
      s.fill(oval(px, 0.14, 0.036, 0.075), tone);
      s.fill(circle(px, 0.24, 0.03), tone);
      if (!i) s.line(poly([[px + 0.02, 0.2], [px - 0.26, -0.03]], false), 0.012, tone);
    }
    const hull = path((p) => {
      p.moveTo(-0.5, 0.17);
      p.quadraticCurveTo(-0.36, 0.055, -0.1, 0.06);
      p.lineTo(0.2, 0.06);
      p.quadraticCurveTo(0.4, 0.08, 0.53, 0.25);
      p.quadraticCurveTo(0.46, -0.03, 0.26, -0.07);
      p.lineTo(-0.28, -0.07);
      p.quadraticCurveTo(-0.44, -0.02, -0.5, 0.17);
      p.closePath();
    });
    s.fill(hull, tone);
    s.inside(hull, () => {
      s.fill(rect(-0.6, 0.012, 1.2, 0.022), tone + 0.55);
      s.fill(rect(-0.6, -0.08, 1.2, 0.05), tone - 0.2);
    });
  });
}

/** Kerala houseboat: a long hull under woven, arched roofs. w long. */
export function houseboat(s: Sheet, x: number, y: number, w: number, tone = 0.55) {
  s.at(x, y, w, () => {
    const hump = (cx: number, hw: number, hh: number) => {
      const p = path((q) => {
        q.moveTo(cx - hw, 0.05);
        q.bezierCurveTo(cx - hw * 1.02, hh * 0.9, cx - hw * 0.6, hh, cx, hh);
        q.bezierCurveTo(cx + hw * 0.6, hh, cx + hw * 1.02, hh * 0.9, cx + hw, 0.05);
        q.closePath();
      });
      s.fill(p, tone + 0.12);
      s.inside(p, () => {
        for (let i = 0; i < 9; i++) s.line(path((q) => {
          const k = 1 - i * 0.05;
          q.moveTo(cx - hw * k * 1.1, 0.16 + i * 0.018);
          q.bezierCurveTo(cx - hw * k, hh * 1.0 - i * 0.012, cx + hw * k, hh * 1.0 - i * 0.012, cx + hw * k * 1.1, 0.16 + i * 0.018);
        }), 0.0042, tone - 0.18);
        s.fill(rect(cx - hw, 0.05, hw * 2, 0.082), tone - 0.26);
      });
      const n = Math.max(2, Math.round(hw / 0.036));
      for (let i = 0; i < n; i++) s.glow(arch(cx - hw * 0.84 + (hw * 1.68 * (i + 0.5)) / n, 0.062, 0.036, 0.062, 'round'), 0.7 + s.r() * 0.3, 0.1);
    };
    hump(-0.17, 0.13, 0.225);
    hump(0.17, 0.11, 0.2);
    hump(0.01, 0.12, 0.262);
    // Open deck at the front.
    for (const d of [-0.36, -0.31]) s.fill(rect(d, 0.05, 0.008, 0.13), tone);
    s.fill(path((p) => {
      p.moveTo(-0.39, 0.172);
      p.quadraticCurveTo(-0.33, 0.215, -0.27, 0.2);
      p.lineTo(-0.27, 0.18);
      p.quadraticCurveTo(-0.33, 0.19, -0.39, 0.172);
    }), tone + 0.2);
    s.fill(oval(-0.335, 0.085, 0.013, 0.032), 0.2);
    s.fill(circle(-0.335, 0.128, 0.0115), 0.2);
    const hull = path((p) => {
      p.moveTo(-0.57, 0.155);
      p.bezierCurveTo(-0.5, 0.05, -0.42, 0.052, -0.3, 0.052);
      p.lineTo(0.34, 0.052);
      p.bezierCurveTo(0.46, 0.052, 0.51, 0.06, 0.56, 0.135);
      p.bezierCurveTo(0.53, 0.02, 0.44, -0.035, 0.32, -0.035);
      p.lineTo(-0.3, -0.035);
      p.bezierCurveTo(-0.44, -0.035, -0.54, 0.03, -0.57, 0.155);
      p.closePath();
    });
    s.fill(hull, tone - 0.3);
    s.inside(hull, () => s.fill(rect(-0.7, 0.024, 1.4, 0.012), tone + 0.35));
  });
}


