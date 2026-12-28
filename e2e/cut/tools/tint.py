# tint.py out.jpg id=c1/c2/c3 …  : which layer everything falls in (blue far, green, yellow, red near); cuts are given in 0..1 of nearness (square root scale) or left to auto
import sys, json, cv2, numpy as np
sys.path.insert(0, '/home/claude/tc-qa/e2e/cut'); import cut
conf = json.load(open('/home/claude/photo/conf.json')); out = sys.argv[1]; w = 600; cells = []
slug = lambda s: s.replace('any:', '').replace(' ', '-')
for a in sys.argv[2:]:
    id, _, cs = a.partition('='); c = dict(conf.get(id, {})); p = cut.load(__import__('os').environ.get('LOOK', '/home/claude/photo/look'), slug(id)); cut.tidy(p, c)
    cuts = [round(float(x) ** 2, 4) for x in cs.split('/')] if cs and cs != 'none' else [] if cs == 'none' else c.get('cuts') or cut.auto(p, c.get('most', 3))
    near = [np.ones_like(p['a'])] + [cut.nearer(p, t)[0] for t in cuts] + [np.zeros_like(p['a'])]; f = p['f'].astype(np.float32); o = np.full_like(f, 235)
    col = [(70, 120, 255), (60, 220, 120), (255, 210, 60), (255, 90, 70), (220, 70, 230)]
    if len(cuts) == 1: col = [col[0], col[3]]
    for k in range(len(cuts) + 1):
        m = np.clip((near[k] - np.minimum(near[k], near[k + 1])) * p['a'], 0, 1)[..., None]; o = o * (1 - m) + (f * .55 + np.array(col[k], np.float32) * .45) * m
    h = round(p['h'] * w / p['w']); o = cv2.resize(o.astype(np.uint8), (w, h), interpolation=cv2.INTER_AREA)[..., ::-1].copy()
    t = f"{id} {'/'.join(f'{x ** .5:.2f}' for x in cuts)}"; cv2.putText(o, t, (8, 24), 0, .7, (0, 0, 0), 4, cv2.LINE_AA); cv2.putText(o, t, (8, 24), 0, .7, (255, 255, 255), 1, cv2.LINE_AA)
    for k in range(1, 10): cv2.line(o, (0, round(h * k / 10)), (6 if k % 5 else 14, round(h * k / 10)), (0, 0, 255), 1); cv2.line(o, (round(w * k / 10), h - 1), (round(w * k / 10), h - (6 if k % 5 else 14)), (0, 0, 255), 1)
    cells.append(o)
rows = []
for i in range(0, len(cells), 4):
    r = cells[i:i + 4]; H = max(x.shape[0] for x in r); rows.append(np.hstack([cv2.copyMakeBorder(x, 0, H - x.shape[0] + 6, 0, 6, cv2.BORDER_CONSTANT, value=(30, 30, 30)) for x in r + [np.zeros((H, w, 3), np.uint8)] * (4 - len(r))]))
cv2.imwrite(out, np.vstack(rows), [1, 85])
