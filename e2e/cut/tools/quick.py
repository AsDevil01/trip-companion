# make.py lookdir conf.json [ids]  : cuts, fills (softly) and packs into the preview folder
import sys, json, glob
sys.path.insert(0, '/home/claude/tc-qa/e2e/cut')
import cut, cv2
cv2.setNumThreads(1)
d, conf = sys.argv[1], json.load(open(sys.argv[2])); ids = sys.argv[3:] or list(conf); meta = {}
slug = lambda s: s.replace('any:', '').replace(' ', '-')
for g in glob.glob(d + '/meta.*.json'): meta.update(json.load(open(g)))
for id in ids:
    c = conf[id]; n = slug(id)
    try: p = cut.load(d, n)
    except Exception as e: print(id, 'no photo yet', e); continue
    cut.tidy(p, c); cut.extend(p, c); ls = cut.layers(p, c); r = cut.pack(p, c, ls, cut.facts(id, c, meta[n], p), f'/home/claude/proto/pics/{n}.pic', q=80)
    cut.pack(p, c, ls, cut.facts(id, c, meta[n], p), f'/home/claude/proto/pics/{n}.s.pic', q=74, scale=.56)
    print(id, c['cuts'], r['size'] // 1024, 'KB', r['lamps'], 'lamps', r['parts'], flush=True)
