// Where the moon hangs over every place, in the shapes the app uses: does it touch the name or the land?
import { read } from '../trip-companion/src/lib/world/pic';
import { lookOf, placed } from '../trip-companion/src/lib/world/scene';
import { layName } from '../trip-companion/src/lib/world/words';
import { LOCAL } from '../trip-companion/src/lib/world/names';
import { PICS } from '../trip-companion/src/lib/world/pics';
const R = 0.027;
async function facts(id: string) { return read(await (await fetch(`../trip-companion/public/places/${PICS[id][0]}.${PICS[id][1]}.pic`)).arrayBuffer()).facts; }
async function run(shapes: [string, number, number, number, number | undefined][], cities: string[]) {
  await Promise.all(['100px AnekTight_800', '100px AnekWide_800', '100px Anek_800'].map((f) => document.fonts.load(f, 'Aa')));
  const out: unknown[] = [];
  for (const id of Object.keys(PICS)) {
    const f = await facts(id);
    const slug = id.replace('any:', '');
    const own = slug.split(' ').join('-').split('-').map((w) => (w === 'and' ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
    const local = id.startsWith('any:') ? undefined : LOCAL[id];
    if (local) await document.fonts.load('100px AnekLocal', local);
    const names: { name: string; local?: string }[] = [{ name: own, local }];
    if (cities.includes(id)) names.push({ name: 'Where to next?' });
    for (const words of names) for (const [tag, w, h, base, roof] of shapes) {
      const half = w / h / 2; const o = { words, base: base || undefined, roof };
      const b = placed(f, half, o); const L = lookOf(f, half, o); const n = layName(words, { half, base: o.base, roof });
      const line = (f.line ?? []).map((v: number, i: number, a: number[]) => [b[0] + ((i + 0.5) / a.length) * (b[2] - b[0]), b[1] + v * (b[3] - b[1])]);
      let worst = 9, touch = '';
      for (const u of [0]) {
        const x = (L.moon![0] + u * 0.12) * half, y = L.moon![1];
        const d1 = Math.min(...line.map(([at, v]) => Math.hypot(at - x, Math.max(0, y - v))), 9);
        const d2 = Math.min(...n.rows.map(([a, c, e, g]) => Math.hypot(Math.max(0, a - x, x - e), Math.max(0, c - y, y - g))), 9);
        const d3 = Math.min(half - Math.abs(x), (roof ?? 0.93) + 0.03 - y);
        for (const [d, t] of [[d1, 'land'], [d2, 'name'], [d3, 'edge']] as [number, string][]) if (d < worst) { worst = d; touch = t; }
      }
      out.push({ id, name: words.name, tag, moon: L.moon!.map((v) => +v.toFixed(3)), gap: +(worst - R).toFixed(3), touch });
    }
  }
  return out;
}
Object.assign(window, { run }); document.title = 'ready';
