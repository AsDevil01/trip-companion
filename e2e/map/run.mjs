// Pictures of the trip map's own drawing style at a few places, before it goes into the app.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve('e2e/map');
const out = path.resolve('results');
fs.mkdirSync(out, { recursive: true });
http.createServer((q, r) => { const f = path.join(dir, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); fs.createReadStream(f).on('error', () => r.end()).pipe(r); }).listen(8123);
const PLACES = {
  coorg: { centre: [12.4244, 75.7382], pins: [[12.4147, 75.7369, "Raja's Seat"], [12.4569, 75.7188, 'Abbey Falls'], [12.4208, 75.7397, 'Madikeri Fort'], [12.3676, 75.9043, 'Dubare Elephant Camp'], [12.5403, 75.7079, 'Mandalpatti'], [12.4177, 75.7424, 'Omkareshwara Temple']] },
  gokarna: { centre: [14.5479, 74.3188], pins: [[14.5437, 74.3157, 'Mahabaleshwar Temple'], [14.5303, 74.3156, 'Kudle Beach'], [14.5191, 74.3231, 'Om Beach'], [14.5119, 74.3281, 'Half Moon Beach'], [14.6107, 74.5637, 'Yana Caves']] },
  manali: { centre: [32.2432, 77.1892], pins: [[32.2483, 77.1813, 'Hadimba Temple'], [32.3165, 77.1570, 'Solang Valley'], [32.3716, 77.2466, 'Rohtang Pass'], [32.2645, 77.1870, 'Vashisht']] },
  hampi: { centre: [15.335, 76.46], pins: [[15.335, 76.4589, 'Virupaksha Temple'], [15.3426, 76.4753, 'Vittala Temple'], [15.3199, 76.4709, 'Lotus Mahal'], [15.3385, 76.4655, 'Matanga Hill']] },
  bengaluru: { centre: [12.9716, 77.5946], pins: [[12.9507, 77.5848, 'Lalbagh'], [12.9763, 77.5929, 'Cubbon Park'], [12.9988, 77.5921, 'Bangalore Palace']] },
};
const want = fs.readFileSync(path.join(dir, 'shots.txt'), 'utf8').trim().split('\n').map((l) => l.trim().split(/\s+/));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const log = [];
for (const [name, place, dark, tilt, pick] of want) {
  const ctx = await b.newContext({ viewport: { width: 393, height: 660 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  let bytes = 0; const bad = [];
  p.on('response', async (r) => { try { bytes += Number((await r.allHeaders())['content-length'] ?? 0); if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(0, 120)}`); } catch {} });
  p.on('console', (m) => m.type() === 'error' && bad.push(m.text().slice(0, 300)));
  p.on('pageerror', (e) => bad.push(String(e).slice(0, 300)));
  await p.goto('http://localhost:8123/');
  const P = PLACES[place];
  await p.evaluate(async ({ P, dark, tilt, pick }) => {
    const ml = await TM.loadMapLibre();
    const photo = async (t) => { try { const j = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&redirects=1&prop=pageimages&pithumbsize=240&titles=${encodeURIComponent(t)}`)).json(); return j.query.pages[0]?.thumbnail?.source ?? null; } catch { return null; } };
    const pins = await Promise.all(P.pins.map(async ([lat, lon, name], i) => ({ id: String(i), lat, lon, name, colour: i < P.pins.length - 1 ? '#1F5CC2' : '#D9553F', photo: await photo(name), icon: ['M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0', 'M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0z'] })));
    const m = TM.tripMap(ml, document.getElementById('m'), { centre: P.centre, zoom: 11, dark: dark === 'dark', pad: { top: 20, bottom: 130, left: 40, right: 40 }, calm: true, onPick() {} });
    window.M = m;
    m.pins(pins, true);
    m.roads([{ colour: '#1F5CC2', real: false, line: pins.slice(0, -1).map((x) => [x.lon, x.lat]) }, { colour: '#D9553F', real: true, line: pins.slice(-2).map((x) => [x.lon, x.lat]) }]);
    if (tilt === 'tilt') setTimeout(() => m.tilt(true), 2500);
    if (pick !== '-') setTimeout(() => m.select(pick), 1200);
  }, { P, dark, tilt, pick });
  await p.waitForTimeout(tilt === 'tilt' ? 14000 : 9000);
  await p.screenshot({ path: path.join(out, `${name}.png`) });
  log.push(`${name}: ${(bytes / 1024).toFixed(0)} KB ${bad.slice(0, 5).join(' | ')}`);
  console.log(log.at(-1));
  await ctx.close();
}
fs.writeFileSync(path.join(out, 'log.txt'), log.join('\n'));
await b.close();
process.exit(0);
// style check 2
