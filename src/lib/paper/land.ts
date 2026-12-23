// Land, plants, clouds, birds and people for the paper world.
import { arch, blob, circle, clamp, curve, leaf, mix, noise1, oval, path, poly, type Pt, rect, type Sheet, under } from './sheet';

// ---------- land ----------
type Shape = (x: number) => number;
/** A line of land from edge to edge: soft noise around y, plus any shape you add. */
export function ridge(s: Sheet, o: { y: number; amp: number; freq?: number; seed?: number; rough?: number; add?: Shape }): Pt[] {
  const a = noise1((o.seed ?? 1) * 7.3);
  const b = noise1((o.seed ?? 1) * 13.1 + 5);
  const c = noise1((o.seed ?? 1) * 29.7 + 9);
  const f = o.freq ?? 2;
  const n = Math.ceil(s.W * 80);
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const x = -s.W / 2 + (s.W * i) / n;
    const v = a(x * f + 50) * 0.64 + b(x * f * 2.3 + 80) * 0.26 + c(x * f * 7 + 20) * 0.1 * (o.rough ?? 1);
    out.push([x, o.y + o.amp * (v - 0.5) * 2 + (o.add ? o.add(x) : 0)]);
  }
  return out;
}
/** The height of a line of land at x. */
export function heightOf(line: Pt[]) {
  return (x: number) => {
    const n = line.length - 1;
    const t = clamp((x - line[0][0]) / (line[n][0] - line[0][0])) * n;
    const i = Math.min(n - 1, Math.floor(t));
    return mix(line[i][1], line[i + 1][1], t - i);
  };
}
export const bump = (cx: number, w: number, h: number): Shape => (x) => h * Math.exp(-(((x - cx) / w) ** 2));

/** Sharp mountains with a lit side, a shaded side and snow above the snow line. */
export function peaks(s: Sheet, list: { x: number; y: number; w: number }[], o: { base: number; snow?: number; seed?: number; jag?: number; tone?: number }): Pt[] {
  const n1 = noise1((o.seed ?? 3) * 3.1);
  const n2 = noise1((o.seed ?? 3) * 9.7);
  const jag = o.jag ?? 0.022;
  const h = (x: number) => {
    let v = o.base;
    for (const k of list) v = Math.max(v, o.base + (k.y - o.base) * Math.max(0, 1 - Math.abs(x - k.x) / k.w) ** 1.12);
    return v + (n1(x * 16) - 0.5) * jag * 1.5 + (n2(x * 46) - 0.5) * jag * 0.7;
  };
  const N = Math.ceil(s.W * 110);
  const line: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const x = -s.W / 2 + (s.W * i) / N;
    line.push([x, h(x)]);
  }
  s.fill(under(line), o.tone ?? 0.5);
  s.inside(under(line), () => {
    for (const k of list) {
      // Shaded side: from the top down to the right, with a jagged edge where light meets shade.
      const pts: Pt[] = [[k.x, k.y + 0.05]];
      const fall = k.y - o.base;
      let x = k.x;
      for (let i = 1; i <= 9; i++) {
        const y = k.y - (fall * 1.1 * i) / 9;
        x = k.x + (i % 2 ? 0.05 : -0.012) * k.w + (k.w * 0.24 * i) / 9 + (s.r() - 0.5) * 0.05 * k.w;
        pts.push([x, y]);
      }
      // Stop where the next mountain takes over.
      let end = k.x + k.w * 1.02;
      for (const m of list) {
        if (m === k || m.x <= k.x) continue;
        for (let q = k.x; q < m.x; q += 0.004) {
          const own = (k.y - o.base) * Math.max(0, 1 - (q - k.x) / k.w) ** 1.12;
          const other = (m.y - o.base) * Math.max(0, 1 - (m.x - q) / m.w) ** 1.12;
          if (other > own) {
            end = Math.min(end, q);
            break;
          }
        }
      }
      const foot = o.base + (k.y - o.base) * Math.max(0, 1 - (end - k.x) / k.w) ** 1.12;
      pts.push([k.x + k.w * 0.3, o.base - 0.1], [end - (foot - o.base) * 0.5, o.base - 0.1], [end, foot], [end, k.y + 0.05]);
      s.fill(poly(pts.filter(([px]) => px <= end + 0.001)), 0.2);
      // Loose ridges on the lit side.
      for (let j = 0; j < 3; j++) {
        const y0 = k.y - fall * (0.3 + 0.2 * j);
        const x0 = k.x - k.w * (0.16 + 0.18 * j);
        s.fill(poly([[x0, y0], [x0 + k.w * 0.05, y0 - fall * 0.16], [x0 - k.w * 0.03, y0 - fall * 0.34], [x0 - k.w * 0.055, y0 - fall * 0.2]]), 0.3);
      }
    }
    if (o.snow !== undefined) {
      const z = noise1((o.seed ?? 3) * 21.3);
      const cap: Pt[] = line.map(([x, y]) => [x, y + 0.02]);
      const low: Pt[] = [];
      for (let i = N; i >= 0; i--) {
        const x = line[i][0];
        const zig = Math.abs(((x * 26) % 2) - 1);
        low.push([x, Math.min(line[i][1] + 0.02, o.snow + (z(x * 12) - 0.5) * 0.06 + zig * 0.045 - (line[i][1] - o.snow) * 0.34)]);
      }
      s.fill(poly([...cap, ...low]), 1);
      // Shade the snow's right-hand faces too.
      for (const k of list) {
        if (k.y < o.snow) continue;
        const d = (k.y - o.snow) * 1.15;
        s.inside(poly([...cap, ...low]), () => s.fill(poly([[k.x, k.y + 0.05], [k.x + k.w * 0.04, k.y - d * 0.3], [k.x - k.w * 0.01, k.y - d * 0.55], [k.x + k.w * 0.09, k.y - d * 0.95], [k.x + k.w * 0.7, k.y - d], [k.x + k.w * 0.6, k.y + 0.05]]), 0.72));
      }
    }
  });
  return line;
}

