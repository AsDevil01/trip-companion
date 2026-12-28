# Fetches a few named files from Wikimedia Commons (e2e/cut/fetch.json), as they are, with who made them.
import json, os, re, sys, time, urllib.parse, urllib.request
if os.environ.get('SHARD', '0/1').split('/')[0] != '0': sys.exit()
OUT = os.path.join(os.environ.get('OUT', 'results'), 'raw'); os.makedirs(OUT, exist_ok=True)
UA = {'User-Agent': 'TripCompanionPhotos/1.0 (https://github.com/AsDevil01/trip-companion)'}
strip = lambda s: re.sub(r'\s+', ' ', __import__('html').unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()
def fetch(url, tries=16):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503): print(e.code, url[:120]); return None
            time.sleep(max(float(e.headers.get('retry-after') or 0), min(40, 2.5 * (k + 1))))
        except Exception: time.sleep(4)
meta = {}
for name, p in json.load(open(os.path.join(os.path.dirname(__file__), 'fetch.json'))).items():
    q = dict(action='query', format='json', formatversion=2, prop='imageinfo', iiprop='url|size|extmetadata', iiurlwidth=p.get('w', 1920), iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist|ImageDescription')
    if p.get('t'): q['titles'] = p['t']
    else: q.update(generator='search', gsrsearch=p['q'], gsrnamespace=6, gsrlimit=1)
    b = fetch('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(q))
    try:
        d = json.loads(b)['query']['pages'][0]; i = d['imageinfo'][0]; m = i.get('extmetadata', {}); g = lambda k: strip((m.get(k) or {}).get('value'))
        meta[name] = dict(t=d['title'], page=i['descriptionurl'], lic=g('LicenseShortName'), licurl=g('LicenseUrl'), by=g('Artist')[:120], desc=g('ImageDescription')[:200], w=i['width'], h=i['height'])
        open(f'{OUT}/{name}.jpg', 'wb').write(fetch(i.get('thumburl') if i['width'] > q['iiurlwidth'] else i['url'])); print(name, meta[name])
    except Exception as e: print(name, 'failed', e)
json.dump(meta, open(f'{OUT}/meta.json', 'w'), ensure_ascii=False, indent=0)
