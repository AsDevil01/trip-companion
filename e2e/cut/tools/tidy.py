# tidy.py in.pic out.pic : clears what the cut left of the old sky beside the outlines of one picture. For buildings only: it would eat flags, nets and mist.
import io, json, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('>I', b[4:8])[0]; f = json.loads(b[8:8 + n]); rest = b[8 + n:]
print({k: (v if k not in ('line', 'parts') else '…') for k, v in f.items()})
p = f['parts'][0]; im = Image.open(io.BytesIO(rest[p['o']:p['o'] + p['n']])).convert('RGBA'); a = np.asarray(im).copy(); al = a[..., 3].astype(np.float32) / 255
k = im.width / 1800
# Pale stone the cut took for sky, given as x0,y0,x1,y1 in the first layer at 1800 wide: whole again.
for box in sys.argv[3:]:
    x0, y0, x1, y1 = (int(round(float(v) * k)) for v in box.split(',')); c = al[y0:y1, x0:x1]; t = np.clip((c - .24) / .26, 0, 1); al[y0:y1, x0:x1] = np.maximum(c * (c > .24), t * t * (3 - 2 * t))
solid = al > .8; d = nd.distance_transform_edt(~solid) / k
thin = al - nd.median_filter(al, max(3, int(round(9 * k)) | 1)) > .12
left = (al < .78) & (d > 1.6) & ~thin
# Specks and scraps standing alone in the sky go too.
lab, m = nd.label(al > .3); size = nd.sum(np.ones_like(al), lab, range(1, m + 1)); big = np.zeros(m + 1, bool); big[1:] = np.asarray(size) > 900 * k * k
left |= (al > 0) & ~big[lab] & ~thin & (d > 1.6)
keep = 1 - np.clip(nd.gaussian_filter(left.astype(np.float32), .7 * k) * 1.5, 0, 1); keep[solid] = 1
new = al * keep; a[..., 3] = np.clip(new * 255 + .5, 0, 255).astype(np.uint8)
print('cleared', int(((al - new) > .05).sum()), 'of', al.size)
o = io.BytesIO(); Image.fromarray(a).save(o, 'WEBP', quality=86, method=6, alpha_quality=95, exact=False); fresh = o.getvalue(); print('part', p['n'], '→', len(fresh))
# Lay the pieces out again.
want = [('parts', i, q['o'], q['n']) for i, q in enumerate(f['parts'])] + [(key, None, *f[key][:2]) for key in ('map', 'lamps') if isinstance(f.get(key), list) and len(f[key]) >= 2 and isinstance(f[key][0], int)]
want.sort(key=lambda t: t[2]); body = b''
assert sum(t[3] for t in want) == len(rest), (sum(t[3] for t in want), len(rest))
for key, i, at, size in want:
    piece = fresh if key == 'parts' and i == 0 else rest[at:at + size]
    if key == 'parts': f['parts'][i]['o'], f['parts'][i]['n'] = len(body), len(piece)
    else: f[key][0], f[key][1] = len(body), len(piece)
    body += piece
j = json.dumps(f, ensure_ascii=False, separators=(',', ':')).encode(); open(sys.argv[2], 'wb').write(b'TCP1' + struct.pack('>I', len(j)) + j + body); print('written', len(j) + 8 + len(body))
