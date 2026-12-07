# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 canvas-read.py <slug> — reads the canvas sweep (sw/<slug>-<tag>-{full,noSpec}.png, variants in
# canvas-sweep.json copied beside as variants.json): the specular delta by signed distance from the glyph edge
# for side-, up- and down-facing edges, and the backdrop → shaded colour pairs the shade law is fitted on.
import numpy as np, json, sys
from PIL import Image
from scipy import ndimage as ndi
np.set_printoptions(linewidth=220, suppress=True)
slug=sys.argv[1]; sfx=sys.argv[2] if len(sys.argv)>2 else ''
def L(n): return np.asarray(Image.open(n).convert('RGBA')).astype(np.float32)[...,:3]
V=json.load(open('variants.json'))
# glyph mask: from two noSpec renders with different canvases: pixels that do not change = glyph
a=L(f'sw/{slug}-g0-noSpec.png'); b=L(f'sw/{slug}-g255-noSpec.png')
chg=np.abs(a-b).max(-1)
mask=chg<128   # glyph (opaque) where canvas change doesn't show
din=ndi.distance_transform_edt(mask); dout=ndi.distance_transform_edt(~mask)
s=np.where(mask,din-0.5,-(dout-0.5))
g=ndi.gaussian_filter(s,2.0); gy,gx=np.gradient(g); phi=np.degrees(np.arctan2(gy,gx))
ad=lambda t: np.abs(((phi-t)+180)%360-180)
side=(ad(0)<12)|(ad(180)<12); top=ad(90)<12; bot=ad(-90)<12
yy,xx=np.mgrid[0:1024,0:1024]; inner=(xx>80)&(xx<944)&(yy>80)&(yy<944)
res={}
for tag,rgb in V.items():
    f=L(f'sw/{slug}-{tag}-full{sfx}.png'); ns=L(f'sw/{slug}-{tag}-noSpec{sfx}.png')
    row={}
    for nm,ori in (('side',side),('top',top),('bot',bot)):
        prof=[]
        for lo in range(-6,7):
            m=ori&inner&(s>lo)&(s<=lo+1)
            prof.append(((f[m]-ns[m]).mean(0)) if m.sum()>50 else np.full(3,np.nan))
        row[nm]=np.array(prof)
    m=side&inner&(s>-2.8)&(s<-1.2)
    row['bg']=ns[m].mean(0); row['out']=f[m].mean(0)
    res[tag]=row
    print(f'{tag:8s} bg {row["bg"].round(1)} -> {row["out"].round(1)}  d {(row["out"]-row["bg"]).round(1)}')
np.save(f'meas-{slug}{sfx}.npy',res,allow_pickle=True)
print('s bins:',list(range(-6,7)))
for tag in ['g128','g255','g250','g0','orange']:
    for nm in ('side','top','bot'):
        print(tag,nm,'luma d by s:',res[tag][nm].mean(-1).round(0))
