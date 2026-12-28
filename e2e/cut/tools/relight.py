# relight.py dir id… : new map and window lights for finished pictures, leaving their photo layers as they are (after changing lit, dark, lamps)
import sys, json, io, struct
sys.path.insert(0, '/home/claude/tc-qa/e2e/cut')
import cut, cv2, numpy as np
from PIL import Image
D = sys.argv[1]; conf = json.load(open('/home/claude/photo/conf.json')); slug = lambda s: s.replace('any:', '').replace(' ', '-')
for id in sys.argv[2:]:
    c = dict(conf[id]); n = slug(id); p = cut.load('/home/claude/photo/look4', n); cut.tidy(p, c); cut.extend(p, c); cut.layers(p, c); W, H = p['w'], p['h']
    mw = 320; mh = round(H * mw / W); m = cv2.resize(p['m'], (mw, mh), interpolation=cv2.INTER_AREA); z = cv2.resize(np.sqrt(np.clip(p['z'], 0, 1)), (mw, mh), interpolation=cv2.INTER_AREA); la = cv2.resize(p['a'], (mw, mh), interpolation=cv2.INTER_AREA)
    mm = np.dstack([z, cut.built(p, c, mw, mh) * la, np.clip(m[..., 1] * 1.2 - .1, 0, 1)])
    if c.get('dry'): mm[..., 2] = 0
    o = io.BytesIO(); Image.fromarray((mm * 255).astype(np.uint8)).save(o, 'WEBP', quality=82, method=6); mapp = o.getvalue()
    ln = cut.lamps(p, c, p['near']); lamps = b''.join(struct.pack('>BBHHBB', k, min(255, round(s * 20000)), round(x * 65535), round(y * 65535), round(q * 255), 0) for k, x, y, s, q in ln)
    for f in (f'{D}/{n}.pic', f'{D}/{n}.s.pic'):
        b = open(f, 'rb').read(); k = struct.unpack('>I', b[4:8])[0]; j = json.loads(b[8:8 + k]); body = b[8 + k:]; end = max(q['o'] + q['n'] for q in j['parts'])
        assert (j['w'], j['h']) == (W, H) and j['map'][0] == end, (j['w'], j['h'], W, H, j['map'], end)
        j['map'] = [end, len(mapp)]; j.pop('lamps', None); body = body[:end] + mapp
        if lamps: j['lamps'] = [len(body), len(lamps)]; body += lamps
        h = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); open(f, 'wb').write(b'TCP1' + struct.pack('>I', len(h)) + h + body)
    print(id, len(ln), 'lamps')
