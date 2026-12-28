# Reads each chosen photo: how far away everything is, what it is (sky, water, buildings), and where the sky line runs.
# e2e/photos/pick.json: { id: { t: "File:…", crop?: [x0,y0,x1,y1], w?: 1800 } }
import hashlib, io, json, os, re, sys, time, urllib.parse, urllib.request
import cv2, numpy as np, torch
from PIL import Image, ImageOps, ImageCms
from transformers import AutoImageProcessor, AutoModelForDepthEstimation, UperNetForSemanticSegmentation

Image.MAX_IMAGE_PIXELS = None
here = os.path.dirname(__file__)
OUT = os.path.join(os.environ.get('OUT', 'results'), 'look'); os.makedirs(OUT, exist_ok=True)
slug = lambda s: s.replace('any:', '').replace(' ', '-')
UA = {'User-Agent': 'TripCompanionPhotos/1.0 (https://github.com/AsDevil01/trip-companion)'}
pick = json.load(open(f'{here}/conf.json' if os.path.exists(f'{here}/conf.json') else f'{here}/pick.json'))
shard = os.environ.get('SHARD', '0/1').split('/')
ids = [i for k, i in enumerate(pick) if k % int(shard[1]) == int(shard[0])]

def fetch(url, tries=6):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503): print('  http', e.code, url[:120]); return None
            time.sleep(float(e.headers.get('retry-after') or 0) or 6 * (k + 1))
        except Exception as e: print('  ', e); time.sleep(4)
