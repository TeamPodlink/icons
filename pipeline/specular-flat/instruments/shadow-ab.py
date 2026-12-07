# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 shadow-ab.py — fits the person's shadow field (full − shadow-off, outside the silhouette) both ways:
# additive A·blur and multiplicative α·blur·backdrop, over σ 15–25 × dy 29–49. Settles σ 23 / dy 33 / α vs dy 29 / 17.385.
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
L=lambda t: np.asarray(Image.open(f'apple/{t}.png').convert('RGBA')).astype(np.float32)
for sfx,nm in (('','sRGB-converted (shipped space)'),('.p3','P3-coded (what the July work scored)')):
    F=L('full'+sfx); N=L('personShadowOff'+sfx); H=L('personHidden'+sfx)
    vis=F[...,3]>250
    mask=(np.abs(F[...,:3]-H[...,:3]).max(-1)>30)
    mask=ndi.binary_fill_holes(ndi.binary_opening(mask,iterations=2))
    out=(~ndi.binary_dilation(mask,iterations=3))&vis
    yy,xx=np.mgrid[0:1024,0:1024]; out&=(xx>40)&(xx<984)&(yy>40)&(yy<984)
    D=(F[...,:3]-N[...,:3]); bg=N[...,:3]
    print('=====',nm,' shadow field: min',D[out].min(),'rms0',np.sqrt((D[out]**2).mean()).round(3),' bg mean in shadow zone',bg[out&(D.mean(-1)<-3)].mean(0).round(0))
    m=mask.astype(np.float32); best={}
    for sig in (15,17,19,21,23,25):
        b=ndi.gaussian_filter(m,sig)
        for dy in (29,33,35,37,39,41,43,45,49):
            s=np.roll(b,dy,axis=0)[out]
            # additive: D = -A*s  ; multiplicative: D = -a*s*bg
            d=D[out]; g=bg[out]
            A=-(d*s[:,None]).sum()/(3*(s*s).sum()); ra=np.sqrt(((d+A*s[:,None])**2).mean())
            sg=s[:,None]*g; a=-(d*sg).sum()/(sg*sg).sum(); rm=np.sqrt(((d+a*sg)**2).mean())
            best[(sig,dy)]=(ra,A,rm,a)
    ka=min(best,key=lambda k:best[k][0]); km=min(best,key=lambda k:best[k][2])
    print(' additive best       sigma %d dy %d  A %.3f  rms %.3f'%(ka[0],ka[1],best[ka][1],best[ka][0]))
    print(' multiplicative best sigma %d dy %d  alpha %.4f rms %.3f'%(km[0],km[1],best[km][3],best[km][2]))
    for k in ((23,29),(23,33)):
        print('  at sigma %d dy %d: additive A %.3f rms %.3f | multiplicative alpha %.4f rms %.3f'%(k[0],k[1],best[k][1],best[k][0],best[k][3],best[k][2]))
