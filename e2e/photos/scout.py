# Finds openly licensed photos on Wikimedia Commons for every picture in the app, keeps the ones with a clear sky line,
# and lays them out on sheets to choose from. Says who it is and goes slowly, as Commons asks.
import concurrent.futures as cf, html, io, json, os, re, sys, time, urllib.parse, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(__file__))
from places import Q

OUT = os.path.join(os.environ.get('OUT', 'results'), 'scout')
os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'TripCompanionPhotos/1.0 (https://github.com/AsDevil01/trip-companion)'}
OK = re.compile(r'^(cc0|public domain|pd|cc[- ]by(-sa)?([- ]\d|$))', re.I)
strip = lambda s: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()

waits = {}
def fetch(url, tries=16):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            waits[e.code] = waits.get(e.code, 0) + 1
            if e.code not in (429, 500, 502, 503): return None
            time.sleep(max(float(e.headers.get('retry-after') or 0), min(40, 2.5 * (k + 1))))
        except Exception:
            time.sleep(4)
    print('  gave up on', url[:140], flush=True)
    return None

def search(s, n):
    p = dict(action='query', format='json', formatversion=2, generator='search', gsrsearch=s, gsrnamespace=6, gsrlimit=n, prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=500, iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist|ImageDescription|DateTimeOriginal|Assessments')
    for k in range(14):
        b = fetch('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p))
        time.sleep(1.1)
        d = json.loads(b) if b else {}
        # "Too busy" comes back as a normal answer with an error in it.
        if 'error' in d or (b and 'query' not in d and 'batchcomplete' not in d):
            c = (d.get('error') or {}).get('code', '?'); waits[c] = waits.get(c, 0) + 1; time.sleep(min(30, 3 * (k + 1))); continue
        return sorted((d.get('query') or {}).get('pages', []), key=lambda p: p.get('index', 99))
    return []

only = [s.strip() for s in open(os.path.join(os.path.dirname(__file__), 'only.txt'))] if os.path.exists(os.path.join(os.path.dirname(__file__), 'only.txt')) else []
only = [s for s in only if s] or list(Q)
cand = {}
for pl in only:
    got = {}
    def add(q, qi, good, n):
        s = f'{q} ' + ('haswbstatement:P6731=Q63348049|P6731=Q63348069|P6731=Q63348040 ' if good else '') + 'filetype:bitmap filew:>2300'
        for p in search(s, n):
            t = p['title']
            if t in got or not p.get('imageinfo'): continue
            i = p['imageinfo'][0]; m = i.get('extmetadata', {}); g = lambda k: strip((m.get(k) or {}).get('value'))
            lic = g('LicenseShortName'); ar = i['width'] / i['height']
            if i.get('mime') not in ('image/jpeg', 'image/png', 'image/webp') or not OK.match(lic) or ar < 1.2 or ar > 4: continue
            got[t] = dict(t=t, w=i['width'], h=i['height'], lic=lic, licurl=g('LicenseUrl'), by=g('Artist')[:120], desc=g('ImageDescription')[:200], date=g('DateTimeOriginal')[:20], good=good, qi=qi, rank=p.get('index', 99), thumb=i.get('thumburl', ''), url=i['url'], page=i['descriptionurl'])
    for qi, q in enumerate(Q[pl]):
        if qi < 3 or len(got) < 20: add(q, qi, 1, 16)
    for qi, q in enumerate(Q[pl]):
        if (qi == 0 and len(got) < 34) or len(got) < 24: add(q, qi, 0, 16)
    # The view I'd like best first, but a few of every view.
    cand[pl] = sorted(got.values(), key=lambda c: c['rank'] + c['qi'] * 3 + (0 if c['good'] else 7))[:34]
    print(pl, len(cand[pl]), sum(c['good'] for c in cand[pl]), waits, flush=True)

def thumb(c):
    b = fetch(c['thumb'])
    try: c['im'] = Image.open(io.BytesIO(b)).convert('RGB')
    except Exception: c['im'] = None
todo = [c for l in cand.values() for c in l]
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(thumb, todo))
print('thumbs', sum(c['im'] is not None for c in todo), 'of', len(todo), flush=True)

# How much sky, and is it a clean one?
import torch
from transformers import AutoImageProcessor, AutoModelForDepthEstimation
name = 'depth-anything/Depth-Anything-V2-Small-hf'
proc = AutoImageProcessor.from_pretrained(name); net = AutoModelForDepthEstimation.from_pretrained(name).eval()
import cv2
def sky(im):
    w, h = im.size; s = 336 / min(w, h)
    x = im.resize((round(w * s / 14) * 14, round(h * s / 14) * 14))
    with torch.no_grad(): d = net(**proc(images=x, return_tensors='pt', do_resize=False)).predicted_depth[0].numpy()
    d = (d - d.min()) / (np.ptp(d) + 1e-6)
    far = (d < .035).astype(np.uint8)
    n, lab = cv2.connectedComponents(far)
    top = np.unique(lab[0][far[0] > 0]); m = np.isin(lab, top) & (far > 0)
    land = ~m; top = np.where(land.any(0), 1 - land.argmax(0) / m.shape[0], 0)
    return float(m.mean()), float((m[: max(2, m.shape[0] // 12)]).mean()), float((np.percentile(top, 99) - np.percentile(top, 20)) * m.shape[0] / m.shape[1])
for pl, l in cand.items():
    for c in l:
        if c['im'] is not None: c['sky'], c['top'], c['tall'] = sky(c['im']); c['day'] = float(np.asarray(c['im'].convert('L')).mean())
    print('sky', pl, flush=True)

font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 13); small = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 10)
TW, TH, N = 256, 171, 6
def row(pl):
    l = [c for c in cand[pl] if c['im'] is not None]
    # Room for the name: some open sky across the top.
    good = [c for c in l if .16 <= c['sky'] <= .82 and c['top'] > .9 and c['day'] > 62]
    good.sort(key=lambda c: (c['tall'] > .42) + (0 if c['good'] else .5))
    rest = [c for c in l if c not in good and c['sky'] > .04]
    pick = (good + rest)[:18]
    cand[pl] = pick
    im = Image.new('RGB', (N * (TW + 4), 20 + 3 * (TH + 14)), (24, 24, 28)); d = ImageDraw.Draw(im)
    d.text((4, 2), f'{pl}   ({len(good)} with open sky)', font=font, fill=(255, 220, 120))
    for k, c in enumerate(pick):
        x, y = (k % N) * (TW + 4), 20 + (k // N) * (TH + 14)
        t = c['im']; r = max(TW / t.width, TH / t.height); t = t.resize((round(t.width * r), round(t.height * r))); ox = (t.width - TW) // 2; oy = (t.height - TH) // 2
        im.paste(t.crop((ox, oy, ox + TW, oy + TH)), (x, y))
        d.rectangle((x, y, x + 22, y + 16), fill=(0, 0, 0)); d.text((x + 3, y + 1), str(k), font=font, fill=(255, 255, 255))
        d.text((x + 2, y + TH + 1), f"{c['w']}x{c['h']} {c['lic'][:14]} {'*' if c['good'] else ''} {c['t'][5:35]}", font=small, fill=(190, 190, 200))
    return im
rows = [(pl, row(pl)) for pl in cand]
for i in range(0, len(rows), 2):
    a = [r for _, r in rows[i:i + 2]]; H = sum(r.height for r in a) + 6 * (len(a) - 1)
    s = Image.new('RGB', (a[0].width, H), (70, 70, 80)); y = 0
    for r in a: s.paste(r, (0, y)); y += r.height + 6
    s.save(f'{OUT}/sheet{i // 2:02d}.jpg', quality=84)
for l in cand.values():
    for c in l: c.pop('im', None)
json.dump(cand, open(f'{OUT}/cand.json', 'w'), ensure_ascii=False, indent=0)
print('done')
