import sys,glob,os,json; sys.path.insert(0,'/tmp/t')
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from holes import load
W=900; out=[]
for p in sorted(glob.glob('/home/claude/photo/final8/*.pic')):
    if p.endswith('.s.pic'): continue
    n=os.path.basename(p)[:-4]; s=[q for q in (f'/home/claude/photo/look4/{n}.jpg',f'/home/claude/photo/look/{n}.jpg') if os.path.exists(q)]
    if not s: print('no photo',n); continue
    A,C,f=load(p,W); H=A.shape[0]-4; A=A[:H,:W]; P=Image.open(s[0]).convert('RGB'); P=np.asarray(P.resize((W,int(round(P.height*W/P.width))),Image.LANCZOS)).astype(np.float32); h=min(H,P.shape[0]); A=A[:h]; P=P[:h]
    sky=A<.05; lab,k=nd.label(sky); top=np.unique(lab[0]); top=top[top>0]; sky=np.isin(lab,top); sky=nd.binary_erosion(sky,iterations=3)
    rows=[y for y in range(h) if sky[y].sum()>25]
    if not rows: continue
    S=np.zeros((h,3),np.float32); last=None
    for y in range(h):
        if sky[y].sum()>25: last=np.median(P[y][sky[y]],0)
        S[y]=last if last is not None else P[0].mean(0)
    low=max(rows)
    S=S[:,None]; e=P-S; hue=e-e.mean(-1,keepdims=True); d=np.sqrt((np.minimum(e,0)**2).sum(-1))+.5*np.sqrt((hue**2).sum(-1))+.25*np.maximum(e.mean(-1),0)
    m=(d<13)&(A>.5); m[min(h-1,low+60):]=0; m=nd.binary_opening(m,iterations=1); lab,k=nd.label(m)
    if not k: continue
    ar=nd.sum(m,lab,range(1,k+1)); bx=nd.find_objects(lab)
    for a,b in zip(ar,bx):
        if a>60: out.append((int(a),n,b[1].start,b[0].start,b[1].stop-b[1].start,b[0].stop-b[0].start))
from collections import defaultdict
by=defaultdict(list); [by[o[1]].append(o) for o in out]
tot=sorted(((sum(o[0] for o in v),len(v),k) for k,v in by.items()),reverse=True); print(len(tot)); [print(t) for t in tot]
json.dump({k:sorted(v,reverse=True)[:6] for k,v in by.items()},open('/tmp/t/oldsky.json','w'))