strip = lambda s: re.sub(r'\s+', ' ', __import__('html').unescape(re.sub(r'<[^>]+>', '', s or ''))).strip()
def info(t, w):
    p = dict(action='query', format='json', formatversion=2, titles=t, prop='imageinfo', iiprop='url|size|sha1|extmetadata', iiurlwidth=w, iiextmetadatafilter='LicenseShortName|LicenseUrl|Artist|ImageDescription|DateTimeOriginal|ObjectName|Credit')
    d = json.loads(fetch('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p)))['query']['pages'][0]
    i = d['imageinfo'][0]; m = i.get('extmetadata', {}); g = lambda k: strip((m.get(k) or {}).get('value'))
    return dict(t=d['title'], w=i['width'], h=i['height'], url=i['url'], thumb=i.get('thumburl'), tw=i.get('thumbwidth'), page=i['descriptionurl'], lic=g('LicenseShortName'), licurl=g('LicenseUrl'), by=g('Artist'), desc=g('ImageDescription')[:300], date=g('DateTimeOriginal'), sha1=i['sha1'])

dn = 'depth-anything/Depth-Anything-V2-Small-hf'
dproc = AutoImageProcessor.from_pretrained(dn); dnet = AutoModelForDepthEstimation.from_pretrained(dn).eval()
sn = 'openmmlab/upernet-convnext-small'
sproc = AutoImageProcessor.from_pretrained(sn); snet = UperNetForSemanticSegmentation.from_pretrained(sn).eval()

def depth(im, side):
    w, h = im.size; s = side / max(w, h); x = im.resize((max(14, round(w * s / 14) * 14), max(14, round(h * s / 14) * 14)), Image.LANCZOS)
    with torch.no_grad(): d = dnet(**dproc(images=x, return_tensors='pt', do_resize=False)).predicted_depth[0].numpy()
    return cv2.resize(d, im.size, interpolation=cv2.INTER_CUBIC)

def matte(im, sky, d):
    """How much of each pixel is sky, from what colour the sky is just there. im: float 0..1, sky: probability 0..1."""
    H, W = sky.shape
    core = ((sky > .9) & (d < .05)).astype(np.uint8); land = ((sky < .06) & (d > .008)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(core); keep = np.isin(lab, [i for i in range(1, n) if st[i, 4] > H * W * .0006]); core = (keep & (core > 0)).astype(np.uint8)
    r = max(3, round(W / 260)); k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    core = cv2.erode(core, k); land = cv2.erode(land, k)
    if core.sum() < 50: return np.zeros((H, W), np.float32), im
    # The sky's colour everywhere, spread from where it is certain; the land's colour likewise.
    def spread(mask, sig):
        out = np.zeros_like(im); wsum = np.zeros((H, W), np.float32)
        m = mask.astype(np.float32); acc = None
        for s in sig:
            f = max(1, int(s / 3)); sm = (max(2, W // f), max(2, H // f))
            a = cv2.resize(im * m[..., None], sm, interpolation=cv2.INTER_AREA); b = cv2.resize(m, sm, interpolation=cv2.INTER_AREA)
            a = cv2.GaussianBlur(a, (0, 0), s / f); b = cv2.GaussianBlur(b, (0, 0), s / f)
            a = cv2.resize(a, (W, H), interpolation=cv2.INTER_LINEAR); b = cv2.resize(b, (W, H), interpolation=cv2.INTER_LINEAR)
            need = np.clip(1 - wsum, 0, 1); take = need * np.clip(b * 40, 0, 1)
            out += take[..., None] * (a / np.maximum(b, 1e-5)[..., None]); wsum += take
        return out / np.maximum(wsum, 1e-4)[..., None]
    B = spread(core, [r * 2.0, r * 6.0, r * 24.0, r * 90.0]); F = spread(land, [r * 1.2, r * 4.0, r * 16.0, r * 80.0])
    v = B - F; a = ((im - F) * v).sum(2) / np.maximum((v * v).sum(2), 2e-3); a = np.clip(a, 0, 1)
    # Close to the sky's own colour is sky, whatever the land behind it looks like.
    apart = np.clip((np.sqrt((v * v).sum(2)) - .1) / .16, 0, 1); apart = cv2.GaussianBlur(apart, (0, 0), r * 2.)
    dist = np.sqrt(((im - B) ** 2).sum(2)); near = np.exp(-(dist / .06) ** 2) * apart
    a = np.maximum(a * .85, near)
    known = np.full((H, W), -1, np.float32); known[core > 0] = 1; known[land > 0] = 0
    band = known < 0
    # Gaps between leaves well inside the trees: only when they are plainly sky.
    out = np.where(known == 1, 1, np.where(known == 0, 0, a)).astype(np.float32)
    prior = cv2.GaussianBlur(sky, (0, 0), r * .8)
    out = np.where(band, np.clip(out * 1.18 - .07, 0, 1) * np.clip(prior * 3.2, 0, 1) + (1 - np.clip(prior * 3.2, 0, 1)) * np.where(near > .8, near, 0), out)
    up = cv2.dilate(core, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (8 * r + 1, 8 * r + 1)))
    out = np.where((known == 0) & (up > 0) & (near > .86), near, out)
    plain = cv2.GaussianBlur(np.clip((sky - .3) / .4, 0, 1), (0, 0), r * .9)
    out = out * apart + plain * (1 - apart)
    return out.astype(np.float32), B

meta = {}
for id in ids:
    t0 = time.time(); p = pick[id]; W0 = p.get('w', 1800)
    cx = p.get('crop', [0, 0, 1, 1]); need = W0 / (cx[2] - cx[0])
    try:
        i = info(p['t'], 3840 if need > 1930 else 1920)
        big = i['w'] > (i['tw'] or 0)
        b = fetch(i['thumb']) if big and i['thumb'] else fetch(i['url'])
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(b)))
        icc = im.info.get('icc_profile')
        if icc:
            try: im = ImageCms.profileToProfile(im.convert('RGB'), ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
            except Exception as e: print('  profile', e)
        im = im.convert('RGB')
        if p.get('turn'): im = im.rotate(p['turn'], Image.BICUBIC, expand=False)
        w, h = im.size; im = im.crop((round(cx[0] * w), round(cx[1] * h), round(cx[2] * w), round(cx[3] * h)))
        if p.get('flip'): im = ImageOps.mirror(im)
        if im.width > W0: im = im.resize((W0, round(im.height * W0 / im.width)), Image.LANCZOS)
        w, h = im.size
        # Twice, near and far: the big view for the order of things, the close one for their edges.
        a = depth(im, 770); c = depth(im, 1288)
        A = np.stack([a.ravel(), np.ones(a.size)], 1)[::97]; k = np.linalg.lstsq(np.stack([c.ravel()[::97], np.ones(len(A))], 1), a.ravel()[::97], rcond=None)[0]
        c2 = c * k[0] + k[1]; s = w / 60
        d = cv2.GaussianBlur(a, (0, 0), s) + c2 - cv2.GaussianBlur(c2, (0, 0), s)
        x = im.resize((round(w * 640 / max(w, h)), round(h * 640 / max(w, h))), Image.LANCZOS) if max(w, h) > 640 else im
        with torch.no_grad(): lg = snet(**sproc(images=x, return_tensors='pt')).logits[0].softmax(0)
        cls = cv2.resize(lg.argmax(0).numpy().astype(np.uint8), (w // 3, h // 3), interpolation=cv2.INTER_NEAREST)
        g = lambda k: cv2.resize(sum(lg[j] for j in k).numpy(), (w, h), interpolation=cv2.INTER_LINEAR)
        sky = g([2]); far = d[sky > .92]; zero = np.percentile(far, 80) if far.size > w * h * .01 else np.percentile(d, .2)
        d = np.clip((d - zero) / max(1e-6, np.percentile(d, 99.9) - zero), 0, 1).astype(np.float32)
        water = g([21, 26, 60, 128, 113, 109]); built = g([1, 25, 48, 84, 0, 61, 79, 85, 42])
        rgb = np.asarray(im, np.float32) / 255
        al, B = matte(rgb, sky, d)
        # Taken out of the sky, edge pixels lose the sky's colour too.
        land = 1 - al; f = np.where((land > .02)[..., None], (rgb - al[..., None] * B) / np.maximum(land, .02)[..., None], rgb)
        f = np.clip(np.where((land > .97)[..., None], rgb, f), 0, 1)
        Image.fromarray((f * 255 + .5).astype(np.uint8)).save(f'{OUT}/{slug(id)}.jpg', quality=93, subsampling=0)
        im.resize((900, round(h * 900 / w)), Image.LANCZOS).save(f'{OUT}/{slug(id)}.o.jpg', quality=84)
        Image.fromarray((land * 255 + .5).astype(np.uint8)).save(f'{OUT}/{slug(id)}.a.png')
        dw = 900; cv2.imwrite(f'{OUT}/{slug(id)}.d.png', (cv2.resize(d, (dw, round(h * dw / w)), interpolation=cv2.INTER_AREA) * 65535).astype(np.uint16))
        cv2.imwrite(f'{OUT}/{slug(id)}.s.png', cls)
        m3 = np.stack([built, water, sky], 2); cv2.imwrite(f'{OUT}/{slug(id)}.m.png', (cv2.resize(m3, (600, round(h * 600 / w)), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8)[..., ::-1])
        i['size'] = [w, h]; meta[slug(id)] = i
        print(id, w, h, f'{time.time() - t0:.0f}s', i['lic'], '|', i['by'][:50], '|', i['t'], flush=True)
    except Exception as e:
        import traceback; traceback.print_exc(); print(id, 'FAILED', e, flush=True)
json.dump(meta, open(f'{OUT}/meta.{shard[0]}.json', 'w'), ensure_ascii=False, indent=0)
