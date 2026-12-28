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
    s = cv2.imread(f'{d}/{id}.s.png', 0); b = cv2.imread(f'{d}/{id}.b.png')
    if b is not None: b = cv2.resize(cv2.cvtColor(b, cv2.COLOR_BGR2RGB), (w, h), interpolation=cv2.INTER_LINEAR)
    return dict(b=b, f=f, a=a, z=np.clip(cv2.resize(z, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1), m=m, s=s, w=w, h=h)

def unmix(p):
    """Edge pixels are part sky: take the photo's own sky colour out of them, so they sit on any sky."""
    if p.get('b') is None: return p
    f = p['f'].astype(np.float32); a = p['a'][..., None]; B = p['b'].astype(np.float32)
    p['f'] = np.where(a > .97, f, np.where(a > .02, np.clip((f - (1 - a) * B) / np.maximum(a, .02), 0, 255), f)).astype(np.uint8); return p

def nearer(p, t, soft=.12, small=False):
    """How much each pixel belongs to what is nearer than t: crisp where there is a jump, melting where the ground runs on.
    The photo's own edges steer the outline, which loses very small things, like heads far away; `small` keeps those."""
    z = p['z']; W = p['w']; r = max(4, W // 240)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    hi = cv2.dilate(z, k); lo = cv2.erode(z, k)
    jump = smooth(.16, .42, (hi - lo) / np.maximum(hi, .04)) * ((hi > t) & (lo < t))
    jump = cv2.GaussianBlur(cv2.dilate(jump.astype(np.float32), k), (0, 0), r * .8)
    hard = (z > t).astype(np.float32)
    g = p['f'].astype(np.float32) / 255
    gf = cv2.ximgproc.guidedFilter(g, hard, r * 2, 2e-4) if hasattr(cv2, 'ximgproc') else cv2.GaussianBlur(hard, (0, 0), 1.2)
    crisp = smooth(.28, .72, gf)
    if small: crisp = np.maximum(crisp, smooth(.3, .6, cv2.GaussianBlur(hard, (0, 0), 1.1)))
    melt = smooth(t * (1 - soft), t * (1 + soft), z)
    return np.clip(crisp * jump + melt * (1 - jump), 0, 1).astype(np.float32), jump

def firm(p, c):
    """Leaves, spires and wires against the sky read as further away than what they grow on: give them its distance."""
    W = p['w']; r = c.get('firm', max(3, W // 110)); a = p['a']
    if not r: return p
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)); solid = (a > .6).astype(np.float32)
    big = cv2.dilate(p['z'] * solid, k); sky = cv2.dilate((a < .5).astype(np.uint8), k) > 0
    p['z'] = np.where(sky, np.maximum(big, p['z']), p['z']).astype(np.float32); return p

def spread(img, mask, levels=9):
    """Fills where mask is 0 with a soft continuation of what is around it."""
    a = [(img * mask[..., None], mask)]
    for _ in range(levels):
        c, m = a[-1]
        if min(m.shape) < 4: break
        a.append((cv2.pyrDown(c), cv2.pyrDown(m)))
    # Where nothing is known for a long way, the colour of the whole will do.
    c, m = a[-1]; mean = c.sum((0, 1)) / max(float(m.sum()), 1e-4); out = (c + mean * 2e-3) / (m + 2e-3)[..., None]
    for c, m in a[-2::-1]:
        up = cv2.resize(out, (m.shape[1], m.shape[0]), interpolation=cv2.INTER_LINEAR)
        k = np.clip(m * 1.0, 0, 1)[..., None]
        out = np.where(m[..., None] > 1e-3, c / np.maximum(m, 1e-3)[..., None] * k + up * (1 - k), up)
    return out

def soft_fill(img, hole):
    m = 1 - hole.astype(np.float32); o = spread(img.astype(np.float32), m)
    n = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 1, img.shape[:2]).astype(np.float32), (0, 0), 1.4)[..., None] * 9
    return np.where(hole[..., None] > 0, np.clip(o + n, 0, 255), img).astype(np.uint8)