/** A round hill planted in rows, like tea or coffee. */
export function rows(s: Sheet, cx: number, cy: number, rx: number, ry: number, o: { n?: number; tilt?: number; tone?: number } = {}) {
  const shape = path((p) => p.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2));
  const t = o.tone ?? 0.5;
  s.fill(shape, t);
  s.inside(shape, () => {
    const n = o.n ?? 11;
    const tilt = o.tilt ?? 0;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      const e = path((p) => p.ellipse(cx + tilt * rx * u, cy - ry * 0.06 * u, rx * (1 - u * 0.98), ry * (1 - u * 0.94), 0, 0, Math.PI));
      s.line(e, ry * 0.034 * (1.1 - u * 0.5), t - 0.3);
      const hi = path((p) => p.ellipse(cx + tilt * rx * u, cy - ry * 0.06 * u + ry * 0.026, rx * (1 - u * 0.98), ry * (1 - u * 0.94), 0, 0, Math.PI));
      s.line(hi, ry * 0.014, t + 0.24);
    }
  });
}

/** A pale road or path winding up a hill. */
export function road(s: Sheet, pts: Pt[], w0: number, w1: number, tone = 1) {
  const n = 60;
  const sm = path((p) => curve(p, pts));
  void sm;
  const at = (t: number): Pt => {
    const f = t * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    const u = f - i;
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const d = pts[Math.min(pts.length - 1, i + 2)];
    const q = (p0: number, p1: number, p2: number, p3: number) => 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
    return [q(a[0], b[0], c[0], d[0]), q(a[1], b[1], c[1], d[1])];
  };
  const L: Pt[] = [];
  const Rr: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = at(t);
    const w = mix(w0, w1, t) / 2;
    L.push([x - w, y]);
    Rr.unshift([x + w, y]);
  }
  s.fill(poly([...L, ...Rr]), tone);
}

/** Rounded rocks piled up, as at Hampi or the Deccan. */
export function boulders(s: Sheet, x: number, y: number, size: number, n = 5, tone = 0.5) {
  const spots: [number, number, number][] = [
    [0, 0, 1],
    [-0.95, -0.05, 0.72],
    [0.98, -0.02, 0.8],
    [-0.3, 0.92, 0.62],
    [0.52, 0.98, 0.5],
    [-1.7, -0.1, 0.5],
    [1.75, -0.12, 0.46],
  ];
  spots.slice(0, n).forEach(([dx, dy, r]) => {
    const R = size * r;
    const cx = x + dx * size;
    const cy = y + dy * size + R * 0.62;
    const pts: Pt[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const k = 1 + (s.r() - 0.5) * 0.16;
      pts.push([cx + Math.cos(a) * R * 1.08 * k, cy + Math.sin(a) * R * 0.78 * k]);
    }
    s.fill(blob(pts), tone);
    s.inside(blob(pts), () => {
      s.fill(oval(cx + R * 0.45, cy - R * 0.5, R * 1.1, R * 0.8), tone - 0.28);
      s.fill(oval(cx - R * 0.35, cy + R * 0.52, R * 0.62, R * 0.22, -0.2), tone + 0.3);
    });
    s.cutLine(blob(pts), size * 0.018);
  });
}

// ---------- plants ----------
export function pine(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    s.fill(poly([[-0.028, -0.05], [0.028, -0.05], [0.016, 0.24], [-0.016, 0.24]]), tone - 0.25);
    const T = 5;
    const p = path((q) => {
      const R: Pt[] = [];
      for (let i = 0; i < T; i++) {
        const yo = 0.84 - i * 0.165;
        const w = 0.085 + i * 0.047;
        R.push([w, yo], [w * 0.42, yo + 0.035]);
      }
      q.moveTo(0, 1);
      let px = 0;
      let py = 1;
      for (let i = 0; i < R.length; i += 2) {
        const [ox, oy] = R[i];
        q.quadraticCurveTo(mix(px, ox, 0.28), mix(py, oy, 0.72), ox, oy);
        [px, py] = R[i + 1];
        if (i < R.length - 2) q.lineTo(px, py);
      }
      q.lineTo(-R[R.length - 2][0], R[R.length - 2][1]);
      for (let i = R.length - 2; i >= 0; i -= 2) {
        const [ox, oy] = R[i];
        const inner: Pt = i ? R[i - 1] : [0, 1];
        if (i < R.length - 2) q.lineTo(-ox, oy);
        q.quadraticCurveTo(-mix(inner[0], ox, 0.28), mix(inner[1], oy, 0.72), -inner[0], inner[1]);
      }
      q.closePath();
    });
    s.fill(p, tone);
    s.inside(p, () => s.fill(poly([[0.012, 1], [0.5, 1], [0.5, 0], [0.03, 0], [0.05, 0.3], [0.01, 0.5], [0.04, 0.7]]), tone - 0.22));
  });
}

