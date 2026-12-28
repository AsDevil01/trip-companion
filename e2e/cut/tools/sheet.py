# sheet.py out.jpg id…  : photo, cut-out on a plain colour, distance; to check the reading of each photo
import sys, cv2, numpy as np
import os
d=os.environ.get('LOOK','/home/claude/photo/look'); out, ids = sys.argv[1], sys.argv[2:]; w=420; rows=[]
for id in ids:
    f=cv2.imread(f'{d}/{id}.jpg'); a=cv2.imread(f'{d}/{id}.a.png',0); z=cv2.imread(f'{d}/{id}.d.png',-1)
    h=round(w*f.shape[0]/f.shape[1]); s=(w,h)
    f=cv2.resize(f,s,interpolation=cv2.INTER_AREA); a=cv2.resize(a,s,interpolation=cv2.INTER_AREA)[...,None]/255.
    bg=np.full_like(f,0); bg[:]=(190,120,235)
    c=(f*a+bg*(1-a)).astype(np.uint8); zz=cv2.applyColorMap((np.sqrt(cv2.resize(z,s,interpolation=cv2.INTER_AREA)/65535.)*255).astype(np.uint8),cv2.COLORMAP_TURBO)
    t=np.hstack([f,c,zz]); cv2.putText(t,id,(6,20),0,.6,(0,0,0),4,cv2.LINE_AA); cv2.putText(t,id,(6,20),0,.6,(255,255,255),1,cv2.LINE_AA)
    for k in range(1,10): cv2.line(t,(0,round(h*k/10)),(6 if k%5 else 14,round(h*k/10)),(0,255,255),1)
    for k in range(1,10): cv2.line(t,(round(w*k/10),h-1),(round(w*k/10),h-(6 if k%5 else 14)),(0,255,255),1)
    rows.append(t)
# two columns
n=(len(rows)+1)//2; cols=[rows[:n],rows[n:]]; W=w*3; H=max(sum(r.shape[0]+6 for r in c) for c in cols if c)
S=np.full((H,W*2+10,3),30,np.uint8)
for i,c in enumerate(cols):
    y=0
    for r in c: S[y:y+r.shape[0],i*(W+10):i*(W+10)+W]=r; y+=r.shape[0]+6
cv2.imwrite(out,S,[1,86]); print(S.shape)
