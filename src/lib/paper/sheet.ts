// A sheet of paper to cut shapes out of. Everything in the paper world is drawn on one of these in code.
// Units: y goes up from 0 (bottom of the scene) to 1 (top); x is centred on 0. One unit is the scene's height.
//
// The picture isn't stored as colours but as three facts per pixel, which the light then colours at draw time:
//   red   = is there paper here
//   green = its tone, from the sheet's dark shade (0) through its own colour (0.5) to its light shade (1)
//   blue  = is it a window or a lamp, and in which order it lights up (higher lights first)
export type Pt = [number, number];
export type Path = Path2D;

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => t * t * (3 - 2 * t);

export const seedOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 1D noise, 0..1, fixed for a seed. */
export function noise1(seed: number) {
  const h = (n: number) => {
    const s = Math.sin(n * 127.1 + seed * 0.0137) * 43758.5453;
    return s - Math.floor(s);
  };
  return (x: number) => {
    const i = Math.floor(x);
    return mix(h(i), h(i + 1), ease(x - i));
  };
}

export class Sheet {
  readonly r: () => number;
  constructor(
    readonly g: CanvasRenderingContext2D,
    /** Width of the scene in units, margins included. Art should reach from -W/2 to W/2. */
    readonly W: number,
    readonly seed: number,
  ) {
    this.r = rng(seed);
  }

  private ink(tone: number, light = 0) {
    return `rgb(255,${Math.round(clamp(tone) * 255)},${Math.round(clamp(light) * 255)})`;
  }

  /** Random between a and b. */
  rnd(a = 0, b = 1) {
    return a + (b - a) * this.r();
  }

  pick<T>(list: T[]) {
    return list[Math.floor(this.r() * list.length) % list.length];
  }

  /** Draw in a moved, scaled (negative sx mirrors) and turned space. */
  at(x: number, y: number, sx: number, fn: () => void, sy = Math.abs(sx), rot = 0) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    if (rot) g.rotate(rot);
    g.scale(sx, sy);
    fn();
    g.restore();
  }

  fill(p: Path, tone = 0.5) {
    this.g.fillStyle = this.ink(tone);
    this.g.fill(p);
  }
  /** Cut a hole. */
  cut(p: Path) {
    this.g.fillStyle = '#000';
    this.g.fill(p);
  }
  /** A window or lamp. When it's off it is just darker paper; `order` 0..1 sets when it lights. */
  glow(p: Path, order = 0.35 + this.r() * 0.65, tone = 0.12) {
    this.g.fillStyle = this.ink(tone, order);
    this.g.fill(p);
  }
  line(p: Path, w: number, tone = 0.5, cap: CanvasLineCap = 'round') {
    this.g.strokeStyle = this.ink(tone);
    this.g.lineWidth = w;
    this.g.lineCap = cap;
    this.g.lineJoin = 'round';
    this.g.stroke(p);
  }
  cutLine(p: Path, w: number, cap: CanvasLineCap = 'round') {
    this.g.strokeStyle = '#000';
    this.g.lineWidth = w;
    this.g.lineCap = cap;
    this.g.lineJoin = 'round';
    this.g.stroke(p);
  }
  glowLine(p: Path, w: number, order = 0.8, tone = 0.6) {
    this.g.strokeStyle = this.ink(tone, order);
    this.g.lineWidth = w;
    this.g.lineCap = 'round';
    this.g.stroke(p);
  }
  /** Draw only inside a shape. */
  inside(p: Path, fn: () => void) {
    this.g.save();
    this.g.clip(p);
    fn();
    this.g.restore();
  }
}

// ---------- path helpers ----------
export const path = (fn: (p: Path2D) => void): Path => {
  const p = new Path2D();
  fn(p);
  return p;
};
export const poly = (pts: Pt[], close = true): Path =>
  path((p) => {
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    if (close) p.closePath();
  });
export const rect = (x: number, y: number, w: number, h: number): Path => path((p) => p.rect(x, y, w, h));
export const circle = (x: number, y: number, r: number): Path => path((p) => p.arc(x, y, r, 0, Math.PI * 2));
export const oval = (x: number, y: number, rx: number, ry: number, rot = 0): Path => path((p) => p.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2));

/** A smooth curve through points (Catmull-Rom). */
export function curve(p: Path2D, pts: Pt[], move = true) {
  if (move) p.moveTo(pts[0][0], pts[0][1]);
  else p.lineTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const d = pts[Math.min(pts.length - 1, i + 2)];
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
}
/** A smooth closed blob through points. */
export const blob = (pts: Pt[]): Path =>
  path((p) => {
    const n = pts.length;
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n];
      const b = pts[i];
      const c = pts[(i + 1) % n];
      const d = pts[(i + 2) % n];
      p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
    }
    p.closePath();
  });
