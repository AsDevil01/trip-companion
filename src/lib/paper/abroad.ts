// Further away: gates, towers, islands and boats from the places people fly to, plus things that move.
import { finial } from './built';
import { tube } from './land';
import { arch, blob, circle, curve, dome, leaf, mix, oval, path, poly, type Pt, rect, type Sheet } from './sheet';

const box = (s: Sheet, x: number, y: number, w: number, h: number, tone: number) => s.fill(rect(x - w / 2, y, w, h), tone);
const lamp = (s: Sheet, x: number, y: number, r: number, order = 0.9) => s.glow(circle(x, y, r), order, 0.9);

// ---------- islands and water ----------
/** A limestone tower standing in the sea, green on top. h tall. */
export function karst(s: Sheet, x: number, y: number, h: number, w: number, tone = 0.5) {
  const L: Pt[] = [];
  const R: Pt[] = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const k = Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 4.2)) * (0.94 + s.r() * 0.12) * (u < 0.1 ? 0.9 : 1);
    L.push([x - w * 0.5 * k, y + h * u - 0.04]);
    R.unshift([x + w * 0.5 * k * (0.9 + s.r() * 0.16), y + h * u - 0.04]);
  }
  const p = blob([...L, [x, y + h * 1.01 - 0.04], ...R]);
  s.fill(p, tone + 0.18);
  s.inside(p, () => {
    s.fill(blob([[x + w * 0.1, y + h], [x + w * 0.16, y + h * 0.6], [x + w * 0.06, y + h * 0.3], [x + w * 0.14, y - 0.1], [x + w, y - 0.1], [x + w, y + h]]), tone - 0.14);
    // Streaks down the cliff.
    for (let i = 0; i < 9; i++) {
      const cx = x + w * s.rnd(-0.44, 0.44);
      const a = y + h * s.rnd(0.35, 0.72);
      s.fill(leaf(cx, a, cx + w * s.rnd(-0.03, 0.03), a - h * s.rnd(0.18, 0.4), w * 0.022), tone + s.rnd(-0.25, 0.42));
    }
    // Jungle on the crown and ledges.
    for (let i = 0; i < 34; i++) {
      const u = s.r();
      const cx = x + w * (s.r() - 0.5) * 0.96;
      const cy = u < 0.72 ? y + h * s.rnd(0.68, 1.02) : y + h * s.rnd(0.16, 0.7);
      s.fill(circle(cx, cy, w * s.rnd(0.05, 0.1)), tone - 0.36 + s.rnd(-0.06, 0.14));
    }
    s.fill(rect(x - w, y - 0.05, w * 2, 0.05 + h * 0.03), tone - 0.42);
  });
}
/** A thatched villa on stilts over the lagoon. w wide. */
export function villa(s: Sheet, x: number, y: number, w: number, tone = 0.55, steps = true) {
  s.at(x, y, w, () => {
    for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) s.fill(rect(k - 0.011, -0.16, 0.022, 0.24), tone - 0.34);
    s.fill(rect(-0.52, 0.07, 1.04, 0.03), tone + 0.34);
    s.fill(rect(-0.34, 0.1, 0.68, 0.2), tone + 0.1);
    for (let i = 0; i < 5; i++) s.glow(rect(-0.3 + i * 0.124, 0.115, 0.1, 0.165), 0.55 + s.r() * 0.45, 0.14);
    const p = path((q) => {
      q.moveTo(-0.52, 0.25);
      q.quadraticCurveTo(-0.22, 0.4, -0.06, 0.66);
      q.lineTo(0.06, 0.66);
      q.quadraticCurveTo(0.22, 0.4, 0.52, 0.25);
      for (let i = 0; i < 18; i++) {
        q.lineTo(0.52 - (1.04 * (i + 0.5)) / 18, 0.225);
        q.lineTo(0.52 - (1.04 * (i + 1)) / 18, 0.255);
      }
      q.closePath();
    });
    s.fill(p, tone + 0.24);
    s.inside(p, () => {
      for (let i = -10; i <= 10; i++) s.line(poly([[i * 0.007, 0.66], [i * 0.054, 0.2]], false), 0.006, tone - 0.02);
      s.fill(poly([[0.02, 0.7], [0.6, 0.7], [0.6, 0.1], [0.2, 0.1]]), tone + 0.02);
    });
    if (steps) {
      s.line(poly([[0.52, 0.075], [0.68, -0.14]], false), 0.014, tone - 0.2);
      for (let i = 0; i < 6; i++) s.fill(rect(0.5 + i * 0.026, 0.066 - i * 0.034, 0.045, 0.012), tone + 0.34);
    }
    s.fill(rect(-0.5, 0.1, 0.008, 0.06), tone);
    s.fill(rect(-0.52, 0.155, 0.17, 0.009), tone + 0.2);
  });
}
/** A boardwalk joining the villas. */
export function boardwalk(s: Sheet, x0: number, x1: number, y: number, h: number, tone = 0.5) {
  const n = Math.round((x1 - x0) / 0.03);
  for (let i = 0; i <= n; i++) s.fill(rect(mix(x0, x1, i / n) - 0.0016, y - h, 0.0032, h), tone - 0.3);
  s.fill(rect(x0, y, x1 - x0, 0.006), tone + 0.36);
}
/** A junk with ribbed sails. w long. */
export function junk(s: Sheet, x: number, y: number, w: number, tone = 0.4) {
  s.at(x, y, w, () => {
    const sail = (cx: number, base: number, sw: number, sh: number, lean: number) => {
      const p = path((q) => {
        q.moveTo(cx - sw * 0.42, base);
        q.quadraticCurveTo(cx - sw * 0.6, base + sh * 0.6, cx - sw * 0.1 + lean, base + sh);
        q.quadraticCurveTo(cx + sw * 0.42 + lean, base + sh * 0.86, cx + sw * 0.52, base + sh * 0.1);
        q.closePath();
      });
      s.fill(rect(cx - 0.007, 0.05, 0.014, base + sh * 1.02), tone - 0.2);
      s.fill(p, 0.94);
      s.inside(p, () => {
        for (let i = 1; i < 7; i++) s.line(path((q) => {
          q.moveTo(cx - sw, base + (sh * i) / 7 - 0.03);
          q.quadraticCurveTo(cx, base + (sh * i) / 7 + 0.02, cx + sw, base + (sh * i) / 7 - 0.01);
        }), 0.009, 0.62);
        s.fill(poly([[cx + sw * 0.16, base - 0.1], [cx + sw, base - 0.1], [cx + sw, base + sh * 1.1], [cx + sw * 0.12 + lean, base + sh * 1.1]]), 0.76);
      });
    };
    sail(-0.3, 0.12, 0.26, 0.42, 0.02);
    sail(0.02, 0.12, 0.36, 0.66, 0.03);
    sail(0.33, 0.14, 0.2, 0.34, 0.02);
    const hull = path((p) => {
      p.moveTo(-0.52, 0.14);
      p.quadraticCurveTo(-0.38, 0.07, 0, 0.07);
      p.lineTo(0.3, 0.09);
      p.lineTo(0.34, 0.18);
      p.lineTo(0.5, 0.2);
      p.quadraticCurveTo(0.48, -0.02, 0.36, -0.06);
      p.lineTo(-0.32, -0.06);
      p.quadraticCurveTo(-0.46, 0.0, -0.52, 0.14);
      p.closePath();
    });
    s.fill(hull, tone);
    s.inside(hull, () => {
      s.fill(rect(-0.6, 0.03, 1.2, 0.012), tone + 0.5);
      for (let i = 0; i < 4; i++) s.glow(rect(0.0 + i * 0.075, -0.012, 0.04, 0.026), 0.6 + s.r() * 0.4, 0.2);
    });
    for (let i = 0; i < 4; i++) s.glow(circle(-0.4 + i * 0.27, 0.115, 0.013), 0.9, 0.95);
  });
}
/** A long-tail boat with ribbons on its prow. w long. */
export function longtail(s: Sheet, x: number, y: number, w: number, tone = 0.4) {
  s.at(x, y, w, () => {
    const hull = path((p) => {
      p.moveTo(-0.5, 0.07);
      p.lineTo(0.22, 0.05);
      p.quadraticCurveTo(0.42, 0.08, 0.56, 0.32);
      p.quadraticCurveTo(0.46, 0.0, 0.26, -0.05);
      p.lineTo(-0.44, -0.05);
      p.closePath();
    });
    s.fill(hull, tone);
    s.inside(hull, () => s.fill(rect(-0.6, 0.022, 1.2, 0.016), tone + 0.5));
    for (const k of [-0.3, -0.1, 0.1]) s.fill(rect(k, 0.05, 0.011, 0.15), tone);
    s.fill(path((p) => {
      p.moveTo(-0.38, 0.19);
      p.quadraticCurveTo(-0.1, 0.25, 0.18, 0.19);
      p.lineTo(0.17, 0.175);
      p.quadraticCurveTo(-0.1, 0.225, -0.37, 0.175);
      p.closePath();
    }), 0.96);
    s.fill(tube([[0.51, 0.26], [0.5, 0.18], [0.47, 0.13]], [0.02, 0.014, 0.008]), 0.96);
    s.fill(tube([[0.525, 0.27], [0.545, 0.18], [0.53, 0.1]], [0.016, 0.012, 0.005]), 0.75);
    s.fill(oval(-0.44, 0.13, 0.022, 0.05), tone - 0.2);
    s.fill(circle(-0.44, 0.2, 0.019), tone - 0.2);
  });
}
/** A lake boat with a curtained canopy. w long. */
export function shikaraBoat(s: Sheet, x: number, y: number, w: number, tone = 0.4) {
  s.at(x, y, w, () => {
    for (const k of [-0.22, 0.0, 0.2]) s.fill(rect(k - 0.007, 0.04, 0.014, 0.2), tone);
    s.fill(poly([[-0.24, 0.24], [0.22, 0.24], [0.18, 0.3], [-0.2, 0.3]]), 0.96);
    for (let i = 0; i < 10; i++) s.fill(poly([[-0.24 + i * 0.046, 0.245], [-0.194 + i * 0.046, 0.245], [-0.217 + i * 0.046, 0.2]]), i % 2 ? 0.7 : 0.96);
    s.fill(rect(-0.2, 0.07, 0.38, 0.045), 0.8);
    for (const k of [-0.1, 0.04]) {
      s.fill(oval(k, 0.13, 0.026, 0.045), tone - 0.1);
      s.fill(circle(k, 0.19, 0.021), tone - 0.1);
    }
    const hull = path((p) => {
      p.moveTo(-0.55, 0.13);
      p.quadraticCurveTo(-0.38, 0.05, -0.2, 0.05);
      p.lineTo(0.2, 0.05);
      p.quadraticCurveTo(0.38, 0.05, 0.55, 0.14);
      p.quadraticCurveTo(0.4, -0.04, 0.22, -0.045);
      p.lineTo(-0.22, -0.045);
      p.quadraticCurveTo(-0.4, -0.04, -0.55, 0.13);
      p.closePath();
    });
    s.fill(hull, tone);
    s.inside(hull, () => s.fill(rect(-0.6, 0.02, 1.2, 0.013), 0.96));
    s.fill(oval(0.38, 0.13, 0.024, 0.06), tone - 0.1);
    s.fill(circle(0.38, 0.21, 0.021), tone - 0.1);
    s.line(poly([[0.4, 0.17], [0.55, -0.07]], false), 0.011, tone);
    s.fill(leaf(0.52, -0.02, 0.58, -0.11, 0.018), tone);
  });
}
/** A round basket boat with two people in it. w wide. */
export function coracle(s: Sheet, x: number, y: number, w: number, tone = 0.4) {
  s.at(x, y, w, () => {
    for (const [k, h] of [[-0.18, 1], [0.12, 0.92]]) {
      s.fill(oval(k, 0.24 * h, 0.075, 0.15), tone - 0.15);
      s.fill(circle(k, 0.45 * h, 0.07), tone - 0.15);
    }
    s.line(poly([[-0.14, 0.34], [-0.46, -0.1]], false), 0.028, tone);
    const p = path((q) => {
      q.moveTo(-0.5, 0.16);
      q.quadraticCurveTo(0, 0.05, 0.5, 0.16);
      q.quadraticCurveTo(0.4, -0.12, 0, -0.13);
      q.quadraticCurveTo(-0.4, -0.12, -0.5, 0.16);
      q.closePath();
    });
    s.fill(p, tone + 0.14);
    s.inside(p, () => {
      for (let i = -9; i < 9; i++) {
        s.line(poly([[i * 0.09, -0.2], [i * 0.09 + 0.3, 0.2]], false), 0.014, tone - 0.16);
        s.line(poly([[i * 0.09 + 0.3, -0.2], [i * 0.09, 0.2]], false), 0.014, tone - 0.16);
      }
    });
    s.line(path((q) => {
      q.moveTo(-0.5, 0.16);
      q.quadraticCurveTo(0, 0.05, 0.5, 0.16);
    }), 0.034, tone + 0.45);
  });
}

