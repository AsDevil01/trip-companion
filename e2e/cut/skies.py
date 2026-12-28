# Real skies for the pictures (and a moon): looks for openly licensed photos of clouds and lays them out to choose from.
import io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont
if os.environ.get('SHARD', '0/1').split('/')[0] != '0': sys.exit()
OUT = os.path.join(os.environ.get('OUT', 'results'), 'skies'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'TripCompanionPhotos/1.0 (https://github.com/AsDevil01/trip-companion)'}
strip = lambda s: re.sub(r'\s+', ' ', __import__('html').unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()
def fetch(url, tries=16):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503): print(e.code, url[:100]); return None
            time.sleep(max(float(e.headers.get('retry-after') or 0), min(40, 2.5 * (k + 1))))
        except Exception: time.sleep(4)
Q = {'wisps': ['cirrus clouds blue sky', 'cirrus fibratus', 'cirrocumulus clouds sky', 'wispy clouds blue sky'],
     'heaps': ['cumulus humilis clouds blue sky', 'cumulus mediocris sky', 'fair weather cumulus clouds horizon', 'cumulus clouds over sea horizon'],
     'lid': ['stratocumulus clouds sky', 'overcast sky clouds grey', 'altostratus sky', 'monsoon clouds sky'],
     'moon': ['full moon NASA', 'Full Moon Luna', 'moon nearside LRO']}
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 11); cand = {}
for kind, qs in Q.items():
    got = {}
    for q in (qs if kind != 'moon' else []):
        for extra in ('', ' haswbstatement:P6731=Q63348049|P6731=Q63348069'):
            p = dict(action='query', format='json', formatversion=2, generator='search', gsrsearch=q + extra + ' filetype:bitmap filew:>1900', gsrnamespace=6, gsrlimit=16, prop='imageinfo', iiprop='url|size|mime|extmetadata', iiurlwidth=500, iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist')
            b = fetch('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p)); time.sleep(1)
            for g in sorted(((json.loads(b).get('query') or {}).get('pages', []) if b else []), key=lambda g: g.get('index', 99)):
                i = g['imageinfo'][0]; m = i.get('extmetadata', {}); lic = strip((m.get('LicenseShortName') or {}).get('value'))
                if not re.match(r'^(cc0|public domain|pd|cc by(-sa)? \d)', lic, re.I) or g['title'] in got or (kind != 'moon' and i['width'] / i['height'] < 1.2): continue
                got[g['title']] = dict(t=g['title'], w=i['width'], h=i['height'], lic=lic, by=strip((m.get('Artist') or {}).get('value'))[:80], thumb=i['thumburl'], page=i['descriptionurl'])
    l = list(got.values())[:24]; print(kind, len(got))
    im = Image.new('RGB', (6 * 262, 4 * 190), (24, 24, 28)); d = ImageDraw.Draw(im)
    for k, c in enumerate(l):
        b = fetch(c['thumb'])
        if not b: continue
        t = Image.open(io.BytesIO(b)).convert('RGB'); r = max(258 / t.width, 172 / t.height); t = t.resize((round(t.width * r), round(t.height * r))); x, y = k % 6 * 262, k // 6 * 190
        im.paste(t.crop((0, 0, 258, 172)), (x, y)); d.text((x + 2, y + 173), f"{k} {c['lic'][:14]} {c['t'][5:32]}", font=font, fill=(220, 220, 230))
    im.save(f'{OUT}/{kind}.jpg', quality=84); cand[kind] = l
json.dump(cand, open(f'{OUT}/cand.json', 'w'), ensure_ascii=False, indent=0)
