# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 disk-angle.py — angular profile of both bands around the disk (after disk-lut.py): shade and light
# amplitude by edge-normal angle, the measurement behind the cross margin E.
import numpy as np
from PIL import Image
np.set_printoptions(linewidth=250,suppress=True,precision=0)
L=lambda t: np.asarray(Image.open(f'diskcal/{t}.png').convert('RGBA')).astype(np.float32)[...,1]
size=1024
yy,xx=np.mgrid[0:size,0:size].astype(np.float32)+0.5
r=np.hypot(xx-512,yy-474); d=r-372; ang=np.degrees(np.arctan2(yy-474,xx-512))
f25,n25,f75,n75=[L(f'd1-{b}-1024-{s}-g27') for b,s in ((25,'s'),(25,'n'),(75,'s'),(75,'n'))]
print('angle: 0=right, 90=down, -90=up.  shade = full-noSpec on gray191 by d bin 0..5 ; light on gray64 by d bin -6..0')
for a0 in range(-180,180,10):
    sel=np.abs(((ang-a0)+180)%360-180)<5
    sh=[(f75-n75)[sel&(d>=lo)&(d<lo+1)].mean() for lo in range(-2,6)]
    li=[(f25-n25)[sel&(d>=lo)&(d<lo+1)].mean() for lo in range(-7,1)]
    print(f'{a0:5d}  shade(d-2..5) {np.array(sh)}   light(d-7..0) {np.array(li)}   |nx|={abs(np.cos(np.radians(a0))):.2f} |ny|={abs(np.sin(np.radians(a0))):.2f}')
