import numpy as np, sys, os, json
from PIL import Image
from scipy import ndimage as ndi
def L(n): return np.asarray(Image.open('abl/'+n+'.png').convert('RGBA')).astype(np.float32)[...,:3]
out={}
for slug in sys.argv[1:]:
    if not os.path.exists(f'abl/{slug}-canvas.png'): continue
    off=L(slug+'-off'); cv=L(slug+'-canvas'); f=L(slug+'-full'); ns=L(slug+'-noSpec')
    mask=np.abs(off-cv).max(-1)>24
    din=ndi.distance_transform_edt(mask); dout=ndi.distance_transform_edt(~mask)
    s=np.where(mask,din-0.5,-(dout-0.5))
    g=ndi.gaussian_filter(s,2.0); gy,gx=np.gradient(g); phi=np.degrees(np.arctan2(gy,gx))
    side=(np.abs(((phi-0)+180)%360-180)<20)|(np.abs(((phi-180)+180)%360-180)<20)
    top=np.abs(((phi-90)+180)%360-180)<20; bot=np.abs(((phi+90)+180)%360-180)<20
    # only where noSpec is locally uniform-ish (std small) to avoid other-layer edges
    rows=[]
    for name,ori in [('side',side),('top',top),('bot',bot)]:
        for bn,(a,b) in [('out',(-3.2,-0.8)),('in',(1.2,3.8))]:
            m=ori&(s>a)&(s<b)
            if m.sum()<200: continue
            A=ns[m]; B=f[m]
            # cluster by dominant noSpec colour: take median colour, keep px within 20
            med=np.median(A,0); k=np.abs(A-med).max(-1)<20
            if k.sum()<100: continue
            rows.append((name,bn,int(k.sum()),A[k].mean(0).round(0).tolist(),B[k].mean(0).round(0).tolist()))
    out[slug]=rows
    for r in rows: print(f'{slug:14s} {r[0]:5s} {r[1]:3s} n={r[2]:6d}  noSpec {r[3]}  → full {r[4]}')
json.dump(out,open('collect.json','w'))
