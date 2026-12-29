# Opening hours, closed days and tickets for the stops people plan, from open data: Wikivoyage (CC BY-SA), OpenStreetMap
# (ODbL) and Wikidata (CC0). Writes one raw file per place; sorting and checking happens afterwards.
import json
import os
import re
import sys
import time

import mwparserfromhell
import requests

sys.path.insert(0, os.path.dirname(__file__))
from places import P  # noqa: E402

OUT = os.environ.get('OUT', 'results')
UA = {'User-Agent': 'TripCompanionFacts/1.0 (https://github.com/AsDevil01/trip-companion)'}
os.makedirs(f'{OUT}/raw', exist_ok=True)
S = requests.Session()
S.headers.update(UA)
only = [x.strip() for x in os.environ.get('ONLY', '').split(',') if x.strip()]


def slug(name):
    return re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')


def get(url, tries=4, **kw):
    for i in range(tries):
        try:
            r = S.get(url, timeout=60, **kw)
            if r.status_code == 200:
                return r.json()
            print('  ', r.status_code, url[:70], flush=True)
            time.sleep(5 * (i + 1) if r.status_code in (429, 503, 504) else 2)
        except Exception as e:  # noqa: BLE001
            print('  ', str(e)[:120], flush=True)
            time.sleep(4)
    return None


WV = 'https://en.wikivoyage.org/w/api.php'
BIG = {'Mumbai', 'Delhi', 'Kolkata', 'Chennai', 'Hyderabad', 'Bengaluru', 'Kochi', 'Bangkok', 'Singapore', 'Dubai', 'Vietnam', 'Pune', 'Jaipur', 'Ahmedabad', 'Kathmandu and Pokhara', 'Sri Lanka'}


def voyage(name, pages):
    titles = list(dict.fromkeys(pages))
    if name in BIG:
        for t in [x for x in pages if '/' not in x][:8]:
            d = get(WV, params={'action': 'query', 'list': 'allpages', 'apprefix': f'{t}/', 'aplimit': 60, 'apfilterredir': 'nonredirects', 'format': 'json', 'formatversion': 2})
            titles += [x['title'] for x in (d or {}).get('query', {}).get('allpages', [])]
            time.sleep(0.2)
    titles = list(dict.fromkeys(titles))
    out = []
    seen = []
    for i in range(0, len(titles), 20):
        d = get(WV, params={'action': 'query', 'prop': 'revisions', 'rvslots': 'main', 'rvprop': 'content|timestamp', 'titles': '|'.join(titles[i:i + 20]), 'redirects': 1, 'format': 'json', 'formatversion': 2})
        for pg in (d or {}).get('query', {}).get('pages', []):
            if pg.get('missing') or not pg.get('revisions'):
                continue
            rev = pg['revisions'][0]
            seen.append(pg['title'])
            code = mwparserfromhell.parse(rev['slots']['main']['content'])
            for t in code.filter_templates():
                kind = str(t.name).strip().lower()
                if kind == 'listing' and t.has('type'):
                    kind = str(t.get('type').value).strip().lower()
                if kind not in ('see', 'do', 'buy', 'listing', 'go', 'other', 'learn'):
                    continue
                f = {}
                for k in ('name', 'alt', 'lat', 'long', 'hours', 'price', 'url', 'lastedit', 'wikidata', 'phone', 'content'):
                    if t.has(k):
                        v = t.get(k).value.strip_code().strip()
                        if v:
                            f[k] = v[:400]
                if f.get('name') and (f.get('hours') or f.get('price')):
                    out.append({**f, 'kind': kind, 'page': pg['title'], 'page_edit': rev['timestamp'][:10]})
        time.sleep(0.3)
    return out, seen


OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']


