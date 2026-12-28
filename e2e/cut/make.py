# The whole way from the chosen photo to the app's picture file, with a good filler for what the layers hide.
# e2e/cut/conf.json says, per place, which photo and how to cut it.
import json, os, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
import cv2, numpy as np, torch
OUT = os.path.join(os.environ.get('OUT', 'results'), 'pics'); os.makedirs(OUT, exist_ok=True)

# LaMa (Apache-2.0), as a ready-made TorchScript file: the reason for the older torch in requirements.txt. Loaded first, so a
# problem with it shows before the photos are read.
W8 = '/tmp/big-lama.pt'
if not os.path.exists(W8): urllib.request.urlretrieve('https://github.com/enesmsahin/simple-lama-inpainting/releases/download/v0.1.0/big-lama.pt', W8)
net = torch.jit.load(W8, map_location='cpu').eval()
import look          # reads the photos (into results/look)
import cut, lines
def lama(im, hole):
    h, w = hole.shape; H, W = (h + 7) // 8 * 8, (w + 7) // 8 * 8
    x = np.pad(im, ((0, H - h), (0, W - w), (0, 0)), 'symmetric').astype(np.float32) / 255; m = np.pad(hole, ((0, H - h), (0, W - w)), 'symmetric').astype(np.float32)
    with torch.inference_mode(): y = net(torch.from_numpy(x).permute(2, 0, 1)[None], (torch.from_numpy(m)[None, None] > 0).float())
    return np.clip(y[0].permute(1, 2, 0).numpy() * 255, 0, 255).astype(np.uint8)[:h, :w]

def fill(img, hole):
    """Paints in what the nearer layers hide, working on a smaller copy and only where it is needed."""
    H, W = hole.shape
    # Far from any edge nothing of it is ever seen, so a soft continuation will do there.
    r = max(9, W // 14); near = cv2.dilate((hole == 0).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
    soft = cut.soft_fill(img, hole); need = ((hole > 0) & (near > 0)).astype(np.uint8)
    if not need.any(): return soft
    s = min(1, 1100 / W); w, h = round(W * s), round(H * s)
    small = cv2.resize(np.where(need[..., None] > 0, img, soft), (w, h), interpolation=cv2.INTER_AREA); m = (cv2.resize(need.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA) > .02).astype(np.uint8)
    big = cv2.resize(lama(small, m), (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    # Give it the photo's own fine grain back.
    fine = img.astype(np.float32) - cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.6); n = float(np.std(fine[hole == 0])) if (hole == 0).any() else 0
    big += cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, (H, W)).astype(np.float32), (0, 0), .7)[..., None] * min(5, n * .5)
    k = np.clip(cv2.GaussianBlur(need.astype(np.float32), (0, 0), 3), 0, 1)[..., None]
    out = np.where(need[..., None] > 0, np.where(k > .5, big, big), soft.astype(np.float32))
    far = cv2.GaussianBlur((near == 0).astype(np.float32), (0, 0), r / 4)[..., None]; out = out * (1 - far) + soft * far
    return np.where(hole[..., None] > 0, np.clip(out, 0, 255), img).astype(np.uint8)

for id in look.ids:
    c, n = look.pick[id], look.slug(id)
    if n not in look.meta: continue
    t0 = time.time()
    try:
        p = cut.load(look.OUT, n); cut.tidy(p, c, fill); cut.extend(p, c, fill); ls = cut.layers(p, c, fill); f = cut.facts(id, c, look.meta[n], p)
        big = cut.pack(p, c, ls, f, f'{OUT}/{n}.pic', q=c.get('q', 80)); small = cut.pack(p, c, ls, f, f'{OUT}/{n}.s.pic', q=74, scale=.56)
        # The small one is for slow connections: a very busy photo gives up a little finish.
        if small['size'] > 280_000: small = cut.pack(p, c, ls, f, f'{OUT}/{n}.s.pic', q=58, scale=.54)
        lines.fix(f'{OUT}/{n}.pic')
        print('MADE', id, c['cuts'], big['size'] // 1024, small['size'] // 1024, 'KB', big['lamps'], 'lamps', [(a, float(b)) for a, b in big['parts']], f'{time.time() - t0:.0f}s', flush=True)
    except Exception as e:
        import traceback; traceback.print_exc(); print(id, 'FAILED', e, flush=True)
