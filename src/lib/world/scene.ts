// Puts a place's picture together: its photo's layers, the name standing in the sky behind them, and mist between.
import type { Look } from './light';
import { clamp } from './math';
import { clear, type Facts, fit, moonSpot, type Pic, reach, unpack } from './pic';
import type { Box, Layer, Scene } from './stage';
import { layName, type Words, wordsLayer } from './words';

export type SceneOptions = {
  words?: Words;
  /** Where the name's baseline sits, 0..1 up the picture. */
  base?: number;
  /** Nothing of the name goes above this, 0..1, to leave room for a row of buttons over the sky. */
  roof?: number;
  /** What else lies over the sky, like buttons, in the picture's own measure: the moon keeps clear of it. */
  over?: Box[];
  /** Smaller layers, for phones with little memory. */
  scale?: number;
};

/** Where the whole photo lies in a picture of this shape. */
export function placed(f: Facts, half: number, o: SceneOptions = {}): Box {
  const b = fit(f, half, reach(!!o.words, o.base));
  return o.words ? clear(f, b, half, layName(o.words, { half, base: o.base, roof: o.roof })) : b;
}

/** Where the sky meets the rest in a picture of this shape. */
export const horizonOf = (f: Facts, half: number, o: SceneOptions = {}) => {
  const b = placed(f, half, o);
  return clamp(b[1] + f.hor * (b[3] - b[1]), 0.05, 0.75);
};

/** How the light has to deal with the name: what it stands in front of, and where the moon has to keep clear of it. */
const lookAt = (f: Partial<Facts>, b: Box, half: number, o: SceneOptions): Look => {
  const n = o.words && layName(o.words, { half, base: o.base, roof: o.roof });
  return { half, moon: moonSpot(f, b, half, [...(n?.rows ?? []), ...(o.over ?? [])], n?.base, o.roof), name: n && [n.base, n.top] };
};

/** What the light needs to know about a picture of this shape. */
export const lookOf = (f: Facts, half: number, o: SceneOptions = {}): Look => ({ ...lookAt(f, placed(f, half, o), half, o), horizon: horizonOf(f, half, o), faces: f.faces });

/** The name alone in its sky, while its photo is on the way or can't come. */
export const bareOf = (o: SceneOptions = {}): Scene => ({
  id: 'bare',
  bare: true,
  horizon: () => 0.36,
  open: async () => ({ parts: [], close: () => {} }),
  lights: () => ({ foot: 0, flood: 0 }),
  water: 0,
  layers: (half) => (o.words ? [wordsLayer(o.words, { half, base: o.base, roof: o.roof })] : []),
});
/** What the light needs to know about that. */
export const bareLook = (half: number, o: SceneOptions = {}): Look => lookAt({}, [-half, 0, half, 1], half, o);

export function sceneOf(pic: Pic, o: SceneOptions = {}): Scene {
  const f = pic.facts;
  const whole = (half: number) => placed(f, half, o);
  return {
    id: f.id,
    horizon: (half) => horizonOf(f, half, o),
    open: () => unpack(pic, o.scale ?? 1),
    lights: (half) => {
      const b = whole(half);
      return { foot: b[1] + (f.base ?? f.at[1]) * (b[3] - b[1]), flood: f.flood ?? 0.3 };
    },
    water: f.water ?? 0,
    birds: f.birds ? { n: 7, y: 0.6, z: 0.24, size: 0.011, speed: 0.012 } : undefined,
    layers: (half) => {
      const [x0, y0, x1, y1] = whole(half);
      const W = x1 - x0;
      const H = y1 - y0;
      const list: Layer[] = [];
      if (o.words) list.push(wordsLayer(o.words, { half, base: o.base, roof: o.roof }));
      f.parts.forEach((p, i) => {
        list.push({ kind: 'photo', z: p.z, part: i, at: p.at, haze: p.haze, box: [x0 + p.at[0] * W, y0 + p.at[1] * H, x0 + (p.at[0] + p.at[2]) * W, y0 + (p.at[1] + p.at[3]) * H] });
        for (const [after, up, deep, amount] of f.mist ?? []) if (after === i) list.push({ kind: 'mist', z: p.z + 0.04, y: y0 + up * H, h: deep * H, amount, seed: 0.37 * (i + 1) });
      });
      return list;
    },
  };
}