/** A coconut palm: x, y is the foot; lean tips the crown sideways. */
export function palm(s: Sheet, x: number, y: number, h: number, lean = 0.12, tone = 0.5, n = 9) {
  const cx = x + lean * h;
  const cy = y + h * 0.8;
  const w = h * 0.026;
  const bend = lean * h * 0.18;
  const trunk = path((p) => {
    p.moveTo(x - w * 1.35, y - 0.05);
    p.bezierCurveTo(x - w * 0.8, y + h * 0.3, cx - w * 0.7 - bend, y + h * 0.55, cx - w * 0.5, cy);
    p.lineTo(cx + w * 0.5, cy);
    p.bezierCurveTo(cx + w * 0.7 - bend, y + h * 0.55, x + w * 0.9, y + h * 0.3, x + w * 1.35, y - 0.05);
    p.closePath();
  });
  s.fill(trunk, tone);
  s.inside(trunk, () => {
    for (let i = 0; i < 20; i++) {
      const yy = y + (h * 0.8 * i) / 20;
      s.line(poly([[x - h, yy], [x + h, yy + h * 0.004]], false), h * 0.0045, tone - 0.26);
    }
  });
  for (let k = 0; k < n; k++) {
    const u = k / (n - 1);
    const a = mix(-0.42, Math.PI + 0.42, u) + (s.r() - 0.5) * 0.12;
    const up = Math.sin(a);
    const L = h * 0.4 * (0.88 + s.r() * 0.22) * (0.86 + 0.18 * Math.abs(Math.cos(a)));
    const p1: Pt = [cx + Math.cos(a) * L * 0.52, cy + Math.max(0.12, up * 0.62 + 0.2) * L * 0.62];
    const p2: Pt = [cx + Math.cos(a) * L * 1.02, cy + (up * 0.52 - 0.42) * L * 0.84];
    const B = (t: number): Pt => [(1 - t) ** 2 * cx + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * cy + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
    s.line(
      path((p) => {
        p.moveTo(cx, cy);
        p.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]);
      }),
      h * 0.008,
      tone,
    );
    const m = 17;
    for (let i = 2; i <= m; i++) {
      const t = i / m;
      const [ax, ay] = B(t);
      const [bx, by] = B(Math.min(1, t + 0.02));
      const th = Math.atan2(by - ay, bx - ax);
      const len = L * 0.25 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) * (0.9 + s.r() * 0.2);
      const spread = mix(1.15, 0.45, t);
      for (const side of [-1, 1]) {
        const g = th + side * spread;
        // Leaflets hang a little.
        s.fill(leaf(ax, ay, ax + Math.cos(g) * len, ay + Math.sin(g) * len - len * 0.2, len * 0.085), tone + (side > 0 ? 0.1 : -0.1));
      }
    }
  }
  for (const [dx, dy] of [
    [-0.02, -0.02],
    [0.018, -0.024],
    [0, -0.04],
  ])
    s.fill(circle(cx + dx * h, cy + dy * h, h * 0.017), tone - 0.22);
}

/** The Sanjhi tree: bare branches with every leaf cut on its own. */
export function leafTree(s: Sheet, x: number, y: number, h: number, o: { tone?: number; spread?: number; leaf?: number; depth?: number } = {}) {
  const tone = o.tone ?? 0.5;
  const LS = (o.leaf ?? 0.075) * h;
  const spots: Pt[] = [];
  const grow = (x0: number, y0: number, a: number, len: number, w: number, d: number) => {
    const bend = (s.r() - 0.5) * 0.4;
    const mx = x0 + Math.cos(a + bend) * len * 0.5;
    const my = y0 + Math.sin(a + bend) * len * 0.5;
    const x1 = x0 + Math.cos(a) * len;
    const y1 = y0 + Math.sin(a) * len;
    s.fill(
      path((p) => {
        const nx = -Math.sin(a) * w;
        const ny = Math.cos(a) * w;
        p.moveTo(x0 + nx, y0 + ny);
        p.quadraticCurveTo(mx + nx * 0.8, my + ny * 0.8, x1 + nx * 0.62, y1 + ny * 0.62);
        p.lineTo(x1 - nx * 0.62, y1 - ny * 0.62);
        p.quadraticCurveTo(mx - nx * 0.8, my - ny * 0.8, x0 - nx, y0 - ny);
        p.closePath();
      }),
      tone,
    );
    if (d <= 1) spots.push([mx, my]);
    if (d === 0) {
      spots.push([x1, y1]);
      return;
    }
    const kids = d > 1 ? 3 : 2;
    for (let i = 0; i < kids; i++) {
      const sp = (o.spread ?? 1.05) * (i / (kids - 1) - 0.5) * 1.5;
      grow(x1, y1, a + sp + (s.r() - 0.5) * 0.22, len * (0.66 + s.r() * 0.14), w * 0.6, d - 1);
    }
  };
  grow(x, y - 0.02, Math.PI / 2 + (s.r() - 0.5) * 0.08, h * 0.36, h * 0.026, o.depth ?? 3);
  for (const [px, py] of spots) {
    const n = 7;
    const off = s.r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const d0 = LS * 0.18;
      const L = LS * (0.85 + s.r() * 0.35);
      const ax = px + Math.cos(a) * d0;
      const ay = py + Math.sin(a) * d0;
      s.fill(leaf(ax, ay, ax + Math.cos(a) * L, ay + Math.sin(a) * L, L * 0.2), tone + (s.r() - 0.5) * 0.5);
    }
  }
}