// ---------- Asia ----------
/** Bali's split gate: two halves of one carved tower. h tall. */
export function splitGate(s: Sheet, x: number, y: number, h: number, tone = 0.45) {
  s.at(x, y, h, () => {
    for (let i = 0; i < 6; i++) box(s, 0, -0.02 + i * 0.02, 0.62 - i * 0.07, 0.021, tone + (i % 2 ? 0.3 : 0.12));
    for (const sd of [-1, 1]) {
      const g = 0.085;
      const steps: [number, number][] = [[0.42, 0.08], [0.42, 0.2], [0.35, 0.24], [0.36, 0.34], [0.29, 0.38], [0.3, 0.48], [0.235, 0.52], [0.24, 0.61], [0.18, 0.65], [0.185, 0.73], [0.13, 0.77], [0.13, 0.84], [0.075, 0.88], [0.045, 0.98]];
      const pts: Pt[] = [[g, 0.08]];
      for (const [w, yy] of steps) pts.push([g + w, yy]);
      pts.push([g, 1.0]);
      const p = poly(pts.map(([px, py]) => [px * sd, py] as Pt));
      s.fill(p, tone);
      s.inside(p, () => {
        s.fill(rect(sd > 0 ? g : -g - 0.035, 0, 0.035, 1), sd > 0 ? tone + 0.3 : tone - 0.26);
        for (const [w, yy] of steps.filter((_, i) => i % 2)) s.fill(rect(sd > 0 ? 0 : -g - w - 0.05, yy, g + w + 0.05, 0.016), tone + 0.36);
        for (let i = 0; i < 6; i++) {
          const yy = 0.12 + i * 0.13;
          const cx = sd * (g + 0.17 - i * 0.02);
          for (let k = 0; k < 5; k++) s.fill(leaf(cx, yy, cx + Math.cos(0.3 + k * 0.63) * 0.052, yy + Math.sin(0.3 + k * 0.63) * 0.052, 0.013), tone + 0.26);
        }
      });
      // Flame-like ears on every step.
      for (const [w, yy] of steps.filter((_, i) => i % 2 === 1)) s.fill(leaf(sd * (g + w - 0.015), yy - 0.005, sd * (g + w + 0.035), yy + 0.066, 0.017), tone + 0.12);
      s.fill(leaf(sd * (g + 0.03), 0.96, sd * (g + 0.02), 1.08, 0.016), tone + 0.2);
    }
  });
}
/** Bangkok's riverside spire. h tall. */
export function prang(s: Sheet, x: number, y: number, h: number, tone = 0.6) {
  s.at(x, y, h, () => {
    const one = (cx: number, k: number, t: number) => {
      const p = path((q) => {
        q.moveTo(cx - 0.2 * k, 0.2 * k);
        q.bezierCurveTo(cx - 0.12 * k, 0.34 * k, cx - 0.1 * k, 0.44 * k, cx - 0.088 * k, 0.56 * k);
        q.bezierCurveTo(cx - 0.09 * k, 0.72 * k, cx - 0.056 * k, 0.86 * k, cx, 0.9 * k);
        q.bezierCurveTo(cx + 0.056 * k, 0.86 * k, cx + 0.09 * k, 0.72 * k, cx + 0.088 * k, 0.56 * k);
        q.bezierCurveTo(cx + 0.1 * k, 0.44 * k, cx + 0.12 * k, 0.34 * k, cx + 0.2 * k, 0.2 * k);
        q.closePath();
      });
      for (let i = 0; i < 4; i++) {
        box(s, cx, i * 0.055 * k, (0.62 - i * 0.105) * k, 0.056 * k, t + (i % 2 ? 0.18 : 0));
        box(s, cx, (i + 1) * 0.055 * k - 0.008 * k, (0.65 - i * 0.105) * k, 0.01 * k, t + 0.4);
        for (let j = 0; j < 7 - i; j++) s.fill(arch(cx + (j - (6 - i) / 2) * 0.078 * k, i * 0.055 * k + 0.006 * k, 0.034 * k, 0.036 * k, 'round'), t - 0.26);
      }
      s.fill(p, t);
      s.inside(p, () => {
        for (let i = 0; i < 17; i++) s.fill(rect(cx - 0.3 * k, (0.24 + i * 0.04) * k, 0.6 * k, 0.012 * k), t + (i % 2 ? 0.34 : -0.22));
        s.fill(rect(cx + 0.03 * k, 0, 0.3 * k, k), t - 0.16);
        for (const d of [-0.05, 0]) s.line(path((q) => {
          q.moveTo(cx + d * 2.2 * k, 0.2 * k);
          q.quadraticCurveTo(cx + d * k, 0.5 * k, cx + d * 0.5 * k, 0.9 * k);
        }), 0.009 * k, t + 0.36);
      });
      s.glow(arch(cx, 0.24 * k, 0.05 * k, 0.09 * k, 'point'), 0.9, t - 0.4);
      s.fill(rect(cx - 0.005 * k, 0.88 * k, 0.01 * k, 0.13 * k), 1);
      for (const [d, yy] of [[0.024, 0.92], [0.018, 0.955]]) s.fill(poly([[cx - d * k, (yy + 0.02) * k], [cx - d * 0.5 * k, yy * k], [cx + d * 0.5 * k, yy * k], [cx + d * k, (yy + 0.02) * k]]), 1);
    };
    one(-0.36, 0.5, tone - 0.1);
    one(0.36, 0.5, tone - 0.1);
    one(0, 1, tone);
  });
}
/** Three towers with a deck like a ship across the top. w wide. */
export function skyDeck(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  s.at(x, y, w, () => {
    for (const k of [-0.33, 0, 0.33]) {
      s.fill(poly([[k - 0.115, 0], [k - 0.03, 0], [k + 0.02, 0.56], [k - 0.06, 0.56]]), tone + 0.08);
      s.fill(poly([[k + 0.115, 0], [k + 0.03, 0], [k - 0.02, 0.56], [k + 0.06, 0.56]]), tone - 0.12);
      for (let r = 0; r < 17; r++) {
        const u = r / 17;
        const a = mix(k - 0.105, k - 0.05, u);
        const b = mix(k + 0.105, k + 0.05, u);
        s.fill(rect(a, 0.02 + r * 0.031, b - a, 0.005), tone + 0.36);
        for (let i = 0; i < 6; i++) if (s.r() > 0.36) s.glow(rect(mix(a, b, (i + 0.15) / 6), 0.028 + r * 0.031, ((b - a) / 6) * 0.62, 0.014), 0.2 + s.r() * 0.78, tone - 0.3);
      }
    }
    s.fill(path((p) => {
      p.moveTo(-0.46, 0.605);
      p.quadraticCurveTo(-0.4, 0.55, -0.3, 0.55);
      p.lineTo(0.42, 0.55);
      p.quadraticCurveTo(0.53, 0.57, 0.58, 0.625);
      p.quadraticCurveTo(0.1, 0.6, -0.46, 0.605);
      p.closePath();
    }), tone + 0.3);
    for (let i = 0; i < 15; i++) s.fill(circle(-0.4 + i * 0.062, 0.612, 0.013 + 0.007 * s.r()), 0.1);
    for (let i = 0; i < 20; i++) lamp(s, -0.41 + i * 0.047, 0.578, 0.0045, 0.4 + s.r() * 0.6);
  });
}
/** A garden tower shaped like a tree. h tall. */
export function superTree(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    for (let i = -6; i <= 6; i++) {
      const u = i / 6;
      s.line(path((p) => {
        p.moveTo(u * 0.06, 0);
        p.bezierCurveTo(u * 0.05, 0.4, u * 0.05, 0.6, u * 0.12, 0.76);
        p.quadraticCurveTo(u * 0.24, 0.92, u * 0.42, 0.985);
      }), 0.013, tone + (i % 2 ? 0.2 : -0.1));
    }
    s.fill(path((p) => {
      p.moveTo(-0.07, -0.05);
      p.bezierCurveTo(-0.05, 0.4, -0.05, 0.55, -0.07, 0.66);
      p.lineTo(0.07, 0.66);
      p.bezierCurveTo(0.05, 0.55, 0.05, 0.4, 0.07, -0.05);
      p.closePath();
    }), tone - 0.2);
    for (let i = 0; i < 26; i++) s.fill(circle(s.rnd(-0.045, 0.045), s.rnd(0, 0.62), 0.012), tone + s.rnd(-0.2, 0.4));
    s.line(path((p) => p.ellipse(0, 0.985, 0.42, 0.035, 0, 0, Math.PI * 2)), 0.012, tone + 0.3);
    s.line(path((p) => p.ellipse(0, 0.9, 0.26, 0.022, 0, 0, Math.PI * 2)), 0.009, tone + 0.2);
    for (let i = 0; i < 13; i++) lamp(s, Math.cos((i / 13) * 6.28) * 0.41, 0.985 + Math.sin((i / 13) * 6.28) * 0.034, 0.011, 0.5 + s.r() * 0.5);
    for (let i = 0; i < 6; i++) lamp(s, (i % 2 ? 0.03 : -0.03), 0.12 + i * 0.09, 0.009, 0.4 + s.r() * 0.5);
  });
}
/** The tallest one: a stepped needle. h tall. */
export function needle(s: Sheet, x: number, y: number, h: number, tone = 0.6) {
  s.at(x, y, h, () => {
    const st: [number, number][] = [[0.13, 0.16], [0.112, 0.3], [0.094, 0.42], [0.076, 0.54], [0.058, 0.65], [0.04, 0.75], [0.024, 0.83]];
    let base = 0;
    for (const [i, [w, top]] of st.entries()) {
      const dx = (i % 2 ? 1 : -1) * 0.008;
      s.fill(rect(dx - w / 2, base, w, top - base + 0.02), tone);
      s.fill(rect(dx - w / 2, base, w * 0.24, top - base + 0.02), tone + 0.3);
      s.fill(rect(dx + w * 0.2, base, w * 0.3, top - base + 0.02), tone - 0.2);
      for (let r = 0; r < Math.round((top - base) / 0.018); r++) for (let k = 0; k < 4; k++) if (s.r() > 0.42) s.glow(rect(dx - w * 0.4 + k * w * 0.21, base + 0.006 + r * 0.018, w * 0.11, 0.008), 0.2 + s.r() * 0.75, tone - 0.3);
      base = top;
    }
    s.fill(poly([[-0.011, 0.83], [0.011, 0.83], [0.0018, 1], [-0.0018, 1]]), tone + 0.2);
    lamp(s, 0, 0.995, 0.007, 1);
  });
}
/** A hotel like a sail in the wind. h tall. */
export function sailTower(s: Sheet, x: number, y: number, h: number, tone = 0.75) {
  s.at(x, y, h, () => {
    const p = path((q) => {
      q.moveTo(-0.16, 0);
      q.lineTo(-0.16, 0.92);
      q.quadraticCurveTo(0.2, 0.7, 0.24, 0);
      q.closePath();
    });
    s.fill(p, tone);
    s.inside(p, () => {
      for (let i = 0; i < 11; i++) s.line(path((q) => {
        q.moveTo(-0.2, 0.06 + i * 0.078);
        q.quadraticCurveTo(0.05, 0.03 + i * 0.07, 0.3, 0.02 + i * 0.05);
      }), 0.01, tone - 0.26);
    });
    s.fill(rect(-0.175, 0, 0.024, 0.98), tone + 0.2);
    s.fill(poly([[-0.172, 0.96], [-0.154, 0.96], [-0.163, 1.1]]), tone + 0.2);
    s.fill(oval(-0.24, 0.84, 0.085, 0.014), tone - 0.1);
    lamp(s, -0.163, 1.08, 0.01, 1);
  });
}
/** Boudha-style stupa with painted eyes and strings of flags. w wide. */
export function stupa(s: Sheet, x: number, y: number, w: number, tone = 0.75) {
  s.at(x, y, w, () => {
    for (let i = 0; i < 3; i++) {
      box(s, 0, i * 0.055, 1.1 - i * 0.16, 0.056, tone - 0.1 - (i % 2) * 0.1);
      box(s, 0, (i + 1) * 0.055 - 0.007, 1.12 - i * 0.16, 0.01, tone + 0.24);
      for (let k = 0; k < 11 - i * 2; k++) s.glow(arch((k - (10 - i * 2) / 2) * 0.088, i * 0.055 + 0.008, 0.026, 0.03, 'round'), 0.4 + s.r() * 0.6, 0.16);
    }
    const d = path((p) => {
      p.moveTo(-0.33, 0.165);
      p.bezierCurveTo(-0.33, 0.35, -0.2, 0.47, 0, 0.47);
      p.bezierCurveTo(0.2, 0.47, 0.33, 0.35, 0.33, 0.165);
      p.closePath();
    });
    s.fill(d, tone + 0.18);
    s.inside(d, () => {
      s.fill(path((p) => {
        p.moveTo(0.1, 0.1);
        p.bezierCurveTo(0.2, 0.25, 0.16, 0.4, 0.02, 0.5);
        p.lineTo(0.5, 0.5);
        p.lineTo(0.5, 0.1);
        p.closePath();
      }), tone - 0.06);
      for (let i = 0; i < 5; i++) s.line(path((p) => {
        p.moveTo(-0.36 + i * 0.17, 0.33);
        p.quadraticCurveTo(-0.275 + i * 0.17, 0.27, -0.19 + i * 0.17, 0.33);
      }), 0.013, 0.42);
    });
    box(s, 0, 0.46, 0.2, 0.115, 0.42);
    box(s, 0, 0.57, 0.225, 0.016, 0.24);
    for (const sd of [-1, 1]) {
      s.fill(leaf(sd * 0.015, 0.53, sd * 0.09, 0.532, 0.016), 1);
      s.fill(circle(sd * 0.05, 0.529, 0.011), 0.02);
      s.line(path((p) => {
        p.moveTo(sd * 0.012, 0.548);
        p.quadraticCurveTo(sd * 0.05, 0.566, sd * 0.092, 0.548);
      }), 0.006, 0.02);
    }
    s.line(path((p) => {
      p.moveTo(0.004, 0.52);
      p.quadraticCurveTo(-0.014, 0.5, 0.004, 0.488);
      p.quadraticCurveTo(0.014, 0.48, 0.003, 0.476);
    }), 0.006, 0.02);
    for (let i = 0; i < 12; i++) box(s, 0, 0.586 + i * 0.019, 0.17 - i * 0.0115, 0.014, i % 2 ? 0.34 : 0.48);
    box(s, 0, 0.814, 0.12, 0.016, 0.42);
    s.fill(poly([[-0.05, 0.83], [0.05, 0.83], [0, 0.88]]), 0.46);
    finial(s, 0, 0.87, 0.09, 0.5);
  });
}
/** A monastery holding on to a cliff: white walls, a red band, gold roofs. w wide. */
export function cliffMonastery(s: Sheet, x: number, y: number, w: number, tone = 0.75) {
  s.at(x, y, w, () => {
    const b = (cx: number, yy: number, bw: number, bh: number) => {
      s.fill(poly([[cx - bw / 2, yy - 0.08], [cx + bw / 2, yy - 0.08], [cx + bw * 0.46, yy + bh], [cx - bw * 0.46, yy + bh]]), tone);
      s.fill(poly([[cx + bw * 0.2, yy - 0.08], [cx + bw / 2, yy - 0.08], [cx + bw * 0.46, yy + bh], [cx + bw * 0.2, yy + bh]]), tone - 0.16);
      box(s, cx, yy + bh * 0.76, bw * 0.94, bh * 0.16, 0.12);
      const n = Math.max(2, Math.round(bw / 0.07));
      for (let r = 0; r < Math.max(1, Math.round(bh / 0.12)); r++) for (let i = 0; i < n; i++) {
        const wx = cx - bw * 0.38 + (bw * 0.76 * (i + 0.5)) / n;
        s.fill(rect(wx - 0.014, yy + bh * 0.1 + r * 0.095, 0.028, 0.05), 0.14);
        s.glow(rect(wx - 0.008, yy + bh * 0.1 + r * 0.095 + 0.005, 0.016, 0.036), 0.3 + s.r() * 0.68, 0.3);
      }
      const e = bw * 0.66;
      s.fill(path((p) => {
        p.moveTo(cx - e, yy + bh + 0.022);
        p.quadraticCurveTo(cx - e * 0.7, yy + bh, cx - e * 0.6, yy + bh);
        p.lineTo(cx + e * 0.6, yy + bh);
        p.quadraticCurveTo(cx + e * 0.7, yy + bh, cx + e, yy + bh + 0.022);
        p.quadraticCurveTo(cx + e * 0.5, yy + bh + 0.04, cx + e * 0.36, yy + bh + 0.085);
        p.lineTo(cx - e * 0.36, yy + bh + 0.085);
        p.quadraticCurveTo(cx - e * 0.5, yy + bh + 0.04, cx - e, yy + bh + 0.022);
        p.closePath();
      }), 0.46);
      box(s, cx, yy + bh + 0.08, bw * 0.28, 0.034, 0.24);
      s.fill(path((p) => {
        const f = bw * 0.3;
        p.moveTo(cx - f, yy + bh + 0.118);
        p.quadraticCurveTo(cx - f * 0.5, yy + bh + 0.12, cx - f * 0.3, yy + bh + 0.156);
        p.lineTo(cx + f * 0.3, yy + bh + 0.156);
        p.quadraticCurveTo(cx + f * 0.5, yy + bh + 0.12, cx + f, yy + bh + 0.118);
        p.closePath();
      }), 0.46);
      finial(s, cx, yy + bh + 0.15, 0.05, 0.5);
    };
    b(-0.38, 0.0, 0.22, 0.16);
    b(0.02, 0.05, 0.3, 0.24);
    b(0.38, 0.03, 0.26, 0.2);
    b(-0.18, 0.18, 0.2, 0.16);
    b(0.2, 0.26, 0.24, 0.18);
  });
}
/** A wooden cathedral with a tall patterned tent roof. h tall. */
export function tentCathedral(s: Sheet, x: number, y: number, h: number, tone = 0.6) {
  s.at(x, y, h, () => {
    const onion = (cx: number, yy: number, k: number) => {
      box(s, cx, yy, k * 0.5, k * 0.5, tone + 0.2);
      const d = dome(cx, yy + k * 0.46, k * 0.8, k * 1.0, 0.22);
      s.fill(d, 0.96);
      s.inside(d, () => {
        for (let i = -6; i < 6; i++) s.line(poly([[cx + i * k * 0.17, yy], [cx + i * k * 0.17 + k * 0.8, yy + k * 1.6]], false), k * 0.05, 0.5);
      });
      s.fill(rect(cx - k * 0.025, yy + k * 1.42, k * 0.05, k * 0.36), 1);
      s.fill(rect(cx - k * 0.1, yy + k * 1.62, k * 0.2, k * 0.045), 1);
    };
    s.fill(rect(-0.42, 0, 0.84, 0.3), tone);
    s.fill(rect(-0.44, 0.285, 0.88, 0.022), 0.97);
    for (let i = 0; i < 7; i++) s.glow(arch(-0.36 + i * 0.12, 0.06, 0.05, 0.16, 'round'), 0.4 + s.r() * 0.5, 0.14);
    for (let i = 0; i < 9; i++) s.fill(rect(-0.425 + i * 0.104, 0, 0.018, 0.29), 0.95);
    for (const sd of [-1, 1]) {
      s.fill(poly([[sd * 0.42, 0.3], [sd * 0.16, 0.3], [sd * 0.2, 0.42], [sd * 0.36, 0.42]]), 0.12);
      onion(sd * 0.3, 0.41, 0.09);
    }
    s.fill(rect(-0.16, 0.0, 0.32, 0.46), tone + 0.12);
    s.fill(rect(-0.18, 0.45, 0.36, 0.022), 0.97);
    s.glow(arch(0, 0, 0.12, 0.22, 'round'), 0.98, 0.1);
    s.glow(arch(0, 0.28, 0.09, 0.13, 'round'), 0.8, 0.1);
    const t = poly([[-0.17, 0.47], [0.17, 0.47], [0.035, 0.78], [-0.035, 0.78]]);
    s.fill(t, 0.3);
    s.inside(t, () => {
      for (let i = -8; i < 9; i++) {
        s.line(poly([[i * 0.055 - 0.2, 0.4], [i * 0.055 + 0.2, 0.85]], false), 0.015, 0.95);
        s.line(poly([[i * 0.055 + 0.2, 0.4], [i * 0.055 - 0.2, 0.85]], false), 0.015, 0.62);
      }
    });
    onion(0, 0.77, 0.11);
  });
}
/** A curved footbridge hung from one leaning mast, high over the trees. */
export function skyWalk(s: Sheet, x0: number, x1: number, y: number, h: number, tone = 0.6) {
  const L = x1 - x0;
  const mx = x0 + L * 0.46;
  const Y = (u: number) => y + Math.sin(u * Math.PI) * h * 0.1;
  const top: Pt = [mx + h * 0.1, y + h];
  for (let i = 0; i <= 12; i++) s.line(poly([top, [x0 + (L * i) / 12, Y(i / 12)]], false), h * 0.007, tone + 0.2);
  s.fill(poly([[mx - h * 0.04, y - h * 1.1], [mx + h * 0.05, y - h * 1.1], [top[0] + h * 0.016, top[1]], [top[0] - h * 0.016, top[1]]]), tone);
  s.line(path((p) => curve(p, Array.from({ length: 13 }, (_, i) => [x0 + (L * i) / 12, Y(i / 12)] as Pt))), h * 0.05, tone + 0.3);
  s.line(path((p) => curve(p, Array.from({ length: 13 }, (_, i) => [x0 + (L * i) / 12, Y(i / 12) + h * 0.075] as Pt))), h * 0.012, tone);
  for (let i = 0; i <= 12; i += 2) lamp(s, x0 + (L * i) / 12, Y(i / 12) + h * 0.02, h * 0.013, 0.4 + s.r() * 0.6);
}

