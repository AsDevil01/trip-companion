// The photo behind a picture, cut into the layers it is made of. One file per place (scripts/places makes them):
// "TCP1", the length of the facts, the facts as JSON, then the layers as WebP pictures one after the other.
import { clamp } from './math';
import type { Bits, Box, Lamp } from './stage';

export type Part = {
  /** Where its picture is in the file. */
  o: number;
  n: number;
  /** 0 far away, 1 right in front. */
  z: number;
  /** Where it sits in the whole photo: left, bottom, width, height, 0..1 from the bottom left. */
  at: [number, number, number, number];
  haze?: number;
};
export type Facts = {
  id: string;
  /** Size of the whole photo. */
  w: number;
  h: number;
  /** The point that stays put as the picture changes shape: across, and up from the bottom, 0..1. */
  at: [number, number];
  /** How wide the photo is on an upright phone, in picture heights, and how high its point stands there. */
  wide: number;
  foot: number;
  /** Top of what the picture is of, and the line where the sky meets the rest, up from the bottom, 0..1. */
  peak: number;
  hor: number;
  /** How high the land reaches in the photo, from left to right, up from the bottom, 0..1. */
  line?: number[];
  parts: Part[];
  /** The map: how near, what is built, what is water. */
  map: [number, number];
  /** Windows that light up after dark: for each, its layer, size, place in the photo and turn (see Lamps in stage.ts). */
  lamps?: [number, number];
  /** How strongly its buildings are floodlit. */
  flood?: number;
  /** The foot of those buildings, up from the bottom, 0..1. */
  base?: number;
  water?: number;
  /** Mist, lying in front of part n: how high up the photo, how deep, how thick. */
  mist?: [number, number, number, number][];
  birds?: boolean;
  /** The direction it looks, degrees from north. */
  faces?: number;
  /** Where to hang the moon, when the open sky isn't the best place: across (-1..1) and up (0..1). */
  moon?: [number, number];
  /** Whose photo it is. */
  by: string;
  lic: string;
  page: string;
  what: string;
};
export type Pic = { facts: Facts; part: (i: number) => Blob; map: Blob; lamps?: Lamp[] };

export function read(buf: ArrayBuffer): Pic {
  const v = new DataView(buf);
  if (v.getUint32(0) !== 0x54435031) throw new Error('not a picture');
  const n = v.getUint32(4);
  const facts = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))) as Facts;
  const at = 8 + n;
  const cut = (o: number, len: number) => new Blob([new Uint8Array(buf, at + o, len)], { type: 'image/webp' });
  let lamps: Lamp[] | undefined;
  if (facts.lamps) {
    const [o, len] = facts.lamps;
    const b = new DataView(buf, at + o, len);
    lamps = [];
    for (let i = 0; i + 8 <= len; i += 8) lamps.push({ part: b.getUint8(i), size: b.getUint8(i + 1) / 20000, x: b.getUint16(i + 2) / 65535, y: b.getUint16(i + 4) / 65535, order: b.getUint8(i + 6) / 255 });
  }
  return { facts, part: (i) => cut(facts.parts[i].o, facts.parts[i].n), map: cut(facts.map[0], facts.map[1]), lamps };
}

/** Unpacks the layers. `scale` under 1 makes smaller ones, for phones with little memory. */
export async function unpack(p: Pic, scale = 1): Promise<Bits> {
  const open = async (b: Blob, k: number): Promise<{ src: TexImageSource; done: () => void }> => {
    if (typeof createImageBitmap === 'function') {
      try {
        let bm = await createImageBitmap(b, { premultiplyAlpha: 'premultiply' });
        if (k < 1) {
          const small = await createImageBitmap(bm, { resizeWidth: Math.max(8, Math.round(bm.width * k)), resizeHeight: Math.max(8, Math.round(bm.height * k)), resizeQuality: 'high', premultiplyAlpha: 'premultiply' });
          bm.close();
          bm = small;
        }
        return { src: bm, done: () => bm.close() };
      } catch {
        // Falls through to a plain picture.
      }
    }
    const url = URL.createObjectURL(b);
    const im = new Image();
    im.src = url;
    await im.decode();
    return { src: im, done: () => URL.revokeObjectURL(url) };
  };
  const got = await Promise.all([...p.facts.parts.map((_, i) => open(p.part(i), scale)), open(p.map, 1)]);
  return { parts: got.slice(0, -1).map((g) => g.src), map: got[got.length - 1].src, lamps: p.lamps, close: () => got.forEach((g) => g.done()) };
}

