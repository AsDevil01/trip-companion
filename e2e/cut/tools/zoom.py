# zoom.py out.png id x0,y0,x1,y1 [k=v …] : outline on a plain colour, beside the photo; settings from conf.json, changed by k=v
import cv2, numpy as np, sys, json, os
sys.path.insert(0,'/home/claude/tc-qa/e2e/cut'); import cut
L=os.environ.get('LOOK','look3'); out,id,box=sys.argv[1:4]; c=dict(json.load(open('conf.json'))[id]); box=[float(v) for v in box.split(',')]
for a in sys.argv[4:]: k,v=a.split('=',1); c[k]=json.loads(v)
n=id.replace('any:','').replace(' ','-'); p=cut.load(L,n); cut.tidy(p,c); f=p['f'].astype(np.float32); a=p['a'][...,None]; b=np.zeros_like(f); b[:]=(70,110,190)
o=(f*a+b*(1-a)).astype(np.uint8); W,H=p['w'],p['h']; x0,y0,x1,y1=[round(v*q) for v,q in zip(box,(W,H,W,H))]
o=np.hstack([o[y0:y1,x0:x1],cv2.cvtColor(cv2.imread(f'{L}/{n}.jpg'),cv2.COLOR_BGR2RGB)[y0:y1,x0:x1]]); s=min(3,1800/o.shape[1]); cv2.imwrite(out,cv2.resize(o,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)[...,::-1])
