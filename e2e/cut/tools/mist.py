# mist.py in.pic out.pic : Gangtok only. Closes the hole in the mist beside the finial and takes away the thin line round it.
import io, json, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
b = open(sys.argv[1], 'rb').read(); n = struct.unpack('>I', b[4:8])[0]; f = json.loads(b[8:8 + n]); rest = b[8 + n:]
def part(i):
    p = f['parts'][i]; im = Image.open(io.BytesIO(rest[p['o']:p['o'] + p['n']])).convert('RGBA'); return np.asarray(im).astype(np.float32)
def pack(a):
    o = io.BytesIO(); Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)).save(o, 'WEBP', quality=88, method=6, alpha_quality=96, exact=False); return o.getvalue()
fresh = {}
far = part(0); H, W = far.shape[:2]; k = W / 1800
top = f['parts'][0]['at'][1] + f['parts'][0]['at'][3]; up = lambda y: int(round((top - y) * f['h'] / f['w'] * W))  # a height of the photo → a row of this layer
al = far[..., 3] / 255
# The mist's own colour, spread from where it is solid.
s = 26 * k; wt = np.where(al > .75, al, 0); den = nd.gaussian_filter(wt, s) + 1e-4
col = np.stack([nd.gaussian_filter(far[..., c] * wt, s) / den for c in range(3)], -1)
yy, xx = np.mgrid[0:H, 0:W]; x = xx / k; y = (yy - up(.93)) / k
# From the tree tops down to the roof, between the trees and the house on the right.
side = np.clip((x - 850) / 50, 0, 1) * np.clip((1150 - x) / 40, 0, 1); down = np.clip((y - 118) / 48, 0, 1); down = down * down * (3 - 2 * down)
want = side * down * .93; want[y > 260] = 0
new = np.maximum(al, want); mixin = np.clip((new - al) / np.maximum(new, 1e-3), 0, 1)[..., None]
far[..., :3] = far[..., :3] * (1 - mixin) + col * mixin; far[..., 3] = new * 255; fresh[0] = pack(far)
mid = part(1); H1 = mid.shape[0]; top1 = f['parts'][1]['at'][1] + f['parts'][1]['at'][3]; y1 = (np.mgrid[0:H1, 0:W][0] - (top1 - .93) * f['h'] / f['w'] * W) / k; x1 = np.mgrid[0:H1, 0:W][1] / k
a1 = mid[..., 3] / 255; r = max(3, int(round(17 * k)) | 1); body = nd.grey_opening(a1, size=(r, r)); thin = (a1 - body > .02) & (x1 < 1215) & (y1 < 312)
mid[..., 3] = np.where(nd.binary_dilation(thin, iterations=2) & (x1 < 1215) & (y1 < 312), np.minimum(a1, body), a1) * 255; fresh[1] = pack(mid)
want = [('parts', i, q['o'], q['n']) for i, q in enumerate(f['parts'])] + [(key, None, *f[key][:2]) for key in ('map', 'lamps') if isinstance(f.get(key), list) and len(f[key]) >= 2 and isinstance(f[key][0], int)]
want.sort(key=lambda t: t[2]); body = b''; assert sum(t[3] for t in want) == len(rest)
for key, i, at, size in want:
    piece = fresh[i] if key == 'parts' and i in fresh else rest[at:at + size]
    if key == 'parts': f['parts'][i]['o'], f['parts'][i]['n'] = len(body), len(piece)
    else: f[key][0], f[key][1] = len(body), len(piece)
    body += piece
j = json.dumps(f, ensure_ascii=False, separators=(',', ':')).encode(); open(sys.argv[2], 'wb').write(b'TCP1' + struct.pack('>I', len(j)) + j + body); print(sys.argv[2], len(b), '→', len(j) + 8 + len(body))
