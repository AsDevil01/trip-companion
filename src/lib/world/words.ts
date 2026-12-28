// Place names, standing in the sky behind what the picture is of.
import type { WordsLayer } from './stage';

export type Words = {
  /** The name in English letters. */
  name: string;
  /** The same name in its own script. */
  local?: string;
};
export const FACE = { tight: 'AnekTight_800', wide: 'AnekWide_800', normal: 'Anek_800', local: 'AnekLocal' };

const ruler = () => {
  const c = document.createElement('canvas').getContext('2d')!;
  return (font: string, text: string) => {
    c.font = `100px ${font}`;
    return c.measureText(text).width / 100;
  };
};
let measure: ReturnType<typeof ruler> | null = null;

/** Break a long name over two lines where it reads best. */
export function lines(name: string): string[] {
  const parts = name.split(' ');
  if (parts.length === 1 || name.length <= 10) return [name];
  let best = [name];
  let score = Infinity;
  for (let i = 1; i < parts.length; i++) {
    const a = parts.slice(0, i).join(' ');
    const b = parts.slice(i).join(' ');
    const v = Math.max(a.length, b.length);
    if (v <= score) {
      score = v;
      best = [a, b];
    }
  }
  return best;
}

/** How big a name can be, and in which width of the face. */
export function fit(name: string, wide: number, maxSize: number) {
  measure ??= ruler();
  const ls = lines(name);
  const pick = (face: string) => Math.min(maxSize / (ls.length > 1 ? 1.5 : 1), ...ls.map((l) => wide / measure!(face, l)));
  const faces = [FACE.wide, FACE.normal, FACE.tight];
  // The widest cut that still fills the height; long names fall back to the narrow cut.
  let face = FACE.tight;
  let size = pick(FACE.tight);
  for (const f of faces) {
    const s = pick(f);
    if (s >= size * 0.86 || s >= maxSize * 0.92) {
      face = f;
      size = s;
      break;
    }
  }
  return { ls, face, size };
}

export type Lay = {
  lines: string[];
  face: string;
  /** Letter size, line height and the height of the local name, as shares of the picture's height. */
  size: number;
  step: number;
  localSize: number;
  /** Baseline of the last line, from the bottom, and the left edge, from the left. */
  base: number;
  left: number;
  top: number;
  /** How far it runs across, from its left edge. */
  wide: number;
  /** Where in it the letters are that hang below the line, like g and y: from, to. */
  hang: [number, number][];
};

/** Where a name stands in a picture that is `half` * 2 wide and 1 high. */
export function layName(w: Words, o: { half: number; base?: number; roof?: number; max?: number; pad?: number }): Lay {
  const pad = o.pad ?? 0.05;
  let base = o.base ?? 0.655;
  const avail = Math.min(o.half * 2 - pad * 2, 1.5);
  const local = (size: number) => Math.max(0.05, Math.min(0.074, size * 0.34));
  const tall = (size: number, n: number) => size * 0.8 * (n - 1) + size * 0.72 + (w.local ? local(size) * 1.25 : 0);
  let f = fit(w.name, avail, o.max ?? 0.235);
  if (o.roof !== undefined) {
    // Too tall for the room above: come down a little first, then get smaller.
    base = Math.max(base - 0.055, Math.min(base, o.roof - tall(f.size, f.ls.length)));
    const room = o.roof - base;
    if (tall(f.size, f.ls.length) > room) f = fit(w.name, avail, ((o.max ?? 0.235) * room) / tall(f.size, f.ls.length));
    if (tall(f.size, f.ls.length) > room) f = { ...f, size: (f.size * room) / tall(f.size, f.ls.length) };
  }
  const last = f.ls[f.ls.length - 1];
  const upTo = (n: number) => measure!(f.face, last.slice(0, n)) * f.size;
  const hang = [...last.matchAll(/[gjpqyQ]/g)].map((m): [number, number] => [upTo(m.index), upTo(m.index + 1)]);
  return { lines: f.ls, face: f.face, size: f.size, step: f.size * 0.8, localSize: local(f.size), base, left: pad, top: base + tall(f.size, f.ls.length), wide: upTo(last.length), hang };
}

export function wordsLayer(w: Words, o: { half: number; base?: number; roof?: number; z?: number; max?: number; pad?: number }): WordsLayer {
  const f = layName(w, o);
  const x = -o.half + f.left;
  const last = f.lines.length - 1;
  return {
    kind: 'words',
    z: o.z ?? 0.2,
    box: [-o.half, f.base - f.size * 0.3, o.half + 0.02, f.top + 0.07],
    draw: (g) => {
      const put = (text: string, face: string, size: number, px: number, py: number) => {
        g.save();
        g.translate(px, py);
        g.scale(size / 100, -size / 100);
        g.font = `100px ${face}`;
        g.textBaseline = 'alphabetic';
        g.fillText(text, 0, 0);
        g.restore();
      };
      f.lines.forEach((l, i) => put(l, f.face, f.size, x - f.size * 0.03, f.base + f.step * (last - i)));
      if (w.local) put(w.local, FACE.local, f.localSize, x, f.base + f.step * last + f.size * 0.7 + f.localSize * 0.34);
    },
  };
}
