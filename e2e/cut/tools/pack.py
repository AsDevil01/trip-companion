# pack.py picsdir  : puts the finished pictures into the app under names that change with their content, and writes the list and the credits.
import glob, hashlib, json, os, re, shutil, struct, sys
APP = '/home/claude/trip-companion'; OUT = f'{APP}/public/places'; src = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
conf = json.load(open('/home/claude/photo/conf.json')); slug = lambda s: s.replace('any:', '').replace(' ', '-')
h = lambda b: hashlib.sha256(b).hexdigest()[:8]; keep = set(); pics = {}; what = {}; cred = []; miss = []
def head(b): n = struct.unpack('>I', b[4:8])[0]; return json.loads(b[8:8 + n])
for id in conf:
    n = slug(id); a = f'{src}/{n}.pic'; b = f'{src}/{n}.s.pic'
    if not (os.path.exists(a) and os.path.exists(b)): miss.append(id); continue
    A, B = open(a, 'rb').read(), open(b, 'rb').read(); pics[id] = [n, h(A), h(B)]
    for d, name in ((A, f'{n}.{h(A)}.pic'), (B, f'{n}.s.{h(B)}.pic')): open(f'{OUT}/{name}', 'wb').write(d); keep.add(name)
    f = head(A); what[id] = f['what']; cred.append(dict(what=f['what'], by=f['by'], lic=f['lic'], page=f['page']))
# The same photo under a second name: the kind of place, and the place it was taken in.
SHARE = {'madurai': 'any:gopuram', 'khajuraho': 'any:shikhara', 'gwalior': 'any:fort'}
for k, v in SHARE.items():
    if v in pics: pics[k], what[k] = pics[v], what[v]
sky = []
for f in ('clouds.webp', 'moon.webp'):
    d = open(f'/home/claude/proto/{f}', 'rb').read(); name = f"{f.split('.')[0]}.{h(d)}.webp"; open(f'{OUT}/{name}', 'wb').write(d); keep.add(name); sky.append(name)
seen = set(); cred = [c for c in cred if not (c['page'] in seen or seen.add(c['page']))]; cred.sort(key=lambda c: c['what'].lower()); cred += json.load(open('/home/claude/photo/skycredits.json')); json.dump(cred, open(f'{OUT}/credits.json', 'w'), ensure_ascii=False, separators=(',', ':')); keep.add('credits.json')
for f in os.listdir(OUT):
    if f not in keep: os.remove(f'{OUT}/{f}')
q = lambda k: k if re.fullmatch(r'[a-z]+', k) else f"'{k}'"
open(f'{APP}/src/lib/world/pics.ts', 'w').write("// Which file holds each picture: its name, then the fingerprints of its large and small versions. Written by the tool that cuts the photos\n// (e2e/cut on the qa branch).\n" + f"export const SKY: [string, string] = ['{sky[0]}', '{sky[1]}'];\n" + 'export const PICS: Record<string, [string, string, string]> = {\n' + ''.join(f"  {q(k)}: ['{v[0]}', '{v[1]}', '{v[2]}'],\n" for k, v in pics.items()) + '};\n' + '/** What each photo shows, in words. */\nexport const WHAT: Record<string, string> = {\n' + ''.join(f"  {q(k)}: {json.dumps(v, ensure_ascii=False)},\n" for k, v in what.items()) + '};\n')
t = sum(os.path.getsize(f'{OUT}/{f}') for f in keep); print(len(pics), 'pictures', f'{t / 1e6:.1f} MB', 'missing:', miss)