/** How far up the picture its subject may reach: it may stand in front of the name, not hide it. */
export const reach = (words: boolean, base = 0.655) => (words ? base + 0.1 : 0.88);
/** Room at the sides, so nothing ends when you look around. */
const LEAN = 0.06;
/** Where the whole photo lies in a picture `half` * 2 wide and 1 high. `under` keeps what it's of below that line. */
export function fit(f: Facts, half: number, under = 0.9): Box {
  const ar = f.h / f.w;
  const need = half * 2 + LEAN * 2;
  const w = Math.max(f.wide, need);
  const h = w * ar;
  // Its point stays in the middle, unless an edge would show.
  const x0 = clamp(-f.at[0] * w, half + LEAN - w, -half - LEAN);
  // A wide picture brings its subject closer; it is let down so that its top still shows.
  const foot = Math.min(f.foot, under - (f.peak - f.at[1]) * h);
  // Never so high that the photo's lower edge shows.
  const y0 = Math.min(foot - f.at[1] * h, -0.045);
  return [x0, y0, x0 + w, y0 + h];
}

/** Lets a picture down until the name standing behind it can be read: a spire may cut across it, a hillside only touches its feet. */
export function clear(f: Facts, b: Box, half: number, name: { left: number; wide: number; base: number; size: number; hang: [number, number][] }): Box {
  const line = f.line ?? [];
  const tall = name.size * 0.7;
  const cols = line.map((v, i) => {
    const x = b[0] + ((i + 0.5) / line.length) * (b[2] - b[0]) + half - name.left;
    // Letters like g and y reach further down.
    const low = name.hang.some(([from, to]) => x > from && x < to) ? 0.28 : 0;
    return { under: x > 0 && x < name.wide, up: (b[1] + v * (b[3] - b[1]) - name.base) / tall + low, all: 1 + low };
  });
  if (!cols.some((c) => c.under)) return b;
  let down = 0;
  for (; down < 1.5; down += 0.03) {
    // How much of the letter in front of each column is out of sight.
    const hid = cols.map((c) => clamp((c.up - down) / c.all));
    const mine = hid.filter((_, i) => cols[i].under);
    const broad = Math.max(...hid.map((v, i) => (cols[i].under ? Math.min(v, hid[i - 1] ?? v, hid[i + 1] ?? v) : 0)));
    if (mine.reduce((s, v) => s + v, 0) / mine.length <= 0.1 && Math.max(...mine) <= 0.62 && broad <= 0.11) break;
  }
  return [b[0], b[1] - down * tall, b[2], b[3] - down * tall];
}

/** Open sky for the moon in a picture of this shape: beside what it's of and below the name, or up beside the name. */
export function moonSpot(f: Pick<Facts, 'moon' | 'line'>, [x0, y0, x1, y1]: Box, half: number, words: boolean, base = 0.655): [number, number] {
  if (f.moon) return f.moon;
  const line = f.line ?? [];
  const land = (x: number) => {
    // The highest the land gets near that spot.
    let top = 0;
    line.forEach((v, i) => {
      const at = x0 + ((i + 0.5) / line.length) * (x1 - x0);
      if (Math.abs(at - x * half) < 0.09) top = Math.max(top, y0 + v * (y1 - y0));
    });
    return top;
  };
  const roof = words ? base - 0.075 : 0.84;
  let best: [number, number] = [0.62, roof];
  let room = 0;
  for (const x of [0.62, 0.78, 0.4, -0.55, -0.75, 0.15, -0.25]) {
    const top = land(x);
    const free = roof - top;
    if (free > room) {
      room = free;
      best = [x, top + free * 0.56];
    }
    // Enough is enough: the first good spot wins, so it doesn't hop about.
    if (free > 0.15) break;
  }
  return room > 0.085 ? best : words ? [0.8, base + 0.185] : [best[0], roof];
}