/** Round, clipped tree for avenues and parks, with leaf-shaped holes. */
export function bush(s: Sheet, x: number, y: number, r: number, tone = 0.5, trunk = true) {
  const pts: Pt[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + (s.r() - 0.5) * 0.14;
    pts.push([x + Math.cos(a) * r * k, y + r * 1.25 + Math.sin(a) * r * 0.86 * k]);
  }
  if (trunk) s.fill(rect(x - r * 0.08, y - 0.02, r * 0.16, r * 0.8), tone - 0.25);
  s.fill(blob(pts), tone);
  s.inside(blob(pts), () => {
    s.fill(oval(x + r * 0.5, y + r * 0.72, r * 0.95, r * 0.75), tone - 0.18);
    for (let i = 0; i < 12; i++) {
      const a = s.r() * 6.28;
      const d = Math.sqrt(s.r()) * r * 0.74;
      const lx = x + Math.cos(a) * d;
      const ly = y + r * 1.25 + Math.sin(a) * d * 0.86;
      s.fill(leaf(lx - r * 0.08, ly - r * 0.05, lx + r * 0.1, ly + r * 0.09, r * 0.045), tone + 0.28);
    }
  });
}

/** One big leaf for the front of the picture, split along its edge like a banana leaf. */
export function bigLeaf(s: Sheet, x: number, y: number, len: number, a: number, o: { bend?: number; w?: number; tone?: number; splits?: number } = {}) {
  const bend = o.bend ?? 0.5;
  const W = (o.w ?? 0.2) * len;
  const tone = o.tone ?? 0.5;
  const N = 26;
  const spine: Pt[] = [];
  let px = x;
  let py = y;
  let th = a;
  for (let i = 0; i <= N; i++) {
    spine.push([px, py]);
    th -= (bend / N) * 1.2;
    px += (Math.cos(th) * len) / N;
    py += (Math.sin(th) * len) / N;
  }
  const L: Pt[] = [];
  const Rr: Pt[] = [];
  const off = (i: number, side: number): Pt => {
    const [ax, ay] = spine[Math.max(0, i - 1)];
    const [bx, by] = spine[Math.min(N, i + 1)];
    const d = Math.hypot(bx - ax, by - ay) || 1;
    const t = i / N;
    const w = W * Math.sin(Math.PI * Math.min(1, t ** 0.72)) ** 0.8;
    return [spine[i][0] + (-(by - ay) / d) * w * side, spine[i][1] + ((bx - ax) / d) * w * side];
  };
  for (let i = 0; i <= N; i++) {
    L.push(off(i, 1));
    Rr.unshift(off(i, -1));
  }
  const shape = blob([...L.filter((_, i) => i % 2 === 0), ...Rr.filter((_, i) => i % 2 === 0)]);
  s.fill(shape, tone);
  s.inside(shape, () => {
    s.fill(poly([...spine, ...Rr]), tone - 0.2);
    for (let i = 2; i < N - 1; i += 1) {
      for (const side of [1, -1]) {
        const [ex, ey] = off(Math.min(N, i + 2), side * 1.05);
        s.line(poly([spine[i], [ex, ey]], false), len * 0.0035, tone + (side > 0 ? 0.22 : 0.02));
      }
    }
  });
  const cuts = o.splits ?? 5;
  for (let k = 0; k < cuts; k++) {
    const i = Math.floor(mix(5, N - 4, (k + s.r() * 0.7) / cuts));
    const side = s.r() > 0.5 ? 1 : -1;
    const [ex, ey] = off(Math.min(N, i + 2), side * 1.2);
    const [mx, my] = off(i, side * 0.16);
    s.cut(leaf(ex, ey, mx, my, len * 0.009, 0.1));
  }
  s.cutLine(
    path((p) => curve(p, spine.filter((_, i) => i % 3 === 0 && i < N))),
    len * 0.006,
  );
}

/** Grass and reeds along a line. */
export function grass(s: Sheet, x0: number, x1: number, at: Shape, h: number, n: number, tone = 0.5) {
  for (let i = 0; i < n; i++) {
    const x = mix(x0, x1, (i + s.r()) / n);
    const y = at(x) - 0.006;
    const k = h * (0.55 + s.r() * 0.65);
    const l = (s.r() - 0.5) * k * 0.9;
    s.fill(leaf(x, y, x + l, y + k, k * 0.055, 0.3), tone + (s.r() - 0.5) * 0.3);
  }
}

// ---------- sky ----------
/** A flat-bottomed paper cloud, w wide. */
export function cloud(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  const n = 4 + Math.floor(s.r() * 2);
  const p = path((q) => {
    q.moveTo(x - w / 2, y);
    let px = x - w / 2;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const seg = (w / n) * (0.8 + s.r() * 0.4);
      const h = w * (0.1 + 0.17 * Math.sin(Math.PI * u)) * (0.85 + s.r() * 0.3);
      const nx = i === n - 1 ? x + w / 2 : Math.min(x + w / 2, px + seg);
      q.bezierCurveTo(px - seg * 0.12, y + h, nx + seg * 0.12, y + h * 1.05, nx, i === n - 1 ? y : y + h * 0.42);
      px = nx;
    }
    q.closePath();
  });
  s.fill(p, tone);
}
export function bird(s: Sheet, x: number, y: number, w: number, lift = 0.35, tone = 0.5) {
  s.fill(
    path((p) => {
      p.moveTo(x - w / 2, y + w * lift);
      p.quadraticCurveTo(x - w * 0.2, y + w * (lift + 0.12), x, y);
      p.quadraticCurveTo(x + w * 0.2, y + w * (lift + 0.12), x + w / 2, y + w * lift);
      p.quadraticCurveTo(x + w * 0.2, y + w * lift * 0.72, x, y - w * 0.09);
      p.quadraticCurveTo(x - w * 0.2, y + w * lift * 0.72, x - w / 2, y + w * lift);
      p.closePath();
    }),
    tone,
  );
}
export function kite(s: Sheet, x: number, y: number, w: number, tail: Pt, tone = 0.8) {
  s.line(
    path((p) => {
      p.moveTo(x, y - w * 0.5);
      p.quadraticCurveTo(mix(x, tail[0], 0.3), mix(y, tail[1], 0.75), tail[0], tail[1]);
    }),
    0.0016,
    tone,
  );
  s.at(x, y, w, () => {
    s.fill(poly([[0, 0.6], [0.5, 0.06], [0, -0.5], [-0.5, 0.06]]), tone);
    s.fill(poly([[0, 0.6], [0.5, 0.06], [0, -0.5]]), tone - 0.35);
    s.fill(poly([[0, -0.46], [0.14, -0.74], [-0.14, -0.74]]), tone);
  }, w, 0.25);
}

