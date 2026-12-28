# Cuts a photo into layers by distance, fills in what each layer hides behind the next, and packs them into one file.
# Used here and on GitHub's machine (which has the better filler).
import json, struct, io, os
import cv2, numpy as np
from PIL import Image

def smooth(a, b, x): t = np.clip((x - a) / (b - a + 1e-9), 0, 1); return t * t * (3 - 2 * t)
def load(d, id):
    f = cv2.cvtColor(cv2.imread(f'{d}/{id}.jpg'), cv2.COLOR_BGR2RGB); h, w = f.shape[:2]
    a = cv2.imread(f'{d}/{id}.a.png', 0).astype(np.float32) / 255
    z = cv2.imread(f'{d}/{id}.d.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535
    m = cv2.cvtColor(cv2.imread(f'{d}/{id}.m.png'), cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    s = cv2.imread(f'{d}/{id}.s.png', 0)
    return dict(f=f, a=a, z=np.clip(cv2.resize(z, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1), m=m, s=s, w=w, h=h)

def nearer(p, t, soft=.12):
    """How much each pixel belongs to what is nearer than t: crisp where there is a jump, melting where the ground runs on."""
    z = p['z']; W = p['w']; r = max(4, W // 240)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    hi = cv2.dilate(z, k); lo = cv2.erode(z, k)
    jump = smooth(.16, .42, (hi - lo) / np.maximum(hi, .04)) * ((hi > t) & (lo < t))
    jump = cv2.GaussianBlur(cv2.dilate(jump.astype(np.float32), k), (0, 0), r * .8)
    hard = (z > t).astype(np.float32)
    g = p['f'].astype(np.float32) / 255
    gf = cv2.ximgproc.guidedFilter(g, hard, r * 2, 2e-4) if hasattr(cv2, 'ximgproc') else cv2.GaussianBlur(hard, (0, 0), 1.2)
    crisp = smooth(.28, .72, gf)
    melt = smooth(t * (1 - soft), t * (1 + soft), z)
    return np.clip(crisp * jump + melt * (1 - jump), 0, 1).astype(np.float32)

def spread(img, mask, levels=9):
    """Fills where mask is 0 with a soft continuation of what is around it."""
    a = [(img * mask[..., None], mask)]
    for _ in range(levels):
        c, m = a[-1]
        if min(m.shape) < 4: break
        a.append((cv2.pyrDown(c), cv2.pyrDown(m)))
    c, m = a[-1]; out = c / np.maximum(m, 1e-4)[..., None] if c.ndim == 3 else c
    for c, m in a[-2::-1]:
        up = cv2.resize(out, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(m * 1.0, 0, 1)[..., None]
        out = np.where(m[..., None] > 1e-3, c / np.maximum(m, 1e-3)[..., None] * k + up * (1 - k), up)
    return out

def soft_fill(img, hole):
    m = 1 - hole.astype(np.float32); o = spread(img.astype(np.float32), m)
    n = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 1, img.shape[:2]).astype(np.float32), (0, 0), 1.4)[..., None] * 9
    return np.where(hole[..., None] > 0, np.clip(o + n, 0, 255), img).astype(np.uint8)

def layers(p, c, fill=soft_fill):
    """c: cuts [t…] from far to near. Gives back [(rgb, alpha)…] from far to near."""
    ts = c['cuts']; f = p['f']; land = p['a']; W = p['w']; r = max(3, W // 360)
    near = [np.ones_like(land)] + [nearer(p, t, c.get('soft', .12)) for t in ts] + [np.zeros_like(land)]
    for k in range(1, len(near)): near[k] = np.minimum(near[k], near[k - 1])
    out = []
    for k in range(len(ts) + 1):
        own, nxt = near[k], near[k + 1]
        hole = cv2.dilate((nxt > .03).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
        rgb = f
        a = own * land
        if hole.any() and k < len(ts):
            # The sky line carries on behind whatever stands in front of it.
            top = land * own
            keep = 1 - hole.astype(np.float32)
            line = spread(np.repeat(top[..., None], 3, 2).astype(np.float32), keep)[..., 0]
            line = smooth(.36, .64, cv2.GaussianBlur(line, (0, 0), r * 1.2))
            a = np.where(hole > 0, line, top)
            ground = (1 - hole) * (land > .5) * (own > .5)
            base = np.where((land > .5)[..., None], f, spread(f.astype(np.float32), ((land > .6) & (hole == 0)).astype(np.float32)).astype(np.uint8)) if (land < .5).any() else f
            rgb = fill(base.astype(np.uint8), hole)
        out.append((rgb.astype(np.uint8), np.clip(a, 0, 1)))
    return out

def crop(a, pad=3):
    ys, xs = np.where(a > .012)
    if not len(ys): return None
    h, w = a.shape; return max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad)

def pack(p, c, ls, facts, out, q=80, flat=None):
    W, H = p['w'], p['h']; blobs = []; parts = []; off = 0
    zs = c.get('z') or [round(v, 3) for v in np.linspace(.26, .92 if len(ls) > 2 else .6, len(ls))]
    for i, (rgb, a) in enumerate(ls):
        b = crop(a)
        if b is None: continue
        x0, y0, x1, y1 = b; im = Image.fromarray(np.dstack([rgb, (a * 255 + .5).astype(np.uint8)])[y0:y1, x0:x1], 'RGBA')
        s = c.get('scale', [1] * len(ls))[i]
        if s != 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        o = io.BytesIO(); im.save(o, 'WEBP', quality=c.get('q', q), alpha_quality=85, method=6); d = o.getvalue()
        parts.append(dict(o=off, n=len(d), z=zs[i], at=[round(x0 / W, 5), round(1 - y1 / H, 5), round((x1 - x0) / W, 5), round((y1 - y0) / H, 5)], **({'haze': c['haze'][i]} if c.get('haze') and c['haze'][i] else {})))
        blobs.append(d); off += len(d)
    mw = 320; mh = round(H * mw / W); m = cv2.resize(p['m'], (mw, mh), interpolation=cv2.INTER_AREA)
    z = cv2.resize(np.sqrt(np.clip(p['z'], 0, 1)), (mw, mh), interpolation=cv2.INTER_AREA); la = cv2.resize(p['a'], (mw, mh), interpolation=cv2.INTER_AREA)
    mm = np.dstack([z, np.clip(m[..., 0] * 1.15 - .08, 0, 1) * la, np.clip(m[..., 1] * 1.2 - .1, 0, 1)])
    if c.get('dry'): mm[..., 2] = 0
    if c.get('unlit'): mm[..., 1] = 0
    o = io.BytesIO(); Image.fromarray((mm * 255).astype(np.uint8)).save(o, 'WEBP', quality=82, method=6); d = o.getvalue()
    facts = dict(facts, w=W, h=H, parts=parts, map=[off, len(d)]); blobs.append(d)
    head = json.dumps(facts, ensure_ascii=False, separators=(',', ':')).encode()
    with open(out, 'wb') as fo: fo.write(b'TCP1' + struct.pack('>I', len(head)) + head + b''.join(blobs))
    return dict(size=os.path.getsize(out), parts=[(x['n'] // 1024, x['z']) for x in parts], map=len(d))
