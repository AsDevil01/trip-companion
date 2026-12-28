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

def behind(top, hole, r):
    """The land's edge where something nearer hides it: carried across from where it can be seen on either side."""
    H, W = top.shape; solid = (top > .5) & (hole == 0); sky = (top <= .5) & (hole == 0); g = 2 * r + 2
    # A real edge has open sky just above it.
    above = np.zeros_like(sky); above[g:] = sky[:-g]
    edge = solid & above; first = np.where(edge.any(0), edge.argmax(0), -1).astype(np.float32)
    # Where only a gap lower down shows an edge, there may be land hidden higher up: trust the highest solid point.
    x = np.arange(W); known = first >= 0
    # Right beside the thing in front, the edge is often its own fringe: step back a little.
    near = cv2.dilate((hole.any(0)).astype(np.uint8)[None], np.ones((1, 2 * r + 1), np.uint8))[0] > 0
    calm = known & ~near if (known & ~near).sum() > W * .02 else known
    if calm.sum() < 4: return (cv2.GaussianBlur((spread(np.repeat(top[..., None], 3, 2).astype(np.float32), 1 - hole.astype(np.float32))[..., 0] > .5).astype(np.float32), (0, 0), 1.2))
    base = np.interp(x, x[calm], cv2.GaussianBlur(first[calm][None], (0, 0), 2)[0])
    line = np.where(known & ~near, first, base)
    # A straight join would look drawn with a ruler.
    w = cv2.GaussianBlur(np.random.default_rng(7).normal(0, 1, (1, W)).astype(np.float32), (0, 0), W / 90)[0]; w = w / (np.abs(w).max() + 1e-6) * H * .006
    line = cv2.GaussianBlur((line + np.where(known & ~near, 0, w)).astype(np.float32)[None], (0, 0), 1.5)[0]
    y = np.arange(H, dtype=np.float32)[:, None]
    return np.clip((y - line[None]) / 2.4 + .5, 0, 1)

def layers(p, c, fill=soft_fill):
    """c: cuts [t…] from far to near. Gives back [(rgb, alpha)…] from far to near."""
    if 'cuts' not in c: c['cuts'] = auto(p)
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
            a = np.where(hole > 0, behind(top, hole, r), top)
            base = np.where((land > .5)[..., None], f, spread(f.astype(np.float32), ((land > .6) & (hole == 0)).astype(np.float32)).astype(np.uint8)) if (land < .5).any() else f
            rgb = fill(base.astype(np.uint8), hole)
        if k < len(ts):
            # Crumbs of the nearer thing left hanging in the sky.
            n, lab, st, _ = cv2.connectedComponentsWithStats((a > .2).astype(np.uint8), connectivity=8)
            if n > 2:
                big = st[1:, 4].max(); bad = [i for i in range(1, n) if st[i, 4] < big * .015]
                a = np.where(cv2.dilate(np.isin(lab, bad).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, 0, a)
        out.append((rgb.astype(np.uint8), np.clip(a, 0, 1)))
    return out

def tidy(p, c, fill=None):
    """Takes out what doesn't belong: specks and wires left in the sky, and anything the list says to wipe or paint over."""
    W, H = p['w'], p['h']; a = p['a']
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > .25).astype(np.uint8), connectivity=8)
    if n > 2:
        big = st[1:, 4].max(); small = np.isin(lab, [i for i in range(1, n) if st[i, 4] < min(big * .02, W * H * c.get('speck', .0012)) and st[i, 1] + st[i, 3] < H * .97])
        a[cv2.dilate(small.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = 0
    # Hairlines against the sky: wires, not twigs, so only when the list says there are some.
    if c.get('wires'):
        r = c['wires'] if c['wires'] > 1 else 5; k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r)); o = cv2.dilate(cv2.morphologyEx(a, cv2.MORPH_OPEN, k), np.ones((3, 3), np.uint8)); p['a'] = a = np.minimum(a, o)
    for x0, y0, x1, y1 in c.get('wipe', []):
        X0, Y0, X1, Y1 = round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H); a[Y0:Y1, X0:X1] = 0
    if c.get('paint'):
        m = np.zeros((H, W), np.uint8)
        for x0, y0, x1, y1 in c['paint']: cv2.rectangle(m, (round(x0 * W), round(y0 * H)), (round(x1 * W), round(y1 * H)), 1, -1)
        p['f'] = (fill or soft_fill)(p['f'], m)
        # What was painted over is as far away as what is around it.
        z = spread(np.repeat(p['z'][..., None], 3, 2), 1 - cv2.dilate(m, np.ones((9, 9), np.uint8)).astype(np.float32))[..., 0]; p['z'] = np.where(m > 0, z, p['z']).astype(np.float32)
    return p

