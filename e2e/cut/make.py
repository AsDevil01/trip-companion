# The whole way from the chosen photo to the app's picture file, with a good filler for what the layers hide.
# e2e/cut/conf.json says, per place, which photo and how to cut it.
import glob, json, os, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import cv2, numpy as np
from PIL import Image
here = os.path.dirname(__file__)
import look          # reads the photos (into results/look)
import cut
from simple_lama_inpainting import SimpleLama
lama = SimpleLama()
OUT = os.path.join(os.environ.get('OUT', 'results'), 'pics'); os.makedirs(OUT, exist_ok=True)

def fill(img, hole):
    """Paints in what the nearer layers hide, working on a smaller copy and only where it's needed."""
    H, W = hole.shape; s = min(1, 1200 / W); w, h = round(W * s), round(H * s)
    small = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA); m = (cv2.resize(hole.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA) > .02).astype(np.uint8) * 255
    got = np.asarray(lama(Image.fromarray(small), Image.fromarray(m)))[:h, :w]
    big = cv2.resize(got, (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    # Give it the photo's own fine grain back.
    fine = img.astype(np.float32) - cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.6); n = float(np.std(fine[hole == 0])) if (hole == 0).any() else 0
    big += cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, (H, W)).astype(np.float32), (0, 0), .7)[..., None] * min(5, n * .5)
    edge = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2)[..., None]; edge = np.where(hole[..., None] > 0, np.maximum(edge, .999 * (cv2.erode(hole, np.ones((3, 3), np.uint8))[..., None] > 0)), 0)
    return np.clip(img * (1 - edge) + big * edge, 0, 255).astype(np.uint8)

for id in look.ids:
    c = look.pick[id]
    if id not in look.meta: continue
    t0 = time.time()
    try:
        p = cut.load(look.OUT, id); cut.tidy(p, c); ls = cut.layers(p, c, fill); f = cut.facts(id, c, look.meta[id], p)
        big = cut.pack(p, c, ls, f, f'{OUT}/{id}.pic', q=c.get('q', 80))
        small = cut.pack(p, c, ls, f, f'{OUT}/{id}.s.pic', q=74, scale=.56)
        print(id, c['cuts'], big['size'] // 1024, small['size'] // 1024, 'KB', big['parts'], f'{time.time() - t0:.0f}s', flush=True)
    except Exception as e:
        import traceback; traceback.print_exc(); print(id, 'FAILED', e, flush=True)
