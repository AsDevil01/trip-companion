import io,json,struct,glob,os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
res=[]
def load(p,W):
    b=open(p,'rb').read(); n=struct.unpack('>I',b[4:8])[0]; f=json.loads(b[8:8+n]); rest=b[8+n:]
    H=int(round(W*f['h']/f['w'])); T=np.ones((H+4,W+4),np.float32); C=np.zeros((H+4,W+4,3),np.float32); C[:]=(255,0,255)
    for q in f['parts']:
        im=Image.open(io.BytesIO(rest[q['o']:q['o']+q['n']])).convert('RGBA')
        w=int(round(q['at'][2]*W)); h=max(1,int(round(q['at'][3]*H))); im=im.resize((w,h),Image.BOX if W<1000 else Image.LANCZOS); x=int(round(q['at'][0]*W)); y=int(round((1-q['at'][1]-q['at'][3])*H)); a=np.asarray(im).astype(np.float32); al=a[...,3]/255; al=al*np.clip((al-.06)/.2,0,1)
        hh,ww=T[y:y+h,x:x+w].shape; al=al[:hh,:ww]; T[y:y+h,x:x+w]*=1-al; C[y:y+h,x:x+w]=C[y:y+h,x:x+w]*(1-al[...,None])+a[:hh,:ww,:3]*al[...,None]
    return 1-T,C,f
if __name__=='__main__':
    for p in sorted(glob.glob('/home/claude/photo/final7/*.pic')):
        if p.endswith('.s.pic'): continue
        A,C,f=load(p,900); solid=A>.85; fill=nd.binary_fill_holes(nd.binary_closing(solid,iterations=2)); hole=fill&~solid; lab,k=nd.label(hole)
        if not k: continue
        ar=nd.sum(hole,lab,range(1,k+1)); me=nd.mean(A,lab,range(1,k+1)); bx=nd.find_objects(lab)
        for a,m,s in zip(ar,me,bx):
            if a>90 and .12<m: res.append((int(a),round(float(m),2),os.path.basename(p),s[1].start,s[0].start,s[1].stop-s[1].start,s[0].stop-s[0].start))
    res.sort(reverse=True); print(len(res)); json.dump(res,open('/tmp/t/holes.json','w'))
    for r in res[:60]: print(r)