/** The area under a line of points, down to `floor`. */
export const under = (pts: Pt[], floor = -0.2, smooth = false): Path =>
  path((p) => {
    p.moveTo(pts[0][0], floor);
    if (smooth) curve(p, pts, false);
    else pts.forEach(([x, y]) => p.lineTo(x, y));
    p.lineTo(pts[pts.length - 1][0], floor);
    p.closePath();
  });
/** A leaf or eye shape from a to b with half-width w. */
export const leaf = (ax: number, ay: number, bx: number, by: number, w: number, belly = 0.45): Path =>
  path((p) => {
    const dx = bx - ax;
    const dy = by - ay;
    const L = Math.hypot(dx, dy) || 1;
    const nx = (-dy / L) * w * 1.35;
    const ny = (dx / L) * w * 1.35;
    const mx = ax + dx * belly;
    const my = ay + dy * belly;
    p.moveTo(ax, ay);
    p.quadraticCurveTo(mx + nx, my + ny, bx, by);
    p.quadraticCurveTo(mx - nx, my - ny, ax, ay);
    p.closePath();
  });

export type ArchKind = 'round' | 'point' | 'ogee' | 'cusp' | 'flat';
/** A doorway or window: x is its centre, y its sill. */
export const arch = (x: number, y: number, w: number, h: number, kind: ArchKind = 'round'): Path =>
  path((p) => {
    const a = x - w / 2;
    const b = x + w / 2;
    if (kind === 'flat') return p.rect(a, y, w, h);
    if (kind === 'round') {
      const s = y + Math.max(0, h - w / 2);
      p.moveTo(a, y);
      p.lineTo(a, s);
      p.arc(x, s, w / 2, Math.PI, 0, true);
      p.lineTo(b, y);
      return p.closePath();
    }
    const s = y + h * (kind === 'point' ? 0.55 : 0.5);
    const t = y + h;
    p.moveTo(a, y);
    p.lineTo(a, s);
    if (kind === 'point') {
      p.quadraticCurveTo(a + w * 0.02, s + (t - s) * 0.72, x, t);
      p.quadraticCurveTo(b - w * 0.02, s + (t - s) * 0.72, b, s);
    } else if (kind === 'ogee') {
      p.bezierCurveTo(a, s + (t - s) * 0.62, x - w * 0.16, s + (t - s) * 0.66, x, t);
      p.bezierCurveTo(x + w * 0.16, s + (t - s) * 0.66, b, s + (t - s) * 0.62, b, s);
    } else {
      // Cusped: small scallops climbing to a point.
      const n = 4;
      const at = (k: number): Pt => {
        const u = k / n;
        return [a + (w / 2) * (1 - Math.cos((u * Math.PI) / 2)), s + (t - s) * Math.sin((u * Math.PI) / 2)];
      };
      for (let k = 1; k <= n; k++) {
        const [x0, y0] = at(k - 1);
        const [x1, y1] = at(k);
        p.quadraticCurveTo(x0 - w * 0.01 + (x1 - x0) * 0.1, y1 - (y1 - y0) * 0.02, x1, y1);
      }
      for (let k = n; k >= 1; k--) {
        const [x0, y0] = at(k);
        const [x1, y1] = at(k - 1);
        const mx = 2 * x;
        p.quadraticCurveTo(mx - (x1 - w * 0.01 + (x0 - x1) * 0.1), y0 - (y0 - y1) * 0.02, mx - x1, y1);
      }
    }
    p.lineTo(b, y);
    p.closePath();
  });
/** A dome sitting on y, width w, height h; bulge > 0 makes it an onion. */
export const dome = (x: number, y: number, w: number, h: number, bulge = 0): Path =>
  path((p) => {
    const a = w / 2;
    if (bulge <= 0) {
      p.moveTo(x - a, y);
      p.bezierCurveTo(x - a, y + h * 0.62, x - a * 0.55, y + h, x, y + h);
      p.bezierCurveTo(x + a * 0.55, y + h, x + a, y + h * 0.62, x + a, y);
    } else {
      const o = a * (1 + bulge);
      p.moveTo(x - a * 0.86, y);
      p.bezierCurveTo(x - o * 1.02, y + h * 0.16, x - o * 1.02, y + h * 0.46, x - a * 0.52, y + h * 0.68);
      p.bezierCurveTo(x - a * 0.24, y + h * 0.8, x - a * 0.06, y + h * 0.86, x, y + h);
      p.bezierCurveTo(x + a * 0.06, y + h * 0.86, x + a * 0.24, y + h * 0.8, x + a * 0.52, y + h * 0.68);
      p.bezierCurveTo(x + o * 1.02, y + h * 0.46, x + o * 1.02, y + h * 0.16, x + a * 0.86, y);
    }
    p.closePath();
  });
