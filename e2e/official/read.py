# Opening hours and tickets as India's tourism ministry gives them (incredibleindia.gov.in), for the stops people plan.
# Only pages robots.txt allows, one at a time and slowly. First run lists what there is; the pages of our stops follow.
import json
import os
import re
import sys
import time
import urllib.robotparser

import requests
from bs4 import BeautifulSoup

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'facts'))
from places import P  # noqa: E402

OUT = os.environ.get('OUT', 'results')
os.makedirs(OUT, exist_ok=True)
UA = 'TripCompanionFacts/1.0 (https://github.com/AsDevil01/trip-companion)'
S = requests.Session()
S.headers.update({'User-Agent': UA})
SITE = 'https://www.incredibleindia.gov.in'

robots = urllib.robotparser.RobotFileParser()
r = S.get(f'{SITE}/robots.txt', timeout=40)
print('robots', r.status_code, r.text[:600].replace('\n', ' | '), flush=True)
robots.parse(r.text.splitlines() if r.status_code == 200 else [])
maps = re.findall(r'(?im)^sitemap:\s*(\S+)', r.text) or [f'{SITE}/sitemap.xml', f'{SITE}/sitemap_index.xml', f'{SITE}/en.sitemap.xml']
pages, seen = [], set()
todo = list(maps)
while todo and len(seen) < 60:
    m = todo.pop(0)
    if m in seen:
        continue
    seen.add(m)
    try:
        r = S.get(m, timeout=60)
    except Exception as e:  # noqa: BLE001
        print('map', m, str(e)[:100], flush=True)
        continue
    locs = re.findall(r'<loc>\s*([^<\s]+)\s*</loc>', r.text)
    print('map', r.status_code, m, len(locs), flush=True)
    for x in locs:
        (todo if x.endswith('.xml') else pages).append(x)
    time.sleep(1)
en = sorted({x for x in pages if '/en/' in x})
print('pages', len(pages), 'english', len(en), flush=True)
json.dump(en, open(f'{OUT}/pages.json', 'w'), indent=0)

STOP = {'the', 'of', 'at', 'in', 'and', 'a', 'to', 'sri', 'shri', 'st'}
tok = lambda s: [w for w in re.sub(r'[^a-z0-9]+', ' ', re.sub(r"['’.]", '', s.lower())).split() if w not in STOP]  # noqa: E731
index = [(set(tok(x.rstrip('/').split('/')[-1].replace('.html', ''))), x) for x in en]
want = {}
for place, v in P.items():
    if len(v['circles']) and v['circles'][0][1] > 98 or place in ('Sri Lanka', 'Maldives', 'Dubai', 'Kathmandu and Pokhara', 'Bhutan', 'Almaty'):
        continue
    for s in v['stops']:
        t = set(tok(s))
        if not t:
            continue
        near = set(tok(' '.join(v['pages']))) | set(tok(place))
        for w, url in index:
            if t <= w or (len(w) >= 2 and w <= t):
                path = set(tok(url))
                # The same name exists in many towns: the address has to name ours, unless the name is telling enough.
                if path & near or len(t) >= 3:
                    want.setdefault(url, []).append([place, s])
print('to read', len(want), flush=True)
out = {}
for i, (url, who) in enumerate(sorted(want.items())):
    if not robots.can_fetch(UA, url):
        print('robots says no', url, flush=True)
        continue
    try:
        r = S.get(url, timeout=60)
    except Exception as e:  # noqa: BLE001
        print('x', url, str(e)[:80], flush=True)
        continue
    if r.status_code != 200:
        print(r.status_code, url, flush=True)
        time.sleep(3)
        continue
    b = BeautifulSoup(r.text, 'html.parser')
    for t in b(['script', 'style', 'noscript']):
        t.extract()
    lines = [x for x in (re.sub(r'\s+', ' ', y).strip() for y in b.get_text('\n').split('\n')) if x]
    title = (b.find('h1').get_text(' ', strip=True) if b.find('h1') else '') or (b.title.get_text(strip=True) if b.title else '')
    bits = []
    for k, x in enumerate(lines):
        if re.search(r'timing|opening time|closing time|entry fee|entrance fee|ticket|closed on|holiday', x, re.I):
            bits += [y for y in lines[max(0, k - 1):k + 5] if y not in bits]
    out[url] = {'title': title[:140], 'for': who, 'bits': [x[:220] for x in bits[:24]]}
    if i % 25 == 0:
        print(i, url, title[:60], '|', ' / '.join(bits)[:160], flush=True)
        json.dump(out, open(f'{OUT}/read.json', 'w'), ensure_ascii=False, indent=0)
    time.sleep(1.3)
json.dump(out, open(f'{OUT}/read.json', 'w'), ensure_ascii=False, indent=0)
print('read', len(out), 'with something', sum(bool(x['bits']) for x in out.values()), flush=True)
