# Cwd-relative session instrument (after plates.py).
# python3 law.py — the canvas-rim law off the gray-64 plate (the one that clips neither way): the profile across
# the band on the three straight runs, then the band's amplitude per 2.5° of position around the icon
# (0 = top centre, 90 = side, 180 = bottom centre). Writes law.json.
import numpy as np, json
from geom import *
np.set_printoptions(linewidth=260,suppress=True,precision=3)
a=load('plates/g64-Default-1024.png'); F=a[...,:3].mean(-1)-64.0   # signed: light +, shade -
s,ang=geom(a[...,3]); inside=a[...,3]>=254
yy,xx=np.mgrid[0:1024,0:1024]+0.5
# 1. profile across the band on the three straight runs (centre ±60 px)
def prof(sel):
    return np.array([F[sel&(s>=k)&(s<k+1)].mean() for k in range(0,44)])
top=prof((np.abs(xx-512)<60)&(yy<60)); bot=prof((np.abs(xx-512)<60)&(yy>964)); side=prof((np.abs(yy-512)<60)&((xx<60)|(xx>964)))
print('top  ',np.round(top,1)); print('bot  ',np.round(bot,1)); print('side ',np.round(side,1))
print('top/top0 ',np.round(top/top[0],3)[:12]); print('bot/bot0 ',np.round(bot/bot[0],3)[:12]); print('side/s0  ',np.round(side/side[0],3)[:12])
P=np.mean([top[:10]/top[0],bot[:10]/bot[0]],0); print('P band',P)
k=np.arange(10)+.5
for tau in (6.5,6.9,7.3): print('exp tau',tau,np.round(np.exp(-(k-.5)/tau),3))
print('tail top/top0',np.round(top[10:40]/top[0],3)); print('tail bot/bot0',np.round(bot[10:40]/bot[0],3))
# 2. amplitude along the perimeter: least-squares scale of P over the band, per polar station
psi=np.degrees(np.arctan2(xx-512,-(yy-512)))  # 0 = up, 90 = right, 180 = down
band=inside&(s<10)&(s>=0)
Ps=P[np.clip(s.astype(int),0,9)]
out=[]
for p0 in np.arange(0,181,2.5):
    sel=band&(np.abs(np.abs(psi)-p0)<1.25)
    amp=(F[sel]*Ps[sel]).sum()/(Ps[sel]**2).sum()
    res=np.sqrt(((F[sel]-amp*Ps[sel])**2).mean())
    tl=inside&(s>=10)&(s<24)&(np.abs(np.abs(psi)-p0)<1.25)
    out.append((p0,amp,res,F[tl].mean(),np.median(np.abs(ang[sel]))))
out=np.array(out)
print('psi  amp  resid  tailmean(10-24)  |normal angle|')
for r in out: print(f'{r[0]:6.1f} {r[1]:7.1f} {r[2]:5.1f} {r[3]:6.1f} {r[4]:7.1f}')
json.dump({'P':P.tolist(),'top':top.tolist(),'bot':bot.tolist(),'side':side.tolist(),'stations':out.tolist()},open('law.json','w'))
