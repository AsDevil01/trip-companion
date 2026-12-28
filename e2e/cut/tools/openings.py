# openings.py : what the cut mistook inside landmarks. Old sky left in arches and between bars is cleared; bright parts of a building taken for sky are whole again.
# Reads final7, writes final8. Boxes are x0,y0,x1,y1 in the photo at 1800 wide.
import io, json, os, struct, sys
import numpy as np, cv2
from PIL import Image
SRC, OUT = '/home/claude/photo/final7', '/home/claude/photo/final8'
JOBS = json.load(open('/home/claude/photo/openings.json'))
def smooth(v): v = np.clip(v, 0, 1); return v * v * (3 - 2 * v)
def work(name, suffix, job):
    b = open(f'{SRC}/{name}{suffix}.pic', 'rb').read(); n = struct.unpack('>I', b[4:8])[0]; f = json.loads(b[8:8 + n]); rest = b[8 + n:]
    photo = Image.open(f'/home/claude/photo/look4/{name}.jpg').convert('RGB'); layers = []
    for q in f['parts']: layers.append(np.asarray(Image.open(io.BytesIO(rest[q['o']:q['o'] + q['n']])).convert('RGBA')).copy())
    k = layers[0].shape[1] / f['parts'][0]['at'][2] / 1800; W = int(round(1800 * k)); H = int(round(f['h'] / f['w'] * 1800 * k))
    P = np.asarray(photo.resize((W, int(round(photo.height * k))), Image.LANCZOS)).astype(np.float32); P = np.concatenate([P, np.repeat(P[-1:], max(0, H - P.shape[0]), 0)])[:H]
    keep = np.ones((H, W), np.float32); sky = np.zeros((H, W, 3), np.float32)
    for o in job.get('open', []):
        x0, y0, x1, y1 = (int(round(v * k)) for v in o['box']); c = P[y0:y1, x0:x1]
        if 'cols' in o:  # the sky's own colour, row by row, from a clear stretch beside it
            a0, a1 = (int(round(v * k)) for v in o['cols']); R = np.median(P[:, a0:a1], 1); last = min(H, int(round(o.get('until', 9e9) * k))) if 'until' in o else H; R[last:] = R[last - 1]; R = np.stack([np.convolve(np.pad(R[:, ch], 8, 'edge'), np.ones(17) / 17, 'valid') for ch in range(3)], -1); S = R[y0:y1][:, None]
        else: S = np.array(o['sky'], np.float32)
        if S.ndim == 2: S = S[0] + (S[1] - S[0]) * np.linspace(0, 1, c.shape[0])[:, None, None]
        S = np.broadcast_to(S, c.shape).astype(np.float32)
        e = c - S; hue = e - e.mean(-1, keepdims=True)
        # A photo's sharpening leaves a rim brighter than the sky along dark edges: brighter counts as sky, darker and another colour don't.
        d = np.sqrt((np.minimum(e, 0) ** 2).sum(-1)) + o.get('hue', .4) * np.sqrt((hue ** 2).sum(-1)) + o.get('light', 0) * np.maximum(e.mean(-1), 0); a, z = o.get('from', 22), o.get('to', 70); m = smooth((d - a) / (z - a))
        # Scraps standing free in the opening go too.
        lab_n, lab, st, _ = cv2.connectedComponentsWithStats((m > .35).astype(np.uint8), connectivity=8); small = np.isin(lab, [i for i in range(1, lab_n) if st[i, 4] < o.get('scrap', 60) * k * k and st[i, 0] > 0 and st[i, 1] > 0 and st[i, 0] + st[i, 2] < c.shape[1] and st[i, 1] + st[i, 3] < c.shape[0]]); m = np.where(small, 0, m)
        if 'within' in o:  # only what lies inside this outline
            pm = np.zeros(c.shape[:2], np.uint8); cv2.fillPoly(pm, [np.array([[int(round(px * k)) - x0, int(round(py * k)) - y0] for px, py in poly], np.int32) for poly in o['within']], 1); m = np.where(pm > 0, m, 1)
        keep[y0:y1, x0:x1] = np.minimum(keep[y0:y1, x0:x1], m); sky[y0:y1, x0:x1] = S
    full = {}
    def shows(o):
        x0, y0, x1, y1 = (int(round(v * k)) for v in o['box']); see = []; left = np.ones((H, W), np.float32)
        for q, L in list(zip(f['parts'], layers))[::-1]:
            h, w = L.shape[:2]; x = int(round(q['at'][0] * W)); y = int(round((1 - q['at'][1] - q['at'][3]) * H)); a = np.zeros((H, W), np.float32); a[y:y + h, x:x + w] = L[:H - y, :W - x, 3] / 255; see.append(float((a * left)[y0:y1, x0:x1].sum())); left *= 1 - a
        return int(np.argmax(see[::-1]))
    for o in job.get('fill', []):
        o.setdefault('layer', 0 if o.get('old') else shows(o))
        x0, y0, x1, y1 = (int(round(v * k)) for v in o['box']); pm = np.zeros((y1 - y0, x1 - x0), np.uint8)
        if 'within' in o: cv2.fillPoly(pm, [np.array([[int(round(px * k)) - x0, int(round(py * k)) - y0] for px, py in poly], np.int32) for poly in o['within']], 1)
        else: pm[:] = 1
        inner = cv2.erode(pm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(2 * o['both'] * k) | 1,) * 2)) if 'both' in o else None  # its outline is found by colour, its inside is safe
        for first, m in ([(True, pm), (False, inner)] if inner is not None else [(bool(o.get('first')), pm)]):
            F = full.setdefault((o['layer'], first), np.zeros((H, W), np.float32)); F[y0:y1, x0:x1] = np.maximum(F[y0:y1, x0:x1], cv2.GaussianBlur(m.astype(np.float32), (0, 0), .8 * k))
    fresh = {}
    for i, (q, L) in enumerate(zip(f['parts'], layers)):
        h, w = L.shape[:2]; x = int(round(q['at'][0] * W)); y = int(round((1 - q['at'][1] - q['at'][3]) * H)); K = keep[y:y + h, x:x + w]; S = sky[y:y + h, x:x + w]; h, w = K.shape; A = L[:h, :w]; al = A[..., 3].astype(np.float32) / 255; rgb = A[..., :3].astype(np.float32); was = al.copy()
        def whole(rgb, al, F):  # solid again, in the photo's colours where the cut had thinned it
            t = (np.clip((.985 - al) / .1, 0, 1) * np.clip(F * 1.5, 0, 1))[..., None]; return rgb * (1 - t) + P[y:y + h, x:x + w] * t, np.maximum(al, F)
        if (i, True) in full: rgb, al = whole(rgb, al, full[i, True][y:y + h, x:x + w])
        if (K < 1).any():
            hit = K < .999; clean = np.clip((rgb - (1 - K[..., None]) * S) / np.maximum(K[..., None], .25), 0, 255); rgb = np.where(hit[..., None], clean, rgb); al = np.minimum(al, np.where(hit, K, 1))
        if (i, False) in full: rgb, al = whole(rgb, al, full[i, False][y:y + h, x:x + w])
        for o in job.get('clear', []):
            if o.get('layer', i) == i: x0, y0, x1, y1 = (int(round(v * k)) for v in o['box']); al[max(0, y0 - y):max(0, y1 - y), max(0, x0 - x):max(0, x1 - x)] = 0
        if np.abs(al - was).max() < .01: continue
        A[..., :3] = np.clip(rgb + .5, 0, 255).astype(np.uint8); A[..., 3] = np.clip(al * 255 + .5, 0, 255).astype(np.uint8); o = io.BytesIO(); Image.fromarray(L).save(o, 'WEBP', quality=88, method=6, alpha_quality=96, exact=False); fresh[i] = o.getvalue()
        print(name + suffix, 'layer', i, 'cleared', int((was - al > .1).sum()), 'filled', int((al - was > .1).sum()))
    want = [('parts', i, q['o'], q['n']) for i, q in enumerate(f['parts'])] + [(key, None, *f[key][:2]) for key in ('map', 'lamps') if isinstance(f.get(key), list) and len(f[key]) >= 2 and isinstance(f[key][0], int)]
    want.sort(key=lambda t: t[2]); body = b''; assert sum(t[3] for t in want) == len(rest)
    for key, i, at, size in want:
        piece = fresh[i] if key == 'parts' and i in fresh else rest[at:at + size]
        if key == 'parts': f['parts'][i]['o'], f['parts'][i]['n'] = len(body), len(piece)
        else: f[key][0], f[key][1] = len(body), len(piece)
        body += piece
    j = json.dumps(f, ensure_ascii=False, separators=(',', ':')).encode(); open(f'{OUT}/{name}{suffix}.pic', 'wb').write(b'TCP1' + struct.pack('>I', len(j)) + j + body)
os.makedirs(OUT, exist_ok=True)
for name in sys.argv[1:] or JOBS:
    for suffix in ('', '.s'): work(name, suffix, JOBS[name])
