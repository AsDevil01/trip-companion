# Measures a finished picture's outline from its own layers, so that pale, far hills count too, and writes it into the file (large and small).
# The app uses it to let a picture down until the place's name can be read. Run on its own: python lines.py <folder of .pic files>
import glob, io, json, struct, sys
import cv2, numpy as np
from PIL import Image
N = 24

def head(b): n = struct.unpack('>I', b[4:8])[0]; return json.loads(b[8:8 + n]), b[8 + n:]
def outline(f, body):
    W, H = N * 12, 600; seen = np.zeros((H, W), np.float32)
    for p in f['parts']:
        a = np.asarray(Image.open(io.BytesIO(body[p['o']:p['o'] + p['n']])).convert('RGBA'))[..., 3].astype(np.float32) / 255
        x, y, w, h = p['at']; x0, x1 = round(x * W), round((x + w) * W); y1, y0 = round((1 - y) * H), round((1 - y - h) * H)
        if x1 <= x0 or y1 <= y0: continue
        a = cv2.resize(a, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA); s = seen[max(0, y0):y1, max(0, x0):x1]
        a = a[max(0, -y0):, max(0, -x0):][:s.shape[0], :s.shape[1]]; seen[max(0, y0):y1, max(0, x0):x1] = 1 - (1 - s) * (1 - a)
    on = seen > .3; top = np.where(on.any(0), 1 - on.argmax(0) / H, 0)
    return [round(float(top[i * 12:i * 12 + 12].max()), 3) for i in range(N)]
def fix(big):
    f, body = head(open(big, 'rb').read()); line = outline(f, body)
    for path in (big, big[:-4] + '.s.pic'):
        g, rest = head(open(path, 'rb').read()); g['line'] = line; j = json.dumps(g, ensure_ascii=False, separators=(',', ':')).encode()
        open(path, 'wb').write(b'TCP1' + struct.pack('>I', len(j)) + j + rest)

if __name__ == '__main__':
    for p in sorted(glob.glob(sys.argv[1] + '/*.pic')):
        if not p.endswith('.s.pic'): fix(p)