// ---------- West and beyond ----------
export function latticeTower(s: Sheet, x: number, y: number, h: number, tone = 0.45) {
  s.at(x, y, h, () => {
    const w = (u: number) => 0.27 * (1 - u) ** 2.1 + 0.011;
    const side = (sd: number, k: number): Pt[] => Array.from({ length: 21 }, (_, i) => [sd * w(i / 20) * k, (i / 20) * 0.94] as Pt);
    const outer = poly([...side(-1, 1), ...side(1, 1).reverse()]);
    s.fill(outer, tone);
    s.inside(outer, () => {
      for (let i = 0; i < 26; i++) {
        const a = i * 0.036;
        for (const sd of [-1, 1]) {
          s.line(poly([[sd * w(a) * 1.0, a], [sd * w(a + 0.036) * 0.52, a + 0.036]], false), 0.005, tone + 0.34);
          s.line(poly([[sd * w(a) * 0.52, a], [sd * w(a + 0.036) * 1.0, a + 0.036]], false), 0.005, tone + 0.34);
        }
      }
      // Gaps between the legs.
      s.cut(path((p) => {
        p.moveTo(-w(0) * 0.56, -0.05);
        p.lineTo(-w(0) * 0.56, 0);
        p.bezierCurveTo(-w(0) * 0.5, 0.15, w(0) * 0.5, 0.15, w(0) * 0.56, 0);
        p.lineTo(w(0) * 0.56, -0.05);
        p.closePath();
      }));
      s.cut(poly([[-w(0.15) * 0.42, 0.155], [w(0.15) * 0.42, 0.155], [w(0.27) * 0.3, 0.27], [-w(0.27) * 0.3, 0.27]]));
      s.cut(poly([[-w(0.31) * 0.34, 0.315], [w(0.31) * 0.34, 0.315], [0, 0.6]]));
    });
    for (const [yy, k] of [[0.13, 1.16], [0.285, 1.3], [0.86, 2.4]] as const) box(s, 0, yy, w(yy) * 2 * k, 0.018, tone + 0.3);
    s.fill(rect(-0.0055, 0.93, 0.011, 0.08), tone);
    for (let i = 0; i < 24; i++) lamp(s, (s.r() > 0.5 ? 1 : -1) * w(i * 0.036) * 0.92, 0.03 + i * 0.036, 0.0055, 0.3 + s.r() * 0.7);
    lamp(s, 0, 1.0, 0.009, 1);
  });
}
export function clockTower(s: Sheet, x: number, y: number, h: number, tone = 0.5) {
  s.at(x, y, h, () => {
    s.fill(rect(-0.09, -0.05, 0.18, 0.67), tone);
    s.fill(rect(0.03, -0.05, 0.06, 0.67), tone - 0.16);
    for (const k of [-0.055, -0.018, 0.018, 0.055]) for (let r = 0; r < 6; r++) s.glow(arch(k, 0.03 + r * 0.095, 0.017, 0.07, 'point'), 0.25 + s.r() * 0.6, tone - 0.3);
    for (const k of [-0.094, 0.094]) s.fill(rect(k - 0.009, -0.05, 0.018, 0.7), tone + 0.3);
    box(s, 0, 0.6, 0.22, 0.15, tone + 0.1);
    s.fill(circle(0, 0.675, 0.066), 0.1);
    s.glow(circle(0, 0.675, 0.056), 1, 0.96);
    s.line(poly([[0, 0.675], [0.022, 0.705]], false), 0.008, 0.05);
    s.line(poly([[0, 0.675], [-0.012, 0.634]], false), 0.006, 0.05);
    box(s, 0, 0.745, 0.24, 0.016, tone + 0.36);
    for (let i = 0; i < 6; i++) s.glow(arch(-0.075 + i * 0.03, 0.762, 0.018, 0.045, 'point'), 0.8, tone - 0.3);
    s.fill(poly([[-0.11, 0.81], [0.11, 0.81], [0.03, 0.92], [0.014, 0.93], [0, 1.02], [-0.014, 0.93], [-0.03, 0.92]]), tone - 0.24);
    for (const k of [-0.105, 0.105]) s.fill(poly([[k - 0.011, 0.76], [k + 0.011, 0.76], [k, 0.86]]), tone + 0.2);
  });
}
/** A red gate standing by the water. w wide. */
export function toriiGate(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    for (const sd of [-1, 1]) s.fill(poly([[sd * 0.36 - 0.045, -0.1], [sd * 0.36 + 0.045, -0.1], [sd * 0.31 + 0.036, 0.72], [sd * 0.31 - 0.036, 0.72]]), tone);
    s.fill(rect(-0.42, 0.52, 0.84, 0.06), tone + 0.1);
    s.fill(rect(-0.035, 0.57, 0.07, 0.16), tone - 0.1);
    s.fill(path((p) => {
      p.moveTo(-0.6, 0.86);
      p.quadraticCurveTo(0, 0.72, 0.6, 0.86);
      p.lineTo(0.55, 0.76);
      p.quadraticCurveTo(0, 0.66, -0.55, 0.76);
      p.closePath();
    }), tone);
    s.fill(path((p) => {
      p.moveTo(-0.63, 0.92);
      p.quadraticCurveTo(0, 0.77, 0.63, 0.92);
      p.lineTo(0.6, 0.85);
      p.quadraticCurveTo(0, 0.715, -0.6, 0.85);
      p.closePath();
    }), 0.05);
  });
}
/** A mosque with cascading domes and slender minarets. w wide. */
export function domesAndMinarets(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  s.at(x, y, w, () => {
    for (const [cx, h] of [[-0.56, 0.7], [-0.38, 0.62], [0.38, 0.62], [0.56, 0.7]]) {
      s.fill(poly([[cx - 0.017, 0], [cx + 0.017, 0], [cx + 0.012, h], [cx - 0.012, h]]), tone + 0.16);
      for (const k of [0.55, 0.78]) box(s, cx, h * k, 0.05, 0.012, tone + 0.36);
      s.fill(poly([[cx - 0.017, h], [cx + 0.017, h], [cx, h + 0.13]]), tone - 0.26);
    }
    box(s, 0, 0, 0.82, 0.16, tone);
    for (let i = 0; i < 13; i++) s.glow(arch(-0.36 + i * 0.06, 0.02, 0.03, 0.09, 'point'), 0.3 + s.r() * 0.6, tone - 0.38);
    box(s, 0, 0.155, 0.85, 0.013, tone + 0.36);
    for (const [cx, yy, dw] of [[-0.3, 0.168, 0.17], [0.3, 0.168, 0.17], [-0.15, 0.168, 0.24], [0.15, 0.168, 0.24]]) {
      s.fill(dome(cx, yy, dw, dw * 0.52), tone - 0.12);
      s.fill(dome(cx - dw * 0.1, yy, dw * 0.7, dw * 0.48), tone + 0.08);
    }
    box(s, 0, 0.16, 0.34, 0.115, tone + 0.05);
    for (let i = 0; i < 9; i++) s.glow(arch(-0.144 + i * 0.036, 0.21, 0.018, 0.05, 'round'), 0.7, tone - 0.36);
    box(s, 0, 0.272, 0.36, 0.011, tone + 0.36);
    s.fill(dome(0, 0.283, 0.33, 0.2), tone - 0.05);
    s.fill(dome(-0.03, 0.283, 0.22, 0.186), tone + 0.14);
    finial(s, 0, 0.475, 0.09, 1);
  });
}
export function pyramids(s: Sheet, list: { x: number; w: number }[], y: number, tone = 0.5) {
  for (const p of list) {
    const h = p.w * 0.62;
    s.fill(poly([[p.x - p.w / 2, y - 0.02], [p.x, y + h], [p.x + p.w / 2, y - 0.02]]), tone + 0.2);
    s.fill(poly([[p.x, y + h], [p.x + p.w / 2, y - 0.02], [p.x + p.w * 0.14, y - 0.02]]), tone - 0.24);
    s.inside(poly([[p.x - p.w / 2, y - 0.02], [p.x, y + h], [p.x + p.w / 2, y - 0.02]]), () => {
      for (let i = 1; i < 14; i++) s.fill(rect(p.x - p.w, y + (h * i) / 14, p.w * 2, h * 0.008), tone - 0.05);
    });
  }
}
export function balloon(s: Sheet, x: number, y: number, h: number, tone = 0.6) {
  s.at(x, y, h, () => {
    const p = path((q) => {
      q.moveTo(-0.07, 0.22);
      q.bezierCurveTo(-0.12, 0.38, -0.36, 0.44, -0.36, 0.67);
      q.bezierCurveTo(-0.36, 0.87, -0.2, 1, 0, 1);
      q.bezierCurveTo(0.2, 1, 0.36, 0.87, 0.36, 0.67);
      q.bezierCurveTo(0.36, 0.44, 0.12, 0.38, 0.07, 0.22);
      q.closePath();
    });
    s.fill(p, tone);
    s.inside(p, () => {
      for (const [k, t] of [[-0.22, 0.34], [0.0, 0.34], [0.22, 0.2]]) s.fill(path((q) => {
        q.moveTo(k * 0.2, 0.2);
        q.bezierCurveTo((k - 0.05) * 1.1, 0.4, (k - 0.05) * 1.5, 0.75, 0, 1.02);
        q.bezierCurveTo((k + 0.06) * 1.7, 0.75, (k + 0.05) * 1.4, 0.4, k * 0.2 + 0.03, 0.2);
        q.closePath();
      }), tone + t);
      s.fill(rect(-0.5, 0.6, 1, 0.03), tone - 0.3);
      s.fill(rect(-0.5, 0.7, 1, 0.03), tone - 0.3);
    });
    s.glow(oval(0, 0.215, 0.05, 0.03), 0.9, tone);
    for (const k of [-0.05, 0.05]) s.line(poly([[k * 1.3, 0.22], [k, 0.1]], false), 0.008, 0.2);
    s.fill(poly([[-0.06, 0.1], [0.06, 0.1], [0.05, 0], [-0.05, 0]]), 0.15);
  });
}
/** A timber house with a wide snowy roof. w wide. */
export function chalet(s: Sheet, x: number, y: number, w: number, tone = 0.4, snow = true) {
  s.at(x, y, w, () => {
    s.fill(poly([[-0.4, -0.06], [0.4, -0.06], [0.4, 0.3], [0, 0.56], [-0.4, 0.3]]), tone);
    s.fill(rect(-0.4, -0.06, 0.8, 0.17), 0.8);
    s.inside(poly([[-0.4, -0.06], [0.4, -0.06], [0.4, 0.3], [0, 0.56], [-0.4, 0.3]]), () => {
      for (let i = 0; i < 9; i++) s.fill(rect(-0.4, 0.13 + i * 0.045, 0.8, 0.006), tone - 0.16);
    });
    s.fill(rect(-0.44, 0.15, 0.88, 0.016), tone - 0.24);
    for (let i = 0; i < 18; i++) s.fill(rect(-0.43 + i * 0.05, 0.15, 0.012, 0.07), tone + 0.24);
    s.fill(rect(-0.44, 0.215, 0.88, 0.014), tone + 0.24);
    for (const [wx, wy] of [[-0.24, 0.0], [0.24, 0.0], [-0.24, 0.24], [0, 0.24], [0.24, 0.24], [0, 0.41]]) s.glow(rect(wx - 0.045, wy, 0.09, 0.075), 0.4 + s.r() * 0.6, 0.14);
    s.glow(rect(-0.045, -0.06, 0.09, 0.15), 0.98, 0.1);
    s.fill(poly([[-0.56, 0.2], [0, 0.57], [0.56, 0.2], [0.56, 0.27], [0, 0.65], [-0.56, 0.27]]), snow ? 1 : tone - 0.25);
    s.fill(rect(0.2, 0.44, 0.07, 0.17), tone - 0.1);
    if (snow) s.fill(rect(0.185, 0.6, 0.1, 0.025), 1);
  });
}
export function goldTemple(s: Sheet, x: number, y: number, w: number, tone = 0.6) {
  s.at(x, y, w, () => {
    box(s, 0, -0.03, 0.86, 0.05, 0.97);
    box(s, 0, 0.02, 0.62, 0.15, 0.96);
    for (let i = 0; i < 7; i++) s.glow(arch(-0.255 + i * 0.085, 0.024, 0.05, 0.11, 'cusp'), 0.5 + s.r() * 0.5, 0.2);
    box(s, 0, 0.165, 0.68, 0.014, tone + 0.3);
    box(s, 0, 0.18, 0.62, 0.15, tone);
    for (let i = 0; i < 9; i++) s.glow(arch(-0.27 + i * 0.0675, 0.195, 0.038, 0.09, 'cusp'), 0.5 + s.r() * 0.5, tone - 0.36);
    for (const k of [-0.27, 0, 0.27]) {
      box(s, k, 0.17, 0.09, 0.15, tone + 0.18);
      s.glow(arch(k, 0.19, 0.045, 0.09, 'cusp'), 0.9, tone - 0.3);
    }
    box(s, 0, 0.325, 0.68, 0.016, tone + 0.36);
    for (let i = 0; i < 15; i++) s.fill(dome(-0.3 + i * 0.043, 0.341, 0.03, 0.026, 0.1), tone + 0.2);
    for (const k of [-0.29, 0.29]) {
      box(s, k, 0.34, 0.075, 0.09, tone + 0.1);
      s.glow(arch(k, 0.35, 0.036, 0.06, 'round'), 0.9, tone - 0.3);
      s.fill(dome(k, 0.43, 0.09, 0.075, 0.12), tone + 0.24);
      finial(s, k, 0.5, 0.05, 1);
    }
    box(s, 0, 0.34, 0.3, 0.08, tone);
    for (let i = 0; i < 5; i++) s.glow(arch(-0.11 + i * 0.055, 0.35, 0.03, 0.055, 'cusp'), 0.8, tone - 0.3);
    box(s, 0, 0.416, 0.33, 0.012, tone + 0.36);
    const d = dome(0, 0.428, 0.24, 0.17, 0.1);
    s.fill(d, tone + 0.18);
    s.inside(d, () => {
      for (let i = -4; i <= 4; i++) s.line(path((p) => {
        p.moveTo(i * 0.032, 0.42);
        p.quadraticCurveTo(i * 0.036, 0.53, 0, 0.6);
      }), 0.005, tone - 0.1);
      s.fill(rect(0.05, 0.4, 0.2, 0.2), tone + 0.02);
    });
    finial(s, 0, 0.59, 0.09, 1);
  });
}