def auto(p, most=3):
    """Where to cut: the distances most outlines jump across and little ground passes through."""
    s = 450 / p['w']; sz = (450, round(p['h'] * s))
    u = np.sqrt(cv2.resize(p['z'], sz, interpolation=cv2.INTER_AREA)); la = cv2.resize(p['a'], sz, interpolation=cv2.INTER_AREA) > .5
    k = np.ones((5, 5), np.uint8); hi = cv2.dilate(np.where(la, u, 0), k); lo = cv2.erode(np.where(la, u, 1), k)
    jump = (hi - lo) > .055; T = np.arange(.12, .97, .01); sc = []
    for t in T:
        J = ((lo < t) & (hi > t) & jump & la) * np.clip((hi - lo - .055) * 6, 0, 1); M = (np.abs(u - t) < .012) & ~jump & la
        far = (la & (u < t)).mean(); nr = (la & (u >= t)).mean(); sc.append(J.sum() / (M.sum() * .5 + 140) * (1 if min(far, nr) > .012 else 0))
    sc = np.array(sc); got = []
    for i in np.argsort(-sc):
        if sc[i] < max(.18, sc.max() * .12) or len(got) >= most: break
        if all(abs(T[i] - g) > .1 for g in got): got.append(float(T[i]))
    return sorted(round(g * g, 4) for g in got)

def skyline(p, n=24):
    """How high the land reaches, up from the bottom, 0..1, in n places from left to right."""
    a = cv2.resize(p['a'], (n * 8, 400), interpolation=cv2.INTER_AREA) > .5
    top = np.where(a.any(0), 1 - a.argmax(0) / 400, 0); return [round(float(top[i * 8:i * 8 + 8].max()), 3) for i in range(n)]

def facts(id, c, meta, p):
    line = skyline(p); ar = p['h'] / p['w']; cx = c.get('cx', .5); wide = c.get('wide', 1.35)
    near = [v for i, v in enumerate(line) if abs((i + .5) / len(line) - cx) < .43 / wide]
    peak = c.get('peak', max(near)); low = sorted(line)[len(line) // 5]
    hor = c.get('hor', min(low, peak)); base = c.get('at', min(hor, .5)); foot = c.get('top', .72) - (peak - base) * wide * ar
    f = dict(id=id, at=[cx, round(base, 4)], wide=wide, foot=round(foot, 4), peak=round(peak, 4), hor=round(hor, 4), line=line, by=c.get('by') or meta['by'], lic=meta['lic'], page=meta['page'], what=c.get('what') or meta['t'][5:].rsplit('.', 1)[0])
    for k in ('flood', 'base', 'water', 'mist', 'birds', 'faces', 'moon'):
        if k in c: f[k] = c[k]
    return f

def crop(a, pad=3):
    ys, xs = np.where(a > .012)
    if not len(ys): return None
    h, w = a.shape; return max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad)

def pack(p, c, ls, facts, out, q=80, scale=1):
    W, H = p['w'], p['h']; blobs = []; parts = []; off = 0
    zs = c.get('z') or [round(v, 3) for v in np.linspace(.26, .92 if len(ls) > 2 else .6, len(ls))]
    for i, (rgb, a) in enumerate(ls):
        b = crop(a)
        if b is None: continue
        x0, y0, x1, y1 = b; im = Image.fromarray(np.dstack([rgb, (a * 255 + .5).astype(np.uint8)])[y0:y1, x0:x1], 'RGBA')
        s = scale * c.get('scale', [1] * len(ls))[i]
        if s != 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        o = io.BytesIO(); im.save(o, 'WEBP', quality=q, alpha_quality=85, method=6); d = o.getvalue()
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
