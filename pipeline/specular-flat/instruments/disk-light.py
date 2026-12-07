# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 disk-light.py — reads disk.py's renders: the light band on up/down-facing edges per glass colour
# (band mean over d −3.5..−0.5 px, depth profile), and its independence of the canvas. Writes light.npy.
import numpy as np, json
from PIL import Image
np.set_printoptions(linewidth=250,suppress=True,precision=0)
L=lambda t: np.asarray(Image.open(f'disk2/{t}.png').convert('RGBA')).astype(np.float32)[...,:3]
G=json.load(open('glass.json'))
yy,xx=np.mgrid[0:1024,0:1024].astype(np.float32)+0.5
# disk centre/radius: fit from a render
cx,cy,Rr=512.0,474.0,372.0
d=np.hypot(xx-cx,yy-cy)-Rr; ang=np.degrees(np.arctan2(yy-cy,xx-cx))
up=np.abs(((ang+90)+180)%360-180)<8; dn=np.abs(((ang-90)+180)%360-180)<8; side=(np.abs(ang)<8)|(np.abs(ang)>172)
rows={}
for tr in (0,25):
    print('=== translucency',tr/100,'  light at up edge: noSpec colour (d -3..-1) -> full; per-d luma delta bins [-7..0]; side-out shade bg->out')
    for t,v in G.items():
        f=L(f'{t}-t{tr}-s'); n=L(f'{t}-t{tr}-n')
        sel=up&(d>-3.5)&(d<-0.5); a=n[sel].mean(0); b=f[sel].mean(0)
        sel2=dn&(d>-3.5)&(d<-0.5); a2=n[sel2].mean(0); b2=f[sel2].mean(0)
        prof=[(f-n)[up&(d>=lo)&(d<lo+1)].mean() for lo in range(-8,1)]
        so=side&(d>1.2)&(d<2.8)
        rows[(t,tr)]=(a,b,a2,b2)
        print(f'{t:7s} up {a.round(0)} -> {b.round(0)} d {(b-a).round(0)} | down d {(b2-a2).round(0)} | prof {np.array(prof)} | side-out -> {f[so].mean(0).round(0)}')
np.save('light.npy',rows,allow_pickle=True)
for cv in ('32_32','220_220','255_123'):
    f=L(f'dark-cv{cv}-t0-s'); n=L(f'dark-cv{cv}-t0-n'); sel=up&(d>-3.5)&(d<-0.5)
    print('canvas',cv,'dark glass up light',n[sel].mean(0).round(0),'->',f[sel].mean(0).round(0))
