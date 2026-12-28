# balloon.py in.pic out.pic photo.jpg : Cappadocia only. The cut took the blue stripes of the balloons for sky; inside their outline they are whole again, in the photo's own colours.
import io, json, struct, sys
import numpy as np, cv2
from PIL import Image
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('>I', b[4:8])[0]; f = json.loads(b[8:8 + n]); rest = b[8 + n:]
p = f['parts'][1]; im = Image.open(io.BytesIO(rest[p['o']:p['o'] + p['n']])).convert('RGBA'); a = np.asarray(im).copy(); H, W = a.shape[:2]; k = W / 1764
src = Image.open(sys.argv[3]).convert('RGB'); src = np.asarray(src.resize((int(round(1800 * k)), int(round(1230 * k))), Image.LANCZOS))
al = a[..., 3].astype(np.float32) / 255
dx, dy = 0, int(round(230 * k))  # the layer starts 230 rows down the photo
whole = np.zeros((H, W, 3), np.uint8); ys, xs = np.mgrid[0:H, 0:W]; ok = (ys + dy >= 0) & (ys + dy < src.shape[0]) & (xs + dx >= 0) & (xs + dx < src.shape[1]); whole[ok] = src[(ys + dy)[ok], (xs + dx)[ok]]
new = al.copy(); rgb = a[..., :3].copy()
for name, (bx0, by0, bx1, by1) in {'left': (330, 0, 630, 292)}.items():
    r = [int(v * k) for v in (bx0, by0, bx1, by1)]; c = (al[r[1]:r[3], r[0]:r[2]] > .5).astype(np.uint8)
    c = cv2.morphologyEx(c, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); cnt, lab, st, _ = cv2.connectedComponentsWithStats(c); j = 1 + int(np.argmax(st[1:, 4])); pts = cv2.findNonZero((lab == j).astype(np.uint8)); hull = cv2.convexHull(pts)
    full = np.zeros_like(c); cv2.fillConvexPoly(full, hull, 1); print(name, st[j].tolist(), int(full.sum()))
    Image.fromarray(full * 255).save(f'/tmp/t/hull_{name}.png')
    inn = cv2.erode(full, np.ones((3, 3), np.uint8), iterations=max(1, int(round(2 * k)))).astype(bool); sub = new[r[1]:r[3], r[0]:r[2]]; see = rgb[r[1]:r[3], r[0]:r[2]]; w = whole[r[1]:r[3], r[0]:r[2]]
    # Its own colours where the cut kept them, the photo's where it didn't.
    t = np.clip((.985 - cv2.erode(sub, np.ones((3, 3), np.uint8))) / .12, 0, 1); t = cv2.GaussianBlur(t, (0, 0), 1.2 * k) * inn; t = t[..., None]
    see[:] = np.clip(see * (1 - t) + w * t + .5, 0, 255).astype(np.uint8); sub[inn] = 1
a[..., :3] = rgb; a[..., 3] = np.clip(new * 255 + .5, 0, 255).astype(np.uint8); print('filled', int((new - al > .05).sum()))
o = io.BytesIO(); Image.fromarray(a).save(o, 'WEBP', quality=88, method=6, alpha_quality=96, exact=False); fresh = o.getvalue()
want = [('parts', i, q['o'], q['n']) for i, q in enumerate(f['parts'])] + [(key, None, *f[key][:2]) for key in ('map', 'lamps') if isinstance(f.get(key), list) and len(f[key]) >= 2 and isinstance(f[key][0], int)]
want.sort(key=lambda t: t[2]); body = b''; assert sum(t[3] for t in want) == len(rest)
for key, i, at, size in want:
    piece = fresh if key == 'parts' and i == 1 else rest[at:at + size]
    if key == 'parts': f['parts'][i]['o'], f['parts'][i]['n'] = len(body), len(piece)
    else: f[key][0], f[key][1] = len(body), len(piece)
    body += piece
j = json.dumps(f, ensure_ascii=False, separators=(',', ':')).encode(); open(sys.argv[2], 'wb').write(b'TCP1' + struct.pack('>I', len(j)) + j + body); print(sys.argv[2], len(b), '→', len(j) + 8 + len(body))
bg = np.zeros((H, W, 3), np.float32); bg[:] = (255, 0, 255); q = new[..., None]; out = bg * (1 - q) + rgb * q; Image.fromarray(out[:int(700 * k), int(250 * k):int(950 * k)].astype(np.uint8)).save('/tmp/t/bal.png')
