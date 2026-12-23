// Finds the picture for a place, and puts it together.
import { AWAY } from './away';
import { HOMES } from './homes';
import * as J from './india2';
import { type Place, ride, type SceneOptions, setTrain } from './kit';
import { PLACES } from './places';
import { seedOf } from './sheet';
import type { Layer, Scene } from './stage';
import { THEMES } from './themes';

export type { Mode, SceneOptions } from './kit';
setTrain((s, x, y, h) => J.toyTrain(s, x, y, h, 3));

const ALL: Record<string, Place> = { ...HOMES, ...PLACES, ...AWAY, ...THEMES };
export const sceneIds = Object.keys(ALL);

/** Build the picture. `key` is the place's name, so unknown places each get their own hills. */
export function scene(id: string, o: SceneOptions = {}, key = id): Scene {
  const m = ALL[id] ?? THEMES['any:plain'];
  const seed = seedOf(key.toLowerCase().trim());
  return {
    id: `${id}|${key}`,
    seed: seedOf(id),
    horizon: m.horizon,
    faces: m.faces,
    moon: m.moon,
    birds: m.birds,
    snow: m.snow,
    layers: (W) => {
      const V = W / 2 - 0.2;
      const list = m.layers({ ...o, seed: o.seed ?? seed }, W, V).flat() as Layer[];
      const extra = ride(o);
      if (!extra.length) return list;
      // A plane goes far back in the sky; anything on wheels goes just behind the front leaves.
      const l = extra[0];
      if (l.kind === 'sheet' && l.z < 0.5) {
        const at = list.findIndex((x) => x.kind === 'sheet' && x.tag === 'words');
        list.splice(at < 0 ? 1 : at, 0, l);
      } else list.splice(list.length - 1, 0, l);
      return list;
    },
  };
}
