// The photo the app would show for every place on Home's road, and a few others that could replace one.
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(process.env.OUT || 'results', 'photos');
fs.mkdirSync(OUT, { recursive: true });
const src = fs.readFileSync('src/lib/photos.ts', 'utf8');
const alias = new Map();
for (const m of src.matchAll(/^ {2}(?:'([^']+)'|([a-z]+)): \[([^\]]+)\],$/gm)) alias.set(m[1] ?? m[2], [...m[3].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => x[1].replace(/\\'/g, "'")));
const skip = new RegExp(src.match(/const NOT_A_PHOTO = \/(.+)\/i;/)[1], 'i');
const places = [...fs.readFileSync('src/lib/foryou.ts', 'utf8').matchAll(/^ {2}(?:IN|OUT)\('([^']+)'/gm)].map((m) => m[1]);
const others = fs.existsSync('e2e/photos/others.txt') ? fs.readFileSync('e2e/photos/others.txt', 'utf8').split('\n').map((s) => s.trim()).filter(Boolean) : [];
const agent = { headers: { 'User-Agent': 'TripCompanionPhotoCheck/1.0 (https://github.com/AsDevil01/trip-companion)' } };

const known = new Map();
async function look(titles) {
  const want = [...new Set(titles)].filter((t) => !known.has(t));
  for (let i = 0; i < want.length; i += 40) {
    const chunk = want.slice(i, i + 40);
    const q = (await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageimages|pageprops&ppprop=disambiguation&piprop=thumbnail&pithumbsize=720&pilimit=50&titles=${encodeURIComponent(chunk.join('|'))}`, agent)).json()).query ?? {};
    for (const t of chunk) {
      let x = t;
      for (const n of q.normalized ?? []) if (n.from === x) x = n.to;
      for (const r of q.redirects ?? []) if (r.from === x) x = r.to;
      const p = (q.pages ?? []).find((g) => g.title === x);
      const url = p?.thumbnail?.source;
      const file = url ? decodeURIComponent(url.split('?')[0].split('/').pop()) : '';
      known.set(t, url && !p.missing && !p.pageprops?.disambiguation && !skip.test(file) ? { url, page: p.title, file } : null);
    }
  }
}
const lists = new Map(places.map((p) => [p, [...new Set([...(alias.get(p.toLowerCase()) ?? []), p])]]));
await look([...lists.values()].flat().concat(others));
const out = [];
async function keep(name, title) {
  const k = known.get(title);
  if (!k) return out.push({ name, title, none: true });
  const f = `${name.replace(/[^A-Za-z0-9]+/g, '-')}.jpg`;
  for (let i = 0; i < 4; i++) {
    const r = await fetch(k.url, agent).catch(() => null);
    if (r?.ok) {
      fs.writeFileSync(path.join(OUT, f), Buffer.from(await r.arrayBuffer()));
      break;
    }
    await new Promise((s) => setTimeout(s, 4000 * (i + 1)));
  }
  await new Promise((s) => setTimeout(s, 200));
  out.push({ name, title, page: k.page, file: k.file, url: k.url, f: fs.existsSync(path.join(OUT, f)) ? f : undefined });
}
if (!others.length || process.env.ALL) for (const [p, l] of lists) await keep(`now ${p}`, l.find((t) => known.get(t)) ?? l[0]);
for (const t of others) await keep(`other ${t}`, t);
fs.writeFileSync(path.join(OUT, 'photos.json'), JSON.stringify(out, null, 1));
console.log(out.length, 'looked at,', out.filter((x) => x.f).length, 'photos');
