import sys,glob,os,json; sys.path.insert(0,'/tmp/t')
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from holes import load
conf=json.load(open('/home/claude/photo/conf.json')); slug=lambda s:s.replace('any:','').replace(' ','-'); F={slug(k):v.get('flood',.3) for k,v in conf.items()}
out=[]
for p in sorted(glob.glob('/home/claude/photo/final8/*.pic')):
    if p.endswith('.s.pic'): continue
    n=os.path.basename(p)[:-4]
    if F.get(n,0)<.5: continue
    A,C,f=load(p,900); m=(A>.12)&(A<.88); m=nd.binary_opening(m,structure=np.ones((5,5))); lab,k=nd.label(m)
    if not k: continue
    ar=nd.sum(m,lab,range(1,k+1)); bx=nd.find_objects(lab)
    for a,b in zip(ar,bx):
        if a>110: out.append((int(a),n,b[1].start,b[0].start,b[1].stop-b[1].start,b[0].stop-b[0].start))
out.sort(reverse=True); print(len(out)); json.dump(out,open('/tmp/t/soft.json','w'))
T=[]; per={}
for a,n,x,y,w,h in out:
    per[n]=per.get(n,0)+1
    if per[n]>3: continue
    T.append((a,n,x,y,w,h))
T=T[:60]; ims=[]
cache={}
for a,n,x,y,w,h in T:
    if n not in cache:
        A,C,f=load(f'/home/claude/photo/final8/{n}.pic',1800); al=A[...,None]; cache[n]=Image.fromarray(np.clip(C-np.array([255,0,255],np.float32)*(1-al)+np.array([25,35,75],np.float32)*(1-al),0,255).astype(np.uint8))
    im=cache[n]; s=[q for q in (f'/home/claude/photo/look4/{n}.jpg',f'/home/claude/photo/look/{n}.jpg') if os.path.exists(q)]; ph=Image.open(s[0]).convert('RGB') if s else im
    cx,cy=2*x+w,2*y+h; z=max(170,int(max(w,h)*2*1.4)); z=min(z,1100); x0=max(0,min(1800-z,cx-z//2)); y0=max(0,min(im.height-z,cy-z//2)); t=Image.new('RGB',(424,212),(255,255,255))
    for i,q in enumerate((im,ph)): t.paste(q.crop((x0,y0,x0+z,y0+z)).resize((210,210),Image.LANCZOS),(i*212,0))
    g=ImageDraw.Draw(t); k=210/z; g.rectangle([(2*x-x0)*k,(2*y-y0)*k,(2*(x+w)-x0)*k,(2*(y+h)-y0)*k],outline=(255,60,60)); g.text((3,3),f'{n} {a}  {2*x},{2*y}',fill=(255,255,0),stroke_width=2,stroke_fill=(0,0,0)); ims.append(t)
cols=6; o=Image.new('RGB',(cols*430,216*((len(ims)+cols-1)//cols)),(255,255,255))
for i,t in enumerate(ims): o.paste(t,((i%cols)*430,(i//cols)*216))
o.save('/tmp/t/soft.jpg',quality=86); print(o.size,len(ims))