// ---------- people ----------
/** A tapering shape along a curved line, for arms, legs and anything that bends. */
export function tube(pts: Pt[], ws: number[]): Path2D {
  const n = 5 * (pts.length - 1);
  const at = (t: number): Pt => {
    const f = t * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(f));
    const u = f - i;
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const d = pts[Math.min(pts.length - 1, i + 2)];
    const q = (p0: number, p1: number, p2: number, p3: number) => 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
    return [q(a[0], b[0], c[0], d[0]), q(a[1], b[1], c[1], d[1])];
  };
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = at(t);
    const [x0, y0] = at(Math.max(0, t - 0.02));
    const [x1, y1] = at(Math.min(1, t + 0.02));
    const d = Math.hypot(x1 - x0, y1 - y0) || 1;
    const f = t * (ws.length - 1);
    const k = Math.min(ws.length - 2, Math.floor(f));
    const w = mix(ws[k], ws[k + 1], f - k);
    L.push([x - ((y1 - y0) / d) * w, y + ((x1 - x0) / d) * w]);
    R.unshift([x + ((y1 - y0) / d) * w, y - ((x1 - x0) / d) * w]);
  }
  return blob([...L, ...R]);
}

export type Pose = 'pack' | 'hat' | 'point' | 'sari' | 'photo' | 'plait' | 'kid';
// Tones on the people's paper: navy cloth, ink cloth, brown skin, amber things.
const INK = 0.42;
const NAVY = 0.12;
const SKIN = 0.73;
const AMBER = 0.97;