// ---------- things that move ----------
/** A plane seen from the side, climbing to the right. w long. */
export function plane(s: Sheet, x: number, y: number, w: number, tone = 0.85, tilt = 0.14) {
  s.at(x, y, w, () => {
    s.fill(path((p) => {
      p.moveTo(-0.5, 0.05);
      p.quadraticCurveTo(-0.44, -0.045, -0.2, -0.05);
      p.lineTo(0.34, -0.05);
      p.quadraticCurveTo(0.48, -0.045, 0.5, 0);
      p.quadraticCurveTo(0.47, 0.056, 0.32, 0.058);
      p.lineTo(-0.34, 0.052);
      p.closePath();
    }), tone);
    s.fill(poly([[-0.49, 0.04], [-0.54, 0.22], [-0.45, 0.22], [-0.31, 0.045]]), 0.4);
    s.fill(poly([[-0.47, 0.02], [-0.58, 0.07], [-0.53, 0.075], [-0.38, 0.03]]), tone - 0.3);
    s.fill(poly([[0.1, -0.015], [-0.2, -0.2], [-0.28, -0.2], [-0.1, -0.02]]), tone - 0.3);
    s.fill(poly([[0.08, 0.045], [-0.09, 0.15], [-0.14, 0.15], [-0.06, 0.05]]), tone - 0.2);
    for (let i = 0; i < 11; i++) s.glow(circle(-0.26 + i * 0.052, 0.016, 0.0095), 0.5 + s.r() * 0.5, 0.2);
    s.glow(poly([[0.4, 0.032], [0.45, 0.012], [0.39, 0.008], [0.37, 0.03]]), 0.9, 0.2);
  }, w, tilt);
}
/** A long-distance bus, going right. w long. */
export function bus(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    s.fill(path((p) => {
      p.moveTo(-0.5, 0.06);
      p.lineTo(-0.5, 0.33);
      p.quadraticCurveTo(-0.5, 0.36, -0.46, 0.36);
      p.lineTo(0.42, 0.36);
      p.quadraticCurveTo(0.49, 0.34, 0.5, 0.2);
      p.lineTo(0.5, 0.06);
      p.closePath();
    }), tone);
    s.fill(rect(-0.5, 0.13, 1, 0.03), 0.97);
    s.fill(poly([[-0.5, 0.06], [-0.2, 0.06], [-0.06, 0.13], [-0.5, 0.13]]), 0.97);
    for (let i = 0; i < 6; i++) s.glow(rect(-0.46 + i * 0.136, 0.195, 0.116, 0.115), 0.3 + s.r() * 0.7, 0.12);
    s.glow(poly([[0.38, 0.17], [0.484, 0.17], [0.462, 0.312], [0.38, 0.312]]), 0.9, 0.12);
    for (const k of [-0.32, 0.27]) {
      s.fill(circle(k, 0.062, 0.066), 0.04);
      s.fill(circle(k, 0.062, 0.03), 0.95);
    }
    s.glow(circle(0.485, 0.098, 0.016), 1, 0.97);
    for (const [k, h] of [[-0.3, 0.045], [-0.16, 0.06], [0.02, 0.04]]) s.fill(rect(k, 0.36, 0.11, h), 0.3);
  });
}
/** A family car with bags on the roof, going right. w long. */
export function car(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    s.fill(path((p) => {
      p.moveTo(-0.5, 0.09);
      p.lineTo(-0.49, 0.25);
      p.quadraticCurveTo(-0.46, 0.29, -0.4, 0.3);
      p.lineTo(-0.3, 0.46);
      p.quadraticCurveTo(-0.26, 0.5, -0.18, 0.5);
      p.lineTo(0.1, 0.5);
      p.quadraticCurveTo(0.17, 0.5, 0.21, 0.44);
      p.lineTo(0.3, 0.31);
      p.quadraticCurveTo(0.46, 0.29, 0.5, 0.21);
      p.lineTo(0.5, 0.09);
      p.closePath();
    }), tone);
    s.glow(poly([[-0.27, 0.32], [-0.21, 0.45], [-0.06, 0.45], [-0.06, 0.32]]), 0.7, 0.12);
    s.glow(poly([[-0.02, 0.32], [-0.02, 0.45], [0.1, 0.45], [0.21, 0.32]]), 0.85, 0.12);
    s.fill(rect(-0.5, 0.2, 1, 0.018), tone + 0.36);
    for (const k of [-0.29, 0.29]) {
      s.fill(circle(k, 0.1, 0.1), 0.04);
      s.fill(circle(k, 0.1, 0.05), 0.95);
    }
    s.glow(oval(0.47, 0.225, 0.028, 0.02), 1, 0.97);
    s.fill(rect(-0.26, 0.515, 0.38, 0.014), 0.2);
    s.fill(rect(-0.23, 0.53, 0.15, 0.09), 0.97);
    s.fill(rect(-0.06, 0.53, 0.14, 0.12), 0.75);
    s.fill(rect(-0.2, 0.62, 0.11, 0.05), 0.35);
  });
}
/** An auto-rickshaw, going right. w long. */
export function rickshaw(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    s.fill(path((p) => {
      p.moveTo(-0.44, 0.12);
      p.lineTo(-0.44, 0.44);
      p.lineTo(-0.1, 0.44);
      p.lineTo(-0.06, 0.24);
      p.lineTo(0.2, 0.24);
      p.quadraticCurveTo(0.3, 0.46, 0.38, 0.42);
      p.quadraticCurveTo(0.48, 0.3, 0.46, 0.14);
      p.lineTo(0.4, 0.12);
      p.closePath();
    }), 0.2);
    s.fill(path((p) => {
      p.moveTo(-0.46, 0.42);
      p.quadraticCurveTo(-0.48, 0.78, -0.3, 0.8);
      p.lineTo(0.14, 0.8);
      p.quadraticCurveTo(0.26, 0.78, 0.34, 0.44);
      p.lineTo(0.29, 0.44);
      p.quadraticCurveTo(0.22, 0.7, 0.12, 0.71);
      p.lineTo(-0.06, 0.71);
      p.lineTo(-0.1, 0.42);
      p.closePath();
    }), 0.96);
    s.fill(oval(0.08, 0.42, 0.06, 0.15), tone - 0.1);
    s.fill(circle(0.09, 0.6, 0.055), tone - 0.1);
    for (const k of [-0.28, 0.36]) {
      s.fill(circle(k, 0.1, 0.1), 0.03);
      s.fill(circle(k, 0.1, 0.045), 0.9);
    }
    s.glow(circle(0.45, 0.34, 0.035), 1, 0.97);
  });
}
/** A scooter parked at the beach. w long. */
export function scooter(s: Sheet, x: number, y: number, w: number, tone = 0.5) {
  s.at(x, y, w, () => {
    for (const k of [-0.33, 0.36]) {
      s.fill(circle(k, 0.13, 0.13), 0.04);
      s.fill(circle(k, 0.13, 0.06), 0.9);
    }
    s.fill(path((p) => {
      p.moveTo(-0.5, 0.24);
      p.quadraticCurveTo(-0.46, 0.44, -0.2, 0.45);
      p.lineTo(0.0, 0.45);
      p.quadraticCurveTo(0.02, 0.24, 0.1, 0.18);
      p.lineTo(0.2, 0.18);
      p.quadraticCurveTo(0.26, 0.4, 0.3, 0.64);
      p.lineTo(0.38, 0.62);
      p.quadraticCurveTo(0.34, 0.36, 0.42, 0.27);
      p.quadraticCurveTo(0.3, 0.06, 0.1, 0.09);
      p.lineTo(-0.16, 0.09);
      p.quadraticCurveTo(-0.2, 0.26, -0.5, 0.24);
      p.closePath();
    }), tone + 0.2);
    s.fill(path((p) => {
      p.moveTo(-0.46, 0.47);
      p.quadraticCurveTo(-0.2, 0.54, 0.03, 0.47);
      p.lineTo(0.02, 0.44);
      p.lineTo(-0.44, 0.43);
      p.closePath();
    }), 0.05);
    s.line(poly([[0.32, 0.62], [0.3, 0.74], [0.2, 0.78]], false), 0.035, 0.1);
    s.glow(circle(0.375, 0.655, 0.045), 1, 0.97);
  });
}