def osm(circles):
    out = {}
    for lat, lon, km in circles:
        a = f'(around:{int(km * 1000)},{lat},{lon})'
        q = f"""[out:json][timeout:170];
(
  nwr{a}["name"]["opening_hours"]["tourism"~"^(attraction|museum|gallery|zoo|theme_park|aquarium|viewpoint|artwork|information)$"];
  nwr{a}["name"]["opening_hours"]["historic"];
  nwr{a}["name"]["opening_hours"]["leisure"~"^(park|garden|nature_reserve|water_park|amusement_arcade)$"];
  nwr{a}["name"]["opening_hours"]["amenity"~"^(place_of_worship|theatre|planetarium|monastery|arts_centre|marketplace)$"];
  nwr{a}["name"]["opening_hours"]["natural"];
  nwr{a}["name"]["opening_hours"]["waterway"];
  nwr{a}["name"]["opening_hours"]["boundary"~"^(national_park|protected_area)$"];
  nwr{a}["name"]["opening_hours"]["man_made"~"^(lighthouse|tower|bridge|pier)$"];
  nwr{a}["name"]["opening_hours"]["aerialway"];
  nwr{a}["name"]["fee"]["tourism"~"^(attraction|museum|gallery|zoo|theme_park|aquarium|viewpoint)$"];
  nwr{a}["name"]["fee"]["historic"];
  nwr{a}["name"]["fee"]["leisure"~"^(park|garden|nature_reserve|water_park)$"];
  nwr{a}["name"]["fee"]["natural"];
  nwr{a}["name"]["charge"]["tourism"];
  nwr{a}["name"]["charge"]["historic"];
  nwr{a}["name"]["charge"]["leisure"];
);
out meta center;"""
        done = False
        for i in range(6):
            try:
                r = S.post(OVERPASS[i % len(OVERPASS)], data={'data': q}, timeout=200)
                if r.status_code == 200:
                    for e in r.json().get('elements', []):
                        t = e.get('tags', {})
                        c = e.get('center') or e
                        keep = {k: v[:300] for k, v in t.items() if k in ('name', 'name:en', 'alt_name', 'alt_name:en', 'official_name', 'old_name', 'short_name', 'loc_name', 'int_name', 'opening_hours', 'fee', 'charge', 'website', 'contact:website', 'wikidata', 'wikipedia', 'check_date', 'check_date:opening_hours', 'opening_hours:url', 'tourism', 'historic', 'leisure', 'natural', 'amenity', 'waterway', 'religion', 'access', 'toll', 'fee:conditional', 'description', 'note')}
                        out[f"{e['type']}/{e['id']}"] = {**keep, 'id': f"{e['type']}/{e['id']}", 'lat': c.get('lat'), 'lon': c.get('lon'), 'edited': (e.get('timestamp') or '')[:10]}
                    done = True
                    break
                print('   overpass', r.status_code, flush=True)
            except Exception as e:  # noqa: BLE001
                print('   overpass', str(e)[:100], flush=True)
            time.sleep(12 * (i + 1))
        if not done:
            print('   gave up on', lat, lon, flush=True)
        time.sleep(2)
    return list(out.values())


def wikidata(circles):
    out = {}
    for lat, lon, km in circles:
        q = f"""SELECT ?item ?itemLabel ?coord ?openLabel ?closedLabel ?fee ?unitLabel ?otLabel ?ctLabel ?site (GROUP_CONCAT(DISTINCT ?alias;separator="|") AS ?aliases) WHERE {{
  SERVICE wikibase:around {{ ?item wdt:P625 ?coord . bd:serviceParam wikibase:center "Point({lon} {lat})"^^geo:wktLiteral ; wikibase:radius "{km}" . }}
  FILTER(EXISTS {{ ?item wdt:P3026 [] }} || EXISTS {{ ?item wdt:P3025 [] }} || EXISTS {{ ?item wdt:P2555 [] }} || EXISTS {{ ?item wdt:P8626 [] }})
  OPTIONAL {{ ?item wdt:P3025 ?open }} OPTIONAL {{ ?item wdt:P3026 ?closed }}
  OPTIONAL {{ ?item p:P2555/psv:P2555 [ wikibase:quantityAmount ?fee ; wikibase:quantityUnit ?unit ] }}
  OPTIONAL {{ ?item wdt:P8626 ?ot }} OPTIONAL {{ ?item wdt:P8627 ?ct }} OPTIONAL {{ ?item wdt:P856 ?site }}
  OPTIONAL {{ ?item skos:altLabel ?alias FILTER(LANG(?alias)="en") }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}} GROUP BY ?item ?itemLabel ?coord ?openLabel ?closedLabel ?fee ?unitLabel ?otLabel ?ctLabel ?site LIMIT 500"""
        d = get('https://query.wikidata.org/sparql', params={'query': q, 'format': 'json'})
        for b in (d or {}).get('results', {}).get('bindings', []):
            v = {k: x['value'][:300] for k, x in b.items()}
            key = v['item'].rsplit('/', 1)[-1]
            row = out.setdefault(key, {'id': key, 'name': v.get('itemLabel'), 'coord': v.get('coord'), 'site': v.get('site'), 'aliases': v.get('aliases'), 'open': [], 'closed': [], 'fees': [], 'from': [], 'to': []})
            for k, f in (('openLabel', 'open'), ('closedLabel', 'closed'), ('otLabel', 'from'), ('ctLabel', 'to')):
                if v.get(k) and v[k] not in row[f]:
                    row[f].append(v[k])
            if v.get('fee'):
                x = f"{v['fee']} {v.get('unitLabel', '')}"
                if x not in row['fees']:
                    row['fees'].append(x)
        time.sleep(1)
    return list(out.values())


for name, x in P.items():
    if only and slug(name) not in only:
        continue
    t0 = time.time()
    wv, seen = voyage(name, x['pages'])
    wd = wikidata(x['circles'])
    om = osm(x['circles'])
    json.dump({'place': name, 'on': time.strftime('%Y-%m-%d'), 'pages': seen, 'voyage': wv, 'wikidata': wd, 'osm': om}, open(f'{OUT}/raw/{slug(name)}.json', 'w'), ensure_ascii=False, indent=0)
    print(f'{name}: wikivoyage {len(wv)} from {len(seen)} pages, wikidata {len(wd)}, osm {len(om)}, {time.time() - t0:.0f}s', flush=True)
