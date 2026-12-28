// Link pictures, 1200 by 630: each place in late light with its name behind it, and the photographer's name in the corner.
import { Stage } from '../trip-companion/src/lib/world/stage';
import { read } from '../trip-companion/src/lib/world/pic';
import { sceneOf, lookOf } from '../trip-companion/src/lib/world/scene';
import { css, lightFor } from '../trip-companion/src/lib/world/light';
import { LOCAL } from '../trip-companion/src/lib/world/names';
import { PICS } from '../trip-companion/src/lib/world/pics';
const img = async (u: string) => createImageBitmap(await (await fetch(u)).blob());
const W = 1200, H = 630;
// A wide card cuts off the foot of a photo. Where the best of it stands there, its layers are brought up, nearest most: shares of the card's height.
const RAISE: Record<string, number[]> = JSON.parse(new URLSearchParams(location.search).get('raise') ?? '{}');
let sky: Promise<{ clouds: ImageBitmap; moon: ImageBitmap }>;
async function make(id: string, alt = 7): Promise<string> {
  const slug = id.replace('any:', '').replace(/ /g, '-');
  await Promise.all(['100px AnekTight_800', '100px AnekWide_800', '100px Anek_800', '100px Anek_500'].map((f) => document.fonts.load(f, 'Aa')));
  sky ??= Promise.all([img('clouds.webp'), img('moon.webp')]).then(([clouds, moon]) => ({ clouds, moon }));
  const s = await sky;
  const pic = read(await (await fetch(`../trip-companion/public/places/${PICS[id][0]}.${PICS[id][1]}.pic`)).arrayBuffer());
  const kind = id.startsWith('any:') || id === 'wild';
  const name = kind ? 'Come along' : slug.split('-').map((w) => (w === 'and' ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
  const local = kind ? undefined : LOCAL[id];
  if (local) await document.fonts.load('100px AnekLocal', local);
  const c = document.createElement('canvas');
  const st = new Stage({ canvas: c, quality: 'high', still: true, manual: true, sky: async () => s });
  await new Promise((r) => setTimeout(r, 0));
  st.setSharp(1); st.resize(W, H);
  const half = W / H / 2;
  const o = { words: { name, local }, base: 0.66, roof: 0.94 };
  const L = lightFor({ ...lookOf(pic.facts, half, o), az: 250, alt });
  st.setLight(L); st.setLit(1, true);
  const sc = sceneOf(pic, o); const up = RAISE[id];
  if (up) { const was = sc.layers; sc.layers = (h) => was(h).map((l) => (l.kind === 'photo' ? { ...l, box: [l.box[0], l.box[1] + (up[l.part] ?? 0), l.box[2], l.box[3] + (up[l.part] ?? 0)] as typeof l.box } : l)); }
  await st.show(sc, 'cut'); st.draw(3.2);
  const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d')!;
  g.drawImage(c, 0, 0);
  const f = g.createLinearGradient(0, H, 0, H * 0.84);
  f.addColorStop(0, css(L.ground, 0.92)); f.addColorStop(0.45, css(L.ground, 0.42)); f.addColorStop(1, css(L.ground, 0)); g.fillStyle = f; g.fillRect(0, H * 0.84, W, H);
  g.font = '19px Anek_500'; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.82)'; g.fillText(`Photo: ${pic.facts.by}, ${pic.facts.lic}`, W - 26, H - 20);
  st.dispose();
  return out.toDataURL('image/jpeg', 0.86);
}
Object.assign(window, { make, ids: Object.keys(PICS) }); document.title = 'ready';