/** A small paper person looking into the picture, h tall. */
export function person(s: Sheet, x: number, y: number, h: number, pose: Pose = 'pack', flip = 1) {
  s.at(x, y, h * flip, () => {
    const t = (pts: Pt[], ws: number[], tone: number) => s.fill(tube(pts, ws), tone);
    const shoe = (cx: number, tone = NAVY) => s.fill(path((p) => {
      p.moveTo(cx - 0.034, 0);
      p.quadraticCurveTo(cx - 0.036, 0.04, cx, 0.042);
      p.quadraticCurveTo(cx + 0.036, 0.04, cx + 0.034, 0);
      p.closePath();
    }), tone);
    const legs = (cloth: number, bare = false) => {
      t([[-0.045, 0.5], [-0.056, 0.27], [-0.064, 0.03]], [0.05, 0.041, 0.024], bare ? SKIN : cloth);
      t([[0.045, 0.5], [0.07, 0.27], [0.086, 0.03]], [0.05, 0.041, 0.024], bare ? SKIN : cloth);
      if (bare) {
        t([[-0.045, 0.5], [-0.054, 0.3]], [0.05, 0.056], cloth);
        t([[0.045, 0.5], [0.066, 0.3]], [0.05, 0.056], cloth);
      }
      shoe(-0.066);
      shoe(0.088);
    };
    const torso = (tone: number, w = 1) => s.fill(path((p) => {
      p.moveTo(-0.1 * w, 0.46);
      p.bezierCurveTo(-0.092 * w, 0.58, -0.118 * w, 0.68, -0.132 * w, 0.76);
      p.bezierCurveTo(-0.13 * w, 0.815, -0.07 * w, 0.828, -0.03, 0.842);
      p.lineTo(0.03, 0.842);
      p.bezierCurveTo(0.07 * w, 0.828, 0.13 * w, 0.815, 0.132 * w, 0.76);
      p.bezierCurveTo(0.118 * w, 0.68, 0.092 * w, 0.58, 0.1 * w, 0.46);
      p.closePath();
    }), tone);
    const head = (hair: 'short' | 'bun' | 'long' | 'cap') => {
      s.fill(rect(-0.026, 0.815, 0.052, 0.075), SKIN);
      s.fill(oval(-0.058, 0.915, 0.014, 0.02), SKIN);
      s.fill(oval(0.058, 0.915, 0.014, 0.02), SKIN);
      s.fill(oval(0, 0.925, 0.056, 0.068), hair === 'cap' ? SKIN : NAVY);
      if (hair === 'short') s.fill(path((p) => {
        p.moveTo(-0.058, 0.915);
        p.bezierCurveTo(-0.072, 1.0, -0.03, 1.012, 0.004, 1.004);
        p.bezierCurveTo(0.05, 1.012, 0.072, 0.985, 0.058, 0.915);
        p.quadraticCurveTo(0.04, 0.872, 0, 0.87);
        p.quadraticCurveTo(-0.04, 0.872, -0.058, 0.915);
        p.closePath();
      }), NAVY);
      if (hair === 'bun') {
        s.fill(circle(0, 0.892, 0.042), NAVY);
        for (let i = 0; i < 6; i++) s.fill(circle(Math.cos(Math.PI * (1.08 + i * 0.168)) * 0.045, 0.894 + Math.sin(Math.PI * (1.08 + i * 0.168)) * 0.043, 0.0125), AMBER);
      }
      if (hair === 'long') s.fill(path((p) => {
        p.moveTo(-0.056, 0.95);
        p.bezierCurveTo(-0.09, 0.86, -0.086, 0.74, -0.062, 0.68);
        p.quadraticCurveTo(-0.01, 0.65, 0.056, 0.69);
        p.bezierCurveTo(0.09, 0.76, 0.084, 0.87, 0.056, 0.95);
        p.closePath();
      }), NAVY);
      if (hair === 'cap') {
        s.fill(path((p) => {
          p.moveTo(-0.06, 0.93);
          p.bezierCurveTo(-0.064, 1.01, 0.064, 1.01, 0.06, 0.93);
          p.closePath();
        }), AMBER);
        s.fill(path((p) => {
          p.moveTo(-0.056, 0.93);
          p.quadraticCurveTo(-0.05, 0.872, 0, 0.868);
          p.quadraticCurveTo(0.05, 0.872, 0.056, 0.93);
          p.closePath();
        }), NAVY);
        s.fill(oval(0.07, 0.938, 0.04, 0.009, -0.1), AMBER);
      }
    };

    if (pose === 'pack') {
      // A backpacker, hands on the straps.
      legs(INK, true);
      torso(0.26);
      t([[0.112, 0.785], [0.185, 0.68], [0.15, 0.6]], [0.034, 0.03, 0.024], 0.26);
      t([[-0.112, 0.785], [-0.185, 0.68], [-0.15, 0.6]], [0.034, 0.03, 0.024], 0.26);
      t([[0.172, 0.64], [0.142, 0.59], [0.098, 0.63]], [0.024, 0.022, 0.02], SKIN);
      t([[-0.172, 0.64], [-0.142, 0.59], [-0.098, 0.63]], [0.024, 0.022, 0.02], SKIN);
      head('short');
      const b = path((p) => {
        p.moveTo(-0.086, 0.45);
        p.bezierCurveTo(-0.118, 0.56, -0.112, 0.74, -0.078, 0.812);
        p.quadraticCurveTo(0, 0.85, 0.078, 0.812);
        p.bezierCurveTo(0.112, 0.74, 0.118, 0.56, 0.086, 0.45);
        p.quadraticCurveTo(0, 0.425, -0.086, 0.45);
        p.closePath();
      });
      s.fill(b, 0.9);
      s.inside(b, () => {
        s.fill(rect(-0.2, 0.68, 0.4, 0.16), 1);
        s.fill(rect(-0.2, 0.668, 0.4, 0.012), 0.62);
        for (const k of [-0.05, 0.05]) s.fill(rect(k - 0.007, 0.4, 0.014, 0.45), 0.6);
        s.fill(rect(-0.062, 0.48, 0.124, 0.09), 0.78);
      });
      t([[-0.105, 0.852], [0, 0.858], [0.105, 0.852]], [0.026, 0.028, 0.026], 0.66);
      return;
    }
    if (pose === 'hat') {
      // A long dress cut with leaves, one hand holding the hat.
      t([[-0.03, 0.2], [-0.034, 0.03]], [0.024, 0.018], SKIN);
      t([[0.04, 0.2], [0.046, 0.03]], [0.024, 0.018], SKIN);
      shoe(-0.036);
      shoe(0.048);
      const d = path((p) => {
        p.moveTo(-0.03, 0.84);
        p.bezierCurveTo(-0.1, 0.83, -0.118, 0.78, -0.1, 0.7);
        p.bezierCurveTo(-0.07, 0.6, -0.076, 0.56, -0.1, 0.44);
        p.quadraticCurveTo(-0.15, 0.26, -0.185, 0.14);
        p.quadraticCurveTo(-0.05, 0.1, 0.02, 0.13);
        p.quadraticCurveTo(0.12, 0.16, 0.215, 0.12);
        p.quadraticCurveTo(0.15, 0.27, 0.1, 0.44);
        p.bezierCurveTo(0.076, 0.56, 0.07, 0.6, 0.1, 0.7);
        p.bezierCurveTo(0.118, 0.78, 0.1, 0.83, 0.03, 0.84);
        p.closePath();
      });
      s.fill(d, INK);
      s.inside(d, () => {
        for (let r = 0; r < 4; r++) for (let i = -3; i <= 3; i++) {
          const yy = 0.18 + r * 0.075;
          const xx = (i + (r % 2) * 0.5) * (0.062 - r * 0.007);
          s.fill(leaf(xx - 0.012, yy, xx + 0.012, yy + 0.034, 0.008), AMBER);
        }
        s.fill(rect(-0.2, 0.555, 0.4, 0.02), AMBER);
      });
      t([[-0.095, 0.79], [-0.14, 0.66], [-0.125, 0.52]], [0.028, 0.023, 0.018], SKIN);
      head('long');
      t([[0.095, 0.79], [0.19, 0.86], [0.125, 0.965]], [0.028, 0.024, 0.018], SKIN);
      s.fill(oval(0, 0.962, 0.15, 0.03, 0.05), AMBER);
      s.fill(path((p) => {
        p.moveTo(-0.066, 0.965);
        p.bezierCurveTo(-0.064, 1.055, 0.064, 1.055, 0.066, 0.965);
        p.closePath();
      }), AMBER);
      s.fill(poly([[-0.067, 0.965], [0.067, 0.965], [0.064, 0.99], [-0.064, 0.99]]), NAVY);
      return;
    }
    if (pose === 'point') {
      // Pointing the way, a bag across the back.
      legs(NAVY);
      torso(0.36, 1.02);
      t([[-0.115, 0.785], [-0.16, 0.65], [-0.115, 0.52]], [0.034, 0.028, 0.024], 0.36);
      t([[0.1, 0.785], [0.2, 0.83], [0.27, 0.865]], [0.034, 0.028, 0.024], 0.36);
      t([[0.262, 0.862], [0.34, 0.905], [0.4, 0.93]], [0.022, 0.018, 0.012], SKIN);
      head('cap');
      s.line(poly([[-0.1, 0.8], [0.085, 0.54]], false), 0.017, 0.62);
      s.fill(path((p) => {
        p.moveTo(0.03, 0.56);
        p.lineTo(0.15, 0.52);
        p.quadraticCurveTo(0.17, 0.44, 0.13, 0.4);
        p.lineTo(0.02, 0.43);
        p.quadraticCurveTo(0.0, 0.5, 0.03, 0.56);
        p.closePath();
      }), AMBER);
      return;
    }
    if (pose === 'sari') {
      const d = path((p) => {
        p.moveTo(-0.028, 0.84);
        p.bezierCurveTo(-0.1, 0.83, -0.115, 0.77, -0.092, 0.68);
        p.bezierCurveTo(-0.075, 0.6, -0.086, 0.52, -0.112, 0.4);
        p.quadraticCurveTo(-0.13, 0.18, -0.13, 0);
        p.quadraticCurveTo(0, -0.012, 0.16, 0);
        p.quadraticCurveTo(0.135, 0.2, 0.106, 0.42);
        p.bezierCurveTo(0.085, 0.54, 0.075, 0.6, 0.092, 0.68);
        p.bezierCurveTo(0.115, 0.77, 0.1, 0.83, 0.028, 0.84);
        p.closePath();
      });
      t([[0.095, 0.79], [0.15, 0.66], [0.13, 0.53]], [0.028, 0.023, 0.018], SKIN);
      s.fill(d, INK);
      s.inside(d, () => {
        s.fill(rect(-0.3, -0.02, 0.6, 0.05), AMBER);
        for (let i = 0; i < 9; i++) s.fill(rect(-0.14 + i * 0.036, 0.036, 0.014, 0.014), AMBER);
        for (let i = 0; i < 4; i++) s.line(path((p) => {
          p.moveTo(-0.02 + i * 0.03, 0.5);
          p.quadraticCurveTo(0.0 + i * 0.035, 0.25, -0.02 + i * 0.045, 0.03);
        }), 0.006, NAVY);
      });
      // The loose end, lifting in the wind.
      s.fill(path((p) => {
        p.moveTo(0.03, 0.835);
        p.bezierCurveTo(-0.06, 0.72, -0.12, 0.62, -0.23, 0.55);
        p.quadraticCurveTo(-0.27, 0.42, -0.24, 0.32);
        p.bezierCurveTo(-0.14, 0.4, -0.05, 0.46, 0.02, 0.56);
        p.bezierCurveTo(0.07, 0.66, 0.1, 0.76, 0.09, 0.81);
        p.closePath();
      }), 0.86);
      s.line(path((p) => {
        p.moveTo(-0.235, 0.52);
        p.quadraticCurveTo(-0.262, 0.42, -0.232, 0.335);
      }), 0.014, NAVY);
      s.line(path((p) => {
        p.moveTo(0.02, 0.8);
        p.bezierCurveTo(-0.05, 0.7, -0.12, 0.6, -0.225, 0.535);
      }), 0.008, 0.6);
      head('bun');
      return;
    }
    if (pose === 'photo') {
      // Taking the picture; the screen glows after dark.
      legs(0.22);
      torso(0.88, 0.96);
      s.fill(rect(-0.118, 0.955, 0.236, 0.108), NAVY);
      s.glow(rect(-0.106, 0.965, 0.212, 0.088), 1, 0.6);
      t([[0.1, 0.785], [0.2, 0.76], [0.165, 0.88]], [0.032, 0.026, 0.02], 0.88);
      t([[-0.1, 0.785], [-0.2, 0.76], [-0.165, 0.88]], [0.032, 0.026, 0.02], 0.88);
      t([[0.178, 0.84], [0.158, 0.92], [0.122, 0.985]], [0.021, 0.018, 0.017], SKIN);
      t([[-0.178, 0.84], [-0.158, 0.92], [-0.122, 0.985]], [0.021, 0.018, 0.017], SKIN);
      head('short');
      return;
    }
    if (pose === 'plait') {
      // A kurta, a long plait and a tote.
      t([[-0.036, 0.3], [-0.042, 0.03]], [0.036, 0.022], AMBER);
      t([[0.046, 0.3], [0.058, 0.03]], [0.036, 0.022], AMBER);
      shoe(-0.044);
      shoe(0.06);
      s.fill(path((p) => {
        p.moveTo(-0.028, 0.84);
        p.bezierCurveTo(-0.1, 0.83, -0.12, 0.78, -0.1, 0.68);
        p.bezierCurveTo(-0.082, 0.58, -0.1, 0.4, -0.125, 0.24);
        p.lineTo(-0.02, 0.22);
        p.lineTo(-0.008, 0.36);
        p.lineTo(0.012, 0.22);
        p.lineTo(0.13, 0.24);
        p.bezierCurveTo(0.1, 0.4, 0.082, 0.58, 0.1, 0.68);
        p.bezierCurveTo(0.12, 0.78, 0.1, 0.83, 0.028, 0.84);
        p.closePath();
      }), 0.3);
      t([[-0.1, 0.785], [-0.15, 0.66], [-0.13, 0.54]], [0.03, 0.026, 0.022], 0.3);
      t([[0.1, 0.785], [0.15, 0.66], [0.135, 0.52]], [0.03, 0.026, 0.022], 0.3);
      s.fill(circle(-0.13, 0.52, 0.02), SKIN);
      s.fill(circle(0.135, 0.5, 0.02), SKIN);
      head('short');
      t([[0.0, 0.9], [0.014, 0.76], [0.0, 0.6]], [0.026, 0.02, 0.012], NAVY);
      s.fill(circle(0, 0.598, 0.013), AMBER);
      s.line(poly([[-0.095, 0.82], [-0.165, 0.5]], false), 0.012, 0.62);
      s.fill(poly([[-0.225, 0.5], [-0.115, 0.5], [-0.125, 0.35], [-0.215, 0.35]]), 0.9);
      return;
    }
    // A child, drawn with bigger head and an arm up.
    t([[-0.05, 0.42], [-0.06, 0.04]], [0.06, 0.036], INK);
    t([[0.055, 0.42], [0.07, 0.04]], [0.06, 0.036], INK);
    shoe(-0.06);
    shoe(0.072);
    s.fill(path((p) => {
      p.moveTo(-0.12, 0.34);
      p.quadraticCurveTo(-0.11, 0.6, -0.12, 0.68);
      p.quadraticCurveTo(-0.08, 0.75, 0, 0.75);
      p.quadraticCurveTo(0.08, 0.75, 0.12, 0.68);
      p.quadraticCurveTo(0.11, 0.6, 0.12, 0.34);
      p.closePath();
    }), AMBER);
    t([[0.1, 0.69], [0.19, 0.78], [0.24, 0.92]], [0.035, 0.03, 0.024], SKIN);
    t([[-0.1, 0.69], [-0.17, 0.58], [-0.18, 0.46]], [0.035, 0.03, 0.024], SKIN);
    s.fill(oval(0, 0.86, 0.105, 0.115), NAVY);
  }, h);
}
/** The group: n people in a loose row around x, standing on the line `at`. */
export function group(s: Sheet, x: number, at: Shape, h: number, n: number) {
  const cast: Pose[] = ['pack', 'hat', 'point', 'plait', 'photo', 'sari', 'pack', 'plait'];
  const tall = [1, 0.94, 1.03, 0.92, 0.99, 0.9, 0.97, 0.95];
  const k = Math.max(1, Math.min(8, Math.round(n)));
  // Those who reach out to the side stand at that side.
  const order = k >= 3 ? [0, 1, 3, 4, 5, 6, 7, 2].filter((i) => i < k) : [0, 1].slice(0, k);
  const gap = h * 0.37;
  order.forEach((who, i) => {
    const px = x + (i - (k - 1) / 2) * gap + (s.r() - 0.5) * gap * 0.16;
    person(s, px, at(px) - 0.003, h * tall[who], cast[who], who % 3 === 1 ? -1 : 1);
  });
}

