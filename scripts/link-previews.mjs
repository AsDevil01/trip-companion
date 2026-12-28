// Writes public/to/<place>.html for every picture in public/to: the page behind an invite link (see src/lib/invite.ts).
// Chat apps read its title and picture; people go straight on to the invite. Run: node scripts/link-previews.mjs
import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://trip-companion-five.vercel.app';
const DIR = path.resolve('public/to');
const KINDS = ['beach', 'hills', 'snow', 'desert', 'heritage', 'gopuram', 'shikhara', 'fort', 'backwaters', 'city', 'plain', 'wild'];
// What each photo shows, from the app's own list.
const pics = fs.readFileSync(path.resolve('src/lib/world/pics.ts'), 'utf8').split('export const WHAT')[1] ?? '';
const what = Object.fromEntries([...pics.matchAll(/^ {2}'?([\w: ]+?)'?: (".*"),$/gm)].map((m) => [m[1].replace('any:', '').replace(/ /g, '-'), JSON.parse(m[2])]));
const nice = (slug) => slug.split('-').map((w) => (w === 'and' ? w : w[0].toUpperCase() + w.slice(1))).join(' ');

let n = 0;
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.jpg'))) {
  const slug = f.replace('.jpg', '');
  const kind = KINDS.includes(slug);
  const title = kind ? 'Come along on our trip' : `Come to ${nice(slug)} with us`;
  const alt = `${what[slug] ?? nice(slug)}, in evening light, with ${kind ? 'the words Come along' : 'the name in the sky'}`;
  fs.writeFileSync(
    path.join(DIR, `${slug}.html`),
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title}</title>
    <meta name="robots" content="noindex" />
    <meta name="description" content="See the plan, say if you’re in, vote on stays and split the costs. No app to install." />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Trip Companion" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="See the plan, say if you’re in, vote on stays and split the costs. No app to install." />
    <meta property="og:image" content="${SITE}/to/${slug}.jpg" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${alt}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#122449" />
    <style>
      html { background: #122449; color: #e6ecf7; font: 16px/22px system-ui, sans-serif; }
      a { color: #f0a63c; }
    </style>
    <script>
      var j = new URLSearchParams(location.search).get('j');
      location.replace(j && /^[\\w-]+$/.test(j) ? '/join/' + j : '/');
    </script>
  </head>
  <body><noscript>Trip Companion needs JavaScript turned on. <a href="/">Open the app</a></noscript></body>
</html>
`,
  );
  n += 1;
}
console.log(`${n} pages`);
