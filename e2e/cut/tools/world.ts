import { Stage } from '../trip-companion/src/lib/world/stage';
import { read, type Pic } from '../trip-companion/src/lib/world/pic';
import { sceneOf, lookOf } from '../trip-companion/src/lib/world/scene';
import { cloudy, css, lightFor } from '../trip-companion/src/lib/world/light';
import { LOCAL } from '../trip-companion/src/lib/world/names';
const q = new URLSearchParams(location.search);
const TIMES: Record<string, { alt: number; rising?: boolean; g?: number; hour?: number }> = {
  day: { alt: 48 }, noon: { alt: 75 }, morning: { alt: 20, rising: true }, gold: { alt: 9 }, set: { alt: 1 }, dusk: { alt: -6 }, night: { alt: -40, hour: 21 }, rise: { alt: 1, rising: true }, dawn: { alt: -6, rising: true },
  grey: { alt: 40, g: 0.6 }, rain: { alt: 40, g: 0.9 }, few: { alt: 45, g: 0.3 }, nightgrey: { alt: -40, g: 0.6 },
};
const img = async (u: string) => { const r = await fetch(u); if (!r.ok) return undefined; return createImageBitmap(await r.blob()); };
async function main() {
  document.body.style.cssText = 'margin:0;background:#777;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start';
  await Promise.all(['100px AnekTight_800', '100px AnekWide_800', '100px Anek_800'].map((f) => document.fonts.load(f, 'Aa')));
  const dpr = Number(q.get('dpr') ?? 1.5);
  const [w, h] = (q.get('size') ?? '412x480').split('x').map(Number);
  const [clouds, moon] = await Promise.all([img('clouds.webp'), img('moon.webp')]);
  for (const id of (q.get('id') ?? '').split(',')) {
    const pic: Pic = read(await (await fetch(`pics/${id}.pic?${Math.random()}`)).arrayBuffer());
    const name = q.get('name') === '' ? undefined : (q.get('name') ?? id.replace(/\d+$/, '')).replace(/(^|\s)\S/g, (m) => m.toUpperCase());
    const local = name ? LOCAL[id.replace(/\d+$/, '')] : undefined;
    if (local) await document.fonts.load('100px AnekLocal', local);
    for (const t of (q.get('at') ?? 'day,gold,set,night').split(',')) {
      const T = TIMES[t];
      const c = document.createElement('canvas');
      const box = document.createElement('div');
      box.style.cssText = `position:relative;width:${w}px;height:${h}px;overflow:hidden`;
      c.style.cssText = `width:${w}px;height:${h}px;display:block`;
      box.append(c); document.body.append(box);
      const st = new Stage({ canvas: c, quality: 'high', still: true, manual: true, sky: async () => ({ clouds, moon }), onFail: (e) => console.error('fail', e) });
      await new Promise((r) => setTimeout(r, 0));
      st.setSharp(dpr); st.resize(w, h);
      const half = w / h / 2;
      const o = { words: name ? { name, local } : undefined, roof: name ? 1 - 52 / h : undefined };
      const L = cloudy(lightFor({ ...lookOf(pic.facts, half, o), phase: 0.36, az: 200, hour: 21, ...T }), T.g ?? 0);
      st.setLight(L); st.setLit(Number(q.get('lit') ?? 1), true); st.setWeather(T.g ?? 0, t === 'rain' ? 0.8 : 0);
      if (q.has('look')) { const [x, y] = q.get('look')!.split(',').map(Number); st.look(x, y); }
      if (q.has('walk')) st.setWalk(Number(q.get('walk')));
      await st.show(sceneOf(pic, o), 'cut');
      if (q.has('look')) for (let i = 0; i < 60; i++) st.draw(3.2);
      st.draw(3.2);
      const im = new Image(); im.src = c.toDataURL('image/png'); await im.decode(); im.style.cssText = c.style.cssText; c.replaceWith(im); st.dispose();
      const g = document.createElement('div');
      const G = css(L.ground); const Z = (a: number) => css(L.ground, a);
      g.style.cssText = `position:absolute;left:0;right:0;bottom:-1px;height:26%;background:linear-gradient(0deg, ${G} 3%, ${Z(0.86)} 18%, ${Z(0.6)} 38%, ${Z(0.3)} 60%, ${Z(0.09)} 82%, ${Z(0)} 100%)`;
      if (!q.has('bare')) box.append(g);
    }
  }
  document.body.dataset.done = '1';
}
main().catch((e) => { console.error(String(e), e.stack); document.body.dataset.done = 'x'; });
