# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 disk-shadow.py — the shadow alone (specular off) under a dark disk on nine canvases and four
# opacities: on − off by distance below the edge. Shows the shadow is multiplicative (∝ backdrop), α ≈ .122 × opacity.
import pathlib
import json, numpy as np, sys
sys.argv=['x']; exec(open(str(pathlib.Path(__file__).with_name('disk.py'))).read().split("G={}")[0])
from PIL import Image
CV={'g32':[32,32,32],'g64':[64,64,64],'g128':[128,128,128],'g191':[191,191,191],'g235':[235,235,235],'g255':[255,255,255],'orange':[255,123,61],'mint':[125,222,184],'blue':[1,0,222]}
for t,cv in CV.items():
    render(f'sh-{t}-off',[52,51,53],cv,False,0.0,None)
    render(f'sh-{t}-n50',[52,51,53],cv,False,0.0,{"kind":"neutral","opacity":0.5})
for op in (0.25,1.0,0.84):
    render(f'sh-g128-n{int(op*100)}',[52,51,53],[128,128,128],False,0.0,{"kind":"neutral","opacity":op})
render('sh-g128-lc50',[255,0,50],[128,128,128],False,0.0,{"kind":"layer-color","opacity":0.5})
render('sh-g128-lcoff',[255,0,50],[128,128,128],False,0.0,None)
render('sh-g255-lc50',[255,0,50],[255,255,255],False,0.0,{"kind":"layer-color","opacity":0.5})
render('sh-g255-lcoff',[255,0,50],[255,255,255],False,0.0,None)
L=lambda t: np.asarray(Image.open(f'disk2/{t}.png').convert('RGBA')).astype(np.float32)[...,:3]
np.set_printoptions(linewidth=250,suppress=True,precision=1)
yy,xx=np.mgrid[0:1024,0:1024].astype(np.float32)+0.5
d=np.hypot(xx-512,yy-474)-372; ang=np.degrees(np.arctan2(yy-474,xx-512))
dn=np.abs(((ang-90)+180)%360-180)<4; up=np.abs(((ang+90)+180)%360-180)<4; sd=(np.abs(ang)<4)
print('shadow delta (on - off) below the disk, by distance d from edge [2,6,10,15,20,30,40,50,60,80,100,130]')
bins=[(1,3),(5,7),(9,11),(14,16),(19,21),(29,31),(39,41),(49,51),(59,61),(79,81),(99,101),(125,135)]
for t in CV:
    D=L(f'sh-{t}-n50')-L(f'sh-{t}-off')
    print(f'{t:7s} canvas {CV[t]}  down', np.array([D[dn&(d>a)&(d<b)].mean() for a,b in bins]), ' ch@d10', D[dn&(d>9)&(d<11)].mean(0))
for t in CV:
    D=L(f'sh-{t}-n50')-L(f'sh-{t}-off')
    print(f'{t:7s} side', np.array([D[sd&(d>a)&(d<b)].mean() for a,b in bins]), ' up', np.array([D[up&(d>a)&(d<b)].mean() for a,b in bins[:6]]))
for op in (25,84,100):
    D=L(f'sh-g128-n{op}')-L('sh-g128-off'); print('opacity',op/100,'down',np.array([D[dn&(d>a)&(d<b)].mean() for a,b in bins]))
for cvn in ('g128','g255'):
    D=L(f'sh-{cvn}-lc50')-L(f'sh-{cvn}-lcoff'); print('layer-color red on',cvn,'down d10 ch',D[dn&(d>9)&(d<11)].mean(0),' d30',D[dn&(d>29)&(d<31)].mean(0),' d60',D[dn&(d>59)&(d<61)].mean(0))