def ridge(top, hole, r, floor, low=False):
    """The top edge of a layer's land: where it can really be seen, and carried across where something nearer hides it.
    Gives two lines (rows from the top, one per column): the edge carried straight across, and how high to paint in what is
    hidden. That falls away to the floor behind anything wide, so that nothing stands there in its shape while a page turns.
    `low` keeps it on the floor everywhere: for things in the air, or between lone towers and trees."""
    H, W = top.shape; solid = (top > .5) & (hole == 0); sky = (top <= .5) & (hole == 0); g = 2 * r + 2; x = np.arange(W)
    above = np.zeros_like(sky); above[g:] = sky[:-g]
    # A real edge has open sky just above it, and nothing nearer close by: that would be the nearer thing's own fringe.
    R = max(8, W // 90); close = cv2.dilate(hole, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * R + 1, 2 * R + 1))) > 0
    edge = solid & above & ~close; first = np.where(edge.any(0), edge.argmax(0), -1).astype(np.float32); known = first >= 0
    # Slivers of a few columns prove nothing.
    n = max(3, W // 220); known = cv2.morphologyEx(known.astype(np.uint8)[None], cv2.MORPH_OPEN, np.ones((1, n), np.uint8))[0] > 0
    if known.sum() < max(6, W * .012): return close, np.full(W, floor, np.float32), np.full(W, floor, np.float32), known, np.full(W, W / 70, np.float32)
    # The usual height round about, not that of the last spire or bush before the gap: of the columns next in line, or of those close by, whichever is lower.
    at = x[known]; q = max(2, round(W * .04)); v = first[known]
    v = np.array([max(np.median(v[max(0, i - q):i + q + 1]), np.median(v[np.abs(at - at[i]) <= q])) for i in range(len(v))], np.float32)
    carry = np.interp(x, at, cv2.GaussianBlur(v[None], (0, 0), 2)[0]).astype(np.float32); far = np.abs(x[:, None] - at[None]).min(1)
    # A straight join would look drawn with a ruler.
    w = cv2.GaussianBlur(np.random.default_rng(7).normal(0, 1, (1, W)).astype(np.float32), (0, 0), W / 90)[0]; w = w / (np.abs(w).max() + 1e-6) * H * .006
    drop = np.maximum(0, floor - carry); fall = carry + drop * smooth(0, 1, np.maximum(0, far - W * .05) / np.maximum(drop * .9, 1))
    line = np.full(W, floor, np.float32) if low else np.where(known, np.maximum(first, carry), cv2.GaussianBlur((fall + w).astype(np.float32)[None], (0, 0), W / 220)[0])
    # The further it is made up, the softer its edge.
    soft = np.full(W, W / 70) if low else 2.4 + np.where(known, 0, W / 70 * smooth(W * .03, W * .12, far))
    return close, carry, cv2.GaussianBlur(line.astype(np.float32)[None], (0, 0), 1.5)[0], known, soft.astype(np.float32)

def ground(p, c):
    """The row a hidden layer may fall away to: where what the picture is of stands on the ground."""
    e = c.get('pad', 0); up = lambda v: (v + e) / (1 + e); line = sorted(skyline(p)); low = up(c['hor']) if 'hor' in c else line[len(line) // 5]
    return (1 - min(low, up(c['at']) if 'at' in c else .5)) * p['h']

def layers(p, c, fill=soft_fill):
    """c: cuts [t…] from far to near. Gives back [(rgb, alpha)…] from far to near."""
    if 'cuts' not in c: c['cuts'] = auto(p, c.get('most', 3))
    ts = c['cuts']; f = p['f']; land = p['a']; W = p['w']; r = max(3, W // 360)
    got = [nearer(p, t, c.get('soft', .12), bool(c.get('small'))) for t in ts]
    near = [np.ones_like(land)] + [g[0] for g in got] + [np.zeros_like(land)]; jump = [None] + [g[1] for g in got] + [None]
    # Small dark things the distances missed, pointed out by hand: a head, a pole.
    for x0, y0, x1, y1 in c.get('take', []):
        e = 1 / (1 + c.get('pad', 0)); s = (slice(round(y0 * e * p['h']), round(y1 * e * p['h'])), slice(round(x0 * W), round(x1 * W))); y = cv2.GaussianBlur((f[s].astype(np.float32) * [.3, .59, .11]).sum(2).astype(np.float32), (0, 0), .8)
        near[1][s] = np.maximum(near[1][s], 1 - smooth(95, 150, y)); jump[1][s] = 1
    # And whole areas the distances got wrong: [which layer, outline].
    for k0, pts in c.get('on', []):
        e = 1 / (1 + c.get('pad', 0)); m = np.zeros(land.shape, np.uint8); cv2.fillPoly(m, [np.round(np.array(pts) * [W, e * p['h']]).astype(np.int32)], 1)
        b = cv2.dilate(m, np.ones((5, 5), np.uint8)) - cv2.erode(m, np.ones((5, 5), np.uint8)); m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1)
        for k in range(1, len(ts) + 1): near[k] = near[k] * (1 - m) + (1 if k <= k0 else 0) * m; jump[k] = np.maximum(jump[k], b.astype(np.float32))
    for k in range(1, len(near)): near[k] = np.minimum(near[k], near[k - 1])
    ring = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * max(2, W // 600) + 1,) * 2); out = []; floor = ground(p, c); rows = np.arange(p['h'], dtype=np.float32)[:, None]
    # What stands so far, laid together: its colours (times how solid they are) and how solid it is.
    C, S = np.zeros(f.shape, np.float32), np.zeros(land.shape, np.float32)
    for k in range(len(ts) + 1):
        own, nxt = near[k], near[k + 1]
        # Behind an outline the photo shows nothing of this layer, so it is painted in. Where the ground just runs on,
        # both layers show the same photo until the nearer one has taken over.
        hole = (cv2.dilate(((nxt > .08) & (jump[k + 1] > .2)).astype(np.uint8), ring) | (nxt > .99).astype(np.uint8)) if k < len(ts) else np.zeros(land.shape, np.uint8)
        rgb = f
        a = own * land
        line = None
        if hole.any():
            # The sky line carries on behind whatever stands in front of it.
            top = land * own; close, carry, line, known, melt = ridge(top, hole, r, floor, k in c['hide'] if isinstance(c.get('hide'), list) else bool(c.get('hide')))
            # A flat shore behind something thin: its height said outright, [layer, from, to, height].
            for k0, x0, x1, y in c.get('level', []):
                if k0 == k:
                    y = y / (1 + c.get('pad', 0)) * p['h']; q = ~known & (np.arange(W) >= x0 * W) & (np.arange(W) <= x1 * W)
                    line, carry, melt = np.where(q, y, line).astype(np.float32), np.where(q, y, carry).astype(np.float32), np.where(q, 2.4, melt).astype(np.float32)
            # Tips and edges of the nearer thing that were read as this one: above the land's edge, they go to it.
            bits = close & (top > .3) & (rows < carry[None] - r) & ~known[None]
            # Unless they are part of land that goes on beyond: a slope rising up to it stays where it is.
            R = max(8, W // 90); land_on = cv2.morphologyEx(((top > .5) & ~close).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (R | 1, R | 1)))
            if bits.any():
                like = np.abs(cv2.GaussianBlur(f.astype(np.float32) - spread(f.astype(np.float32), land_on.astype(np.float32)), (0, 0), 2)).max(2) < 34
                bits &= (cv2.dilate(land_on, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * R + 7, 2 * R + 7))) == 0) | ~like
            if bits.any():
                # And a piece that is joined to this layer's own land along much of its edge is no tip of anything nearer.
                n, lab = cv2.connectedComponents(bits.astype(np.uint8), connectivity=4); P = np.pad(lab, 1); B = np.pad((top > .5) & ~bits & (nxt < .5), 1); rim, met = np.zeros(n), np.zeros(n)
                for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                    q, w = np.roll(P, (dy, dx), (0, 1)), np.roll(B, (dy, dx), (0, 1)); at = (P > 0) & (q != P); rim += np.bincount(P[at], minlength=n); met += np.bincount(P[at & w], minlength=n)
                bits &= (met / np.maximum(rim, 1) < .3)[lab]
            if bits.any() and c.get('bits') != 0:
                near[k + 1] = nxt = np.where(bits, own, nxt).astype(np.float32); hole = hole | bits.astype(np.uint8)
            a = np.where(hole > 0, np.maximum(top * (1 - smooth(.86, .99, nxt)), np.clip((rows - line[None]) / melt[None] + .5, 0, 1) * smooth(.55, .88, np.minimum(nxt, land))), top)
            base = np.where((land > .5)[..., None], f, spread(f.astype(np.float32), ((land > .6) & (hole == 0)).astype(np.float32)).astype(np.uint8)) if (land < .5).any() else f
            rgb = fill(base.astype(np.uint8), hole)
            # Right round an outline the photo still shows this layer: only what is really behind it is made up. Colours worked out for this layer's own thin edges stay too.
            core = cv2.dilate(((nxt > .08) & (land > .05)).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * max(1, W // 900) + 1,) * 2)); rgb = np.where(core[..., None] > 0, rgb, mine if k else base.astype(np.uint8))
        elif k: rgb = mine
        if k < len(ts) and c.get('speck') != 0:
            # Crumbs of the nearer thing left hanging in the sky: they go along with it.
            n, lab, st, _ = cv2.connectedComponentsWithStats((a > .2).astype(np.uint8), connectivity=8)
            if n > 2:
                big = st[1:, 4].max(); by = set(np.unique(lab[cv2.dilate(hole, np.ones((2 * (W // 90) + 1,) * 2, np.uint8)) > 0]).tolist()); bad = [i for i in range(1, n) if st[i, 4] < big * .015 and i in by]
                m = cv2.dilate(np.isin(lab, bad).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
                near[k + 1] = np.where(m, own, near[k + 1]).astype(np.float32); a = np.where(m, 0, a)
        # Deep under a nearer layer this one only shows while a page turns: a plain sheet of its own colour will do there.
        deep = None
        if k < len(ts):
            m = max(9, W // 26); deep = cv2.erode((nxt > .985).astype(np.uint8), np.ones((2 * m + 1, 2 * m + 1), np.uint8)) > 0
            # Only below the land's edge: above it there is nothing but sky.
            if line is not None: deep &= rows > line[None] + melt[None] / 2
        out.append((rgb.astype(np.uint8), np.clip(a, 0, 1), deep))
        if k < len(ts):
            C = C * (1 - a[..., None]) + rgb.astype(np.float32) * a[..., None]; S = S * (1 - a) + a
            near[k + 1], mine = owed(f, land, C, S, near[k + 1], near[k + 2] if k + 2 <= len(ts) else None)
    if 'z' not in c:
        # As far apart as the things in them are.
        q = []
        for k in range(len(ts) + 1):
            m = (near[k] > .5) & (near[k + 1] < .5) & (land > .5); q.append(float(np.sqrt(np.median(p['z'][m]))) if m.sum() > 50 else (np.sqrt(ts[k - 1]) if k else .2))
        z = []
        for v in q: z.append(max(.24 + .66 * v, z[-1] + .07 if z else 0))
        c['z'] = [round(min(v, .95), 3) for v in z]
    p['near'] = near
    return out

def owed(f, land, C, S, nxt, later=None):
    """Standing still, a picture has to be its photo again. Whatever the layers so far can't show the next one must carry:
    railings, heads and leaves too fine for the outline, with just the colour that makes them come out right. What a later layer
    has a part in anyway is left to that one."""
    f = f.astype(np.float32); B = C / np.maximum(S, 1e-3)[..., None]; g = lambda v: cv2.GaussianBlur(v, (0, 0), 1)
    # Looked at a little blurred, and only where something stands: the sky beside an outline is no difference.
    w = S * (land > .5); off = (np.abs(g((f - B) * w[..., None]) / np.maximum(g(w), .05)[..., None]).max(2) > 13) & (w > .5); off = cv2.dilate(off.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    least = np.maximum(((f - B - 7) / np.maximum(255 - B, 1)).max(2), ((B - f - 7) / np.maximum(B, 1)).max(2)); least = np.where(off, np.clip(least, 0, 1), 0)
    # Where nothing stands behind, all of it.
    bare = np.clip((land - S) / np.maximum(1 - S, 1e-3), 0, 1) / np.maximum(land, .05)
    n = np.where((land > .02) & ((later < .08) if later is not None else True), np.maximum(nxt, np.maximum(np.where(least > .06, least, 0), np.where(bare > .1, np.minimum(bare, 1), 0))), nxt).astype(np.float32); a = (n * land)[..., None]
    own = np.where((S > .9)[..., None] & (a > .02) & (a < .985), np.clip(B + (f - B) / np.maximum(a, .02), 0, 255), f)
    return n, (own + .5).astype(np.uint8)

def extend(p, c, fill=soft_fill):
    """More ground at the foot of the photo, so its subject can stand at the right height on a tall screen. The app's page covers most of it."""
    H, W = p['h'], p['w']; peak = c.get('peak') or max_near(p, c); need = (c.get('top', TOP) + .05) / (c.get('wide', WIDE) * H / W) - peak
    e = c.get('pad', min(.45, max(0., need))); n = round(e * H); c['pad'] = round(n / H, 3)
    if n < 8: c['pad'] = 0; return p
    f = p['f']; m = min(n, H // 3); tail = f[H - m:][::-1]; tail = np.concatenate([tail] * (n // m + 1))[:n]
    p['f'] = np.vstack([f, cv2.GaussianBlur(tail, (0, 0), 2)]); hole = np.zeros((H + n, W), np.uint8); hole[H:] = 1
    if c.get('foot') != 'mirror': p['f'] = fill(p['f'], hole)
    p['a'] = np.vstack([p['a'], np.repeat(p['a'][-1:], n, 0)]); y = np.arange(1, n + 1, dtype=np.float32)[:, None]
    g = np.clip((p['z'][-1] - p['z'][-max(4, H // 12)]) / max(4, H // 12), 0, None); p['z'] = np.vstack([p['z'], np.clip(p['z'][-1:] + g[None] * y, 0, 1)]).astype(np.float32)
    mh = p['m'].shape[0]; k = round(n * mh / H); last = p['m'][-1:].copy(); last[..., 0] = 0; p['m'] = np.vstack([p['m'], np.repeat(last, k, 0)]); p['h'] = H + n
    return p

TOP, WIDE = .64, 1.3
def max_near(p, c):
    line = skyline(p); cx = c.get('cx', .5); return max(v for i, v in enumerate(line) if abs((i + .5) / len(line) - cx) < .43 / c.get('wide', WIDE))

def traced(p, pts):
    """A sky line drawn by hand, for pale peaks against pale clouds: pulled to the photo's own strongest edge close to it.
    Or [from, to, level, reach]: the outline there is, where it is at least so solid, pulled to an edge within reach of it."""
    H, W = p['h'], p['w']; r = max(4, W // 150)
    if isinstance(pts[0], list):
        X = np.arange(round(pts[0][0] * W), min(W, round(pts[-1][0] * W) + 1)); q = np.array(pts, np.float32); y0 = np.interp(X, q[:, 0] * W, q[:, 1] * H)
    else:
        x0, x1, level, reach = pts; X = np.arange(round(x0 * W), min(W, round(x1 * W) + 1)); r = max(r, round(reach * W)); A = p['a'][:, X] > level
        y0 = np.where(A.any(0), A.argmax(0), H * .5).astype(np.float32); y0 = cv2.GaussianBlur(cv2.medianBlur(y0[None], 5), (0, 0), 2, borderType=cv2.BORDER_REPLICATE)[0]
    J = np.arange(-r, r + 1); L = cv2.GaussianBlur(cv2.cvtColor(p['f'], cv2.COLOR_RGB2LAB).astype(np.float32), (0, 0), 1.1)
    R = np.clip(np.round(y0[:, None] + J[None]).astype(int), 3, H - 4); cx = X[:, None]; G = np.sqrt(((L[R + 2, cx] - L[R - 2, cx]) ** 2).sum(2)); cost = J[None] ** 2 * (9. / r ** 2) - np.minimum(G, 40)
    # The cheapest way through from left to right, a few rows up or down at a time.
    best = cost[0].copy(); back = np.zeros(R.shape, np.int32); n = len(J); step = np.round(np.diff(np.round(y0))).astype(int); D = range(-4, 5)
    for i in range(1, len(X)):
        c = np.full((len(D), n), 1e9)
        for k, d in enumerate(D):
            # How far the line itself moves here doesn't count.
            j = np.arange(n) + step[i - 1] + d; ok = (j >= 0) & (j < n); c[k, ok] = best[j[ok]] + 2.2 * abs(d)
        k = c.argmin(0); back[i] = np.clip(np.arange(n) + step[i - 1] + np.array(D)[k], 0, n - 1); best = c.min(0) + cost[i]
    j = int(best.argmin()); y = np.zeros(len(X), np.float32)
    for i in range(len(X) - 1, -1, -1): y[i] = R[i, j]; j = back[i, j]
    y = cv2.GaussianBlur(y[None], (0, 0), .8)[0]; a = np.clip((np.arange(H, dtype=np.float32)[:, None] - y[None]) / 1.6 + .2, 0, 1)
    # Into what is already there at both ends, without a step.
    e = np.clip(np.minimum(np.arange(len(X)), np.arange(len(X))[::-1]) / max(4, W // 90), 0, 1)[None]; p['a'][:, X] = p['a'][:, X] * (1 - e) + a * e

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
    # Haze too thin to stand up as land: anything further than this is sky.
    if c.get('far'): p['a'] = a = a * smooth(c['far'] * .8, c['far'] * 1.25, p['z'])
    # Pale things the sky swallowed: anything this near is land, or (solid) anything under land is.
    if c.get('near'): p['a'] = a = np.maximum(a, smooth(c['near'] * .8, c['near'] * 1.2, p['z']))
    if c.get('solid'):
        s = c['solid'] if isinstance(c['solid'], list) else [0, 1]; X0, X1 = round(s[0] * W), round(s[1] * W)
        a[:, X0:X1] = np.maximum(a[:, X0:X1], smooth(.5, .98, np.maximum.accumulate(cv2.GaussianBlur(a[:, X0:X1], (0, 0), 1), 0)))
    for x0, y0, x1, y1 in c.get('wipe', []):
        X0, Y0, X1, Y1 = round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H); a[Y0:Y1, X0:X1] = 0
    e = c.get('edge') or []
    # One line, or several of them.
    for pts in (e if not e or len(np.shape(e[0])) == 2 or np.shape(e[0]) == (4,) else [e]): traced(p, pts)
    for x0, y0, x1, y1, *lim in c.get('key', []):
        # Leaves and twigs on a bright sky, told apart by how much of the sky's blue is missing: none below the first limit, all above the second.
        lo, hi = lim or (.1, .42)
        s = (slice(round(y0 * H), round(y1 * H)), slice(round(x0 * W), round(x1 * W))); v = p['f'][s][..., 2].astype(np.float32)
        q = cv2.dilate(cv2.GaussianBlur(v, (0, 0), 1), np.ones((3, 3), np.uint8)); q = cv2.blur(cv2.morphologyEx(cv2.resize(q, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))), (15, 15)); q = np.maximum(cv2.resize(q, (v.shape[1], v.shape[0]), interpolation=cv2.INTER_LINEAR), .88 * np.percentile(v, 80))
        # Pale bark inside a trunk stays.
        solid = cv2.erode((a[s] > .985).astype(np.uint8), np.ones((5, 5), np.uint8)); a[s] = np.maximum(smooth(lo, hi, 1 - v / np.maximum(q, 1)), solid)
        if p.get('b') is not None: p['b'][s] = np.where(a[s][..., None] < .02, p['f'][s], p['b'][s])
    unmix(p)
    if c.get('lift') or c.get('tint'):
        # A dull or tinted photo brought to an even keel: [gamma, contrast, colour].
        g, k, sat = (c.get('lift') or [1, 1, 1]); f = (p['f'].astype(np.float32) / 255) * np.array(c.get('tint', [1, 1, 1]), np.float32)
        f = np.clip(f, 0, 1.2) ** g; f = .42 + (f - .42) * k if k != 1 else f; y = (f * [.3, .59, .11]).sum(2, keepdims=True); f = y + (f - y) * sat
        # Rolls off instead of clipping.
        f = np.where(f > .9, .9 + .1 * (1 - np.exp(-(f - .9) / .1)), f); f = np.where(f < .04, .04 * np.exp((f - .04) / .04), f); p['f'] = (np.clip(f, 0, 1) * 255 + .5).astype(np.uint8)
    if c.get('paint'):
        m = np.zeros((H, W), np.uint8)
        for x0, y0, x1, y1 in c['paint']: cv2.rectangle(m, (round(x0 * W), round(y0 * H)), (round(x1 * W), round(y1 * H)), 1, -1)
        p['f'] = (fill or soft_fill)(p['f'], m)
        # What was painted over is as far away as what is around it.
        z = spread(np.repeat(p['z'][..., None], 3, 2), 1 - cv2.dilate(m, np.ones((9, 9), np.uint8)).astype(np.float32))[..., 0]; p['z'] = np.where(m > 0, z, p['z']).astype(np.float32)
    return firm(p, c)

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

def built(p, c, w, h):
    """How much each spot is building, corrected by hand where the reading missed: lit adds boxes, dark takes them out."""
    b = np.clip(cv2.resize(p['m'][..., 0], (w, h), interpolation=cv2.INTER_AREA) * 1.15 - .08, 0, 1)
    if c.get('unlit'): b[:] = 0
    for key, v in (('lit', 1), ('dark', 0)):
        for x0, y0, x1, y1 in c.get(key, []):
            k = np.zeros((h, w), np.float32); e = 1 / (1 + c.get('pad', 0)); k[round(y0 * e * h):round(y1 * e * h), round(x0 * w):round(x1 * w)] = 1; k = cv2.GaussianBlur(k, (0, 0), w / 90)
            b = b * (1 - k) + k * v
    return b

def lamps(p, c, near, most=900):
    """Windows and small dark openings in buildings: where a light goes on after dark. Gives rows of (layer, across, up, size, order)."""
    W, H = p['w'], p['h']; many = c.get('lamps', .5)
    if not many: return []
    g = cv2.cvtColor(p['f'], cv2.COLOR_RGB2GRAY).astype(np.float32) / 255; town = built(p, c, W, H) * p['a']
    # Not along the outline, where the bright sky makes every edge look like a window.
    town = town * (cv2.erode(p['a'], np.ones((9, 9), np.uint8)) > .9)
    rng = np.random.default_rng(5); found = []; used = np.zeros((H // 4 + 1, W // 4 + 1), np.uint8)
    size = 1.1 + 3.6 * np.sqrt(np.clip(p['z'], 0, 1))        # a window near by is bigger
    for s in (1.4, 2.2, 3.4, 5):
        a, b = cv2.GaussianBlur(g, (0, 0), s), cv2.GaussianBlur(g, (0, 0), s * 2.1); R = b - a
        top = (R == cv2.dilate(R, np.ones((2 * round(s * 1.6) + 1,) * 2, np.uint8))) & (R > .035) & (town > .55) & (a < .5) & (size > s * .55) & (size < s * 2.6)
        ys, xs = np.nonzero(top); found += [(float(R[y, x]) * (1 + rng.random()), x, y, s) for y, x in zip(ys, xs)]
    out = []
    for r, x, y, s in sorted(found, reverse=True):
        q = max(1, round(s * 2.4 / 4)); X, Y = x // 4, y // 4
        if used[max(0, Y - q):Y + q + 1, max(0, X - q):X + q + 1].any(): continue
        used[Y, X] = 1
        if rng.random() > many: continue
        k = max(i for i in range(len(near) - 1) if near[i][y, x] > .5)
        out.append((k, x / W, 1 - y / H, s / W, rng.random()))
        if len(out) >= most: break
    return out

def skyline(p, n=24):
    """How high the land reaches, up from the bottom, 0..1, in n places from left to right."""
    a = cv2.resize(p['a'], (n * 8, 400), interpolation=cv2.INTER_AREA) > .5
    top = np.where(a.any(0), 1 - a.argmax(0) / 400, 0); return [round(float(top[i * 8:i * 8 + 8].max()), 3) for i in range(n)]

def facts(id, c, meta, p):
    # Heights in the list are measured on the photo as it was taken; the added ground moves them up.
    e = c.get('pad', 0); up = lambda v: (v + e) / (1 + e)
    line = skyline(p); ar = p['h'] / p['w']; cx = c.get('cx', .5); wide = c.get('wide', WIDE)
    peak = up(c['peak']) if 'peak' in c else max_near(p, c); low = sorted(line)[len(line) // 5]
    hor = up(c['hor']) if 'hor' in c else min(low, peak); base = up(c['at']) if 'at' in c else min(hor, .5); foot = c.get('top', TOP) - (peak - base) * wide * ar
    f = dict(id=id, at=[cx, round(base, 4)], wide=wide, foot=round(foot, 4), peak=round(peak, 4), hor=round(hor, 4), line=line, by=c.get('by') or meta['by'], lic=meta['lic'], page=meta['page'], what=c.get('what') or meta['t'][5:].rsplit('.', 1)[0])
    for k in ('flood', 'base', 'water', 'mist', 'birds', 'faces', 'moon'):
        if k in c: f[k] = c[k]
    if 'base' in f: f['base'] = round(up(f['base']), 4)
    if 'mist' in f: f['mist'] = [[i, round(up(y), 4), round(d / (1 + e), 4), q] for i, y, d, q in f['mist']]
    return f

def strip(rgb, a, deep):
    """The part of a layer worth keeping, and under it a plain sheet of its colours; the app draws that on down to the ground."""
    b = crop(np.where(deep, 0, a) if deep is not None else a)
    if b is None or deep is None: return b, rgb, a
    x0, y0, x1, y1 = b; H = a.shape[0]
    if y1 >= H - 4: y1 = H
    f = rgb[y0:y1, x0:x1].astype(np.float32); d = deep[y0:y1, x0:x1]; al = a[y0:y1, x0:x1].copy()
    if d.any():
        g = spread(f, ((al > .9) & ~d).astype(np.float32)); k = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 3)[..., None]; f = f * (1 - k) + g * k
    if y1 < H:
        # Its last row is drawn on downwards, so it has to be calm.
        n = 14; w = np.linspace(0, 1, n)[:, None, None]; last = cv2.GaussianBlur(f[-n:].mean(0, keepdims=True), (0, 0), 24); f[-n:] = f[-n:] * (1 - w) + last * w
    R, A = rgb.copy(), a.copy(); R[y0:y1, x0:x1] = np.clip(f, 0, 255).astype(np.uint8); A[y0:y1, x0:x1] = al
    return (x0, y0, x1, y1), R, A

def crop(a, pad=3):
    ys, xs = np.where(a > .012)
    if not len(ys): return None
    h, w = a.shape; return max(0, xs.min() - pad), max(0, ys.min() - pad), min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad)

def pack(p, c, ls, facts, out, q=80, scale=1):
    W, H = p['w'], p['h']; blobs = []; parts = []; off = 0
    zs = c.get('z') or [round(v, 3) for v in np.linspace(.26, .92 if len(ls) > 2 else .6, len(ls))]
    kept = {}
    for i, (rgb, a, deep) in enumerate(ls):
        b, rgb, a = strip(rgb, a, deep)
        if b is None: continue
        kept[i] = len(parts)
        x0, y0, x1, y1 = b; im = Image.fromarray(np.dstack([rgb, (a * 255 + .5).astype(np.uint8)])[y0:y1, x0:x1], 'RGBA')
        s = scale * c.get('scale', [1] * len(ls))[i]
        if s != 1: im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        o = io.BytesIO(); im.save(o, 'WEBP', quality=q, alpha_quality=85, method=6); d = o.getvalue()
        parts.append(dict(o=off, n=len(d), z=zs[i], at=[round(x0 / W, 5), round(1 - y1 / H, 5), round((x1 - x0) / W, 5), round((y1 - y0) / H, 5)], **({'haze': c['haze'][i]} if c.get('haze') and c['haze'][i] else {})))
        blobs.append(d); off += len(d)
    mw = 320; mh = round(H * mw / W); m = cv2.resize(p['m'], (mw, mh), interpolation=cv2.INTER_AREA)
    z = cv2.resize(np.sqrt(np.clip(p['z'], 0, 1)), (mw, mh), interpolation=cv2.INTER_AREA); la = cv2.resize(p['a'], (mw, mh), interpolation=cv2.INTER_AREA)
    mm = np.dstack([z, built(p, c, mw, mh) * la, np.clip(m[..., 1] * 1.2 - .1, 0, 1)])
    if c.get('dry'): mm[..., 2] = 0
    o = io.BytesIO(); Image.fromarray((mm * 255).astype(np.uint8)).save(o, 'WEBP', quality=82, method=6); d = o.getvalue()
    facts = dict(facts, w=W, h=H, parts=parts, map=[off, len(d)]); blobs.append(d); off += len(d)
    # The windows that light up: which layer, where, how big, and in what order they come on.
    ln = lamps(p, c, p['near'])
    d = b''.join(struct.pack('>BBHHBB', kept[k], min(255, round(s * 20000)), round(x * 65535), round(y * 65535), round(o * 255), 0) for k, x, y, s, o in ln if k in kept)
    if d: facts['lamps'] = [off, len(d)]; blobs.append(d)
    head = json.dumps(facts, ensure_ascii=False, separators=(',', ':')).encode()
    with open(out, 'wb') as fo: fo.write(b'TCP1' + struct.pack('>I', len(head)) + head + b''.join(blobs))
    return dict(size=os.path.getsize(out), lamps=len(ln), parts=[(x['n'] // 1024, x['z']) for x in parts], map=len(d))