// ---------- things near people ----------
export function umbrella(s: Sheet, x: number, y: number, h: number, tone = 0.7, tilt = 0.15) {
  s.at(x, y, h, () => {
    s.fill(rect(-0.012, 0, 0.024, 0.9), tone - 0.3);
    const top = path((p) => {
      p.moveTo(-0.46, 0.7);
      p.quadraticCurveTo(-0.36, 1.02, 0, 1.04);
      p.quadraticCurveTo(0.36, 1.02, 0.46, 0.7);
      for (let i = 0; i < 6; i++) p.quadraticCurveTo(0.46 - (0.92 * (i + 0.5)) / 6, 0.77, 0.46 - (0.92 * (i + 1)) / 6, 0.7);
      p.closePath();
    });
    s.fill(top, tone);
    s.inside(top, () => {
      s.fill(poly([[0, 1.05], [0.1, 0.66], [0.27, 0.66]]), tone - 0.35);
      s.fill(poly([[0, 1.05], [-0.1, 0.66], [-0.27, 0.66]]), tone - 0.35);
      s.fill(poly([[0, 1.05], [0.42, 0.66], [0.6, 0.66]]), tone - 0.35);
    });
  }, h, tilt);
}
export function tent(s: Sheet, x: number, y: number, h: number, tone = 0.7) {
  s.at(x, y, h, () => {
    s.fill(poly([[-0.8, 0], [0.05, 1], [0.8, 0]]), tone);
    s.fill(poly([[0.05, 1], [0.8, 0], [0.3, 0]]), tone - 0.35);
    s.glow(poly([[-0.24, 0], [0.05, 0.62], [0.22, 0]]), 0.9);
  });
}
/** Prayer flags strung between two points. */
export function flags(s: Sheet, a: Pt, b: Pt, sag: number, size: number, n = 14) {
  const at = (t: number): Pt => [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t)];
  s.line(path((p) => curve(p, Array.from({ length: 13 }, (_, i) => at(i / 12)))), size * 0.09, 0.5);
  const tones = [0, 1, 0.5, 0.06, 0.78];
  for (let i = 0; i < n; i++) {
    const [x, y] = at((i + 0.5) / n);
    const k = size * (0.95 + s.r() * 0.1);
    s.fill(poly([[x - k * 0.42, y], [x + k * 0.42, y], [x + k * 0.46, y - k], [x - k * 0.38, y - k * 0.94]]), tones[i % 5]);
  }
}
export const archRow = (s: Sheet, x0: number, x1: number, y: number, h: number, n: number, light = false) => {
  const w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const p = arch(x0 + w * (i + 0.5), y, w * 0.62, h, 'round');
    if (light) s.glow(p);
    else s.cut(p);
  }
};
