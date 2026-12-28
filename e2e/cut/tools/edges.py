# edges.py [names] : where the cut left a soft, half-transparent band beside a building, works out from the photo how much of each spot is sky:
# the sky's colour and the building's are both known right next to it. Crisp edges stay as they are. final8 → final9.
import io, json, os, struct, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC, OUT = '/home/claude/photo/final8', '/home/claude/photo/final9'
def smooth(v): v = np.clip(v, 0, 1); return v * v * (3 - 2 * v)
def near(P, M, s):
    w = nd.gaussian_filter(M.astype(np.float32), s); c = np.stack([nd.gaussian_filter(P[..., i] * M, s) for i in range(3)], -1) / np.maximum(w, 1e-6)[..., None]
    if (w < 1e-3).any():
        ix = nd.distance_transform_edt(~M, return_distances=False, return_indices=True); c = np.where((w < 1e-3)[..., None], P[ix[0], ix[1]], c)
    return c
def work(name, suffix, skip=()):
    b = open(f'{SRC}/{name}{suffix}.pic', 'rb').read(); n = struct.unpack('>I', b[4:8])[0]; f = json.loads(b[8:8 + n]); rest = b[8 + n:]
    L = [np.asarray(Image.open(io.BytesIO(rest[q['o']:q['o'] + q['n']])).convert('RGBA')).copy() for q in f['parts']]
    k = L[0].shape[1] / f['parts'][0]['at'][2] / 1800; W = int(round(1800 * k)); H = int(round(f['h'] / f['w'] * 1800 * k)); at = []; T = np.ones((H + 2, W + 2), np.float32); own = np.full((H + 2, W + 2), -1); big = np.zeros((H + 2, W + 2), np.float32)
    for i, (q, a) in enumerate(zip(f['parts'], L)):
        x = int(round(q['at'][0] * W)); y = int(round((1 - q['at'][1] - q['at'][3]) * H)); h = min(a.shape[0], H - y); w = min(a.shape[1], W - x); at.append((x, y, w, h)); al = a[:h, :w, 3] / 255.; T[y:y + h, x:x + w] *= 1 - al; hit = al >= .5; own[y:y + h, x:x + w][hit] = i
    A = (1 - T)[:H, :W]; own = own[:H, :W]
    P = Image.open(f'/home/claude/photo/look4/{name}.jpg').convert('RGB'); P = np.asarray(P.resize((W, int(round(P.height * k))), Image.LANCZOS)).astype(np.float32); real = np.zeros((H, W), bool); real[:min(H, P.shape[0])] = True; P = np.concatenate([P, np.repeat(P[-1:], max(0, H - P.shape[0]), 0)])[:H]
    sz = max(3, int(round(8 * k)) | 1); soft = nd.binary_opening((A > .1) & (A < .9) & real, structure=np.ones((sz, sz))); Z = nd.binary_dilation(soft, iterations=max(2, int(round(6 * k)))) & real
    for x0, y0, x1, y1 in skip: Z[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)] = False
    lab, m = nd.label(A < .03); top = np.unique(lab[:3]); sky = np.isin(lab, top[top > 0]); sky = nd.binary_erosion(sky, iterations=max(2, int(round(4 * k)))); fg = nd.binary_erosion(A > .985, iterations=2) & real
    if not Z.any() or not sky.any() or not fg.any(): print(name + suffix, 'nothing'); return
    # Only bands that touch both: open sky on one side, something solid on the other.
    lab, m = nd.label(Z); ds = nd.distance_transform_edt(~sky); df = nd.distance_transform_edt(~fg); near_s = nd.minimum(ds, lab, range(1, m + 1)); near_f = nd.minimum(df, lab, range(1, m + 1)); ok = np.zeros(m + 1, bool); ok[1:] = (np.asarray(near_s) < 14 * k) & (np.asarray(near_f) < 14 * k); Z = ok[lab]
    S = near(P, sky, 14 * k); F = near(P, fg, 7 * k); D = F - S; dd = (D ** 2).sum(-1); t = ((P - S) * D).sum(-1) / np.maximum(dd, 1); new = smooth((t - .14) / .56); sure = np.sqrt(dd) > 26; Z &= sure
    lab, m = nd.label((A * ~Z + new * Z) > .4); size = np.asarray(nd.sum(np.ones_like(A), lab, range(1, m + 1))); keep = np.zeros(m + 1, bool); keep[1:] = size > 260 * k * k; new = np.where(keep[lab] | (new < .4), new, 0)
    fade = nd.gaussian_filter(Z.astype(np.float32), 1.2 * k); fade = np.clip(fade * 1.6 - .1, 0, 1) * nd.binary_dilation(Z, iterations=2); want = A * (1 - fade) + new * fade
    ix = nd.distance_transform_edt(~(fg & (own >= 0)), return_distances=False, return_indices=True); who = own[ix[0], ix[1]]; changed = 0; fresh = {}
    clean = np.clip(S + (P - S) / np.maximum(want, .34)[..., None], 0, 255); clean = np.where((want > .97)[..., None], P, clean)
    for i, (a, (x, y, w, h)) in enumerate(zip(L, at)):
        al = a[:h, :w, 3] / 255.; fz = fade[y:y + h, x:x + w]; mine = who[y:y + h, x:x + w] == i; nal = np.where(mine, al * (1 - fz) + want[y:y + h, x:x + w] * fz, al * (1 - fz)); zone = fz > .02
        if not zone.any() or np.abs(nal - al)[zone].max() < .03: continue
        rgb = a[:h, :w, :3].astype(np.float32); c = clean[y:y + h, x:x + w]; mix = (np.clip(fz * 1.5, 0, 1) * mine)[..., None]; a[:h, :w, :3] = np.clip(rgb * (1 - mix) + c * mix + .5, 0, 255).astype(np.uint8); a[:h, :w, 3] = np.clip(nal * 255 + .5, 0, 255).astype(np.uint8); changed += int((np.abs(nal - al) > .1).sum())
        o = io.BytesIO(); Image.fromarray(a).save(o, 'WEBP', quality=88, method=6, alpha_quality=96, exact=False); fresh[i] = o.getvalue()
    print(name + suffix, 'bands', int(ok.sum()), 'changed', changed)
    want_ = [('parts', i, q['o'], q['n']) for i, q in enumerate(f['parts'])] + [(key, None, *f[key][:2]) for key in ('map', 'lamps') if isinstance(f.get(key), list) and len(f[key]) >= 2 and isinstance(f[key][0], int)]
    want_.sort(key=lambda t: t[2]); body = b''; assert sum(t[3] for t in want_) == len(rest)
    for key, i, o, size in want_:
        piece = fresh[i] if key == 'parts' and i in fresh else rest[o:o + size]
        if key == 'parts': f['parts'][i]['o'], f['parts'][i]['n'] = len(body), len(piece)
        else: f[key][0], f[key][1] = len(body), len(piece)
        body += piece
    j = json.dumps(f, ensure_ascii=False, separators=(',', ':')).encode(); open(f'{OUT}/{name}{suffix}.pic', 'wb').write(b'TCP1' + struct.pack('>I', len(j)) + j + body)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:]:
        for suffix in ('', '.s'): work(name, suffix)
