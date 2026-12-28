import { Stage } from '../trip-companion/src/lib/world/stage';
import { read } from '../trip-companion/src/lib/world/pic';
import { sceneOf, lookOf } from '../trip-companion/src/lib/world/scene';
import { lightFor } from '../trip-companion/src/lib/world/light';
import { LOCAL } from '../trip-companion/src/lib/world/names';
import { PICS } from '../trip-companion/src/lib/world/pics';
const img = async (u: string) => createImageBitmap(await (await fetch(u)).blob());
let sky: Promise<{ clouds: ImageBitmap; moon: ImageBitmap }>;
async function shot(id: string, name: string | null, W: number, H: number, roof: number | undefined, hour: number, k: number) {
  await Promise.all(['100px AnekTight_800', '100px AnekWide_800', '100px Anek_800'].map((f) => document.fonts.load(f, 'Aa')));
  sky ??= Promise.all([img('clouds.webp'), img('moon.webp')]).then(([clouds, moon]) => ({ clouds, moon }));
  const s = await sky; const c = document.createElement('canvas');
  const st = new Stage({ canvas: c, quality: 'high', still: true, manual: true, sky: async () => s }); await new Promise((r) => setTimeout(r, 0));
  st.setSharp(k); st.resize(W, H);
  const own = id.replace('any:', '').split(' ').join('-').split('-').map((w) => (w === 'and' ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
  const local = name === null && !id.startsWith('any:') ? LOCAL[id] : undefined;
  if (local) await document.fonts.load('100px AnekLocal', local);
  const pic = read(await (await fetch(`../trip-companion/public/places/${PICS[id][0]}.${PICS[id][1]}.pic`)).arrayBuffer());
  const half = W / H / 2; const o = { words: name === '' ? undefined : { name: name ?? own, local }, roof };
  st.setLight(lightFor({ ...lookOf(pic.facts, half, o), az: 250, alt: -30, phase: 0.4 })); st.setLit(1, true);
  await st.show(sceneOf(pic, o), 'cut'); st.draw(3.2);
  const x = document.createElement('canvas'); x.width = W * k; x.height = H * k; x.getContext('2d')!.drawImage(c, 0, 0, W * k, H * k); st.dispose();
  return x.toDataURL('image/jpeg', 0.85);
}
Object.assign(window, { shot, ids: Object.keys(PICS) }); document.title = 'ready';
