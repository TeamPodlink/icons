# colourshadow.py slug — fit a LAYER-COLOUR shadow: full − noShadow = −A·(bg − κ·C),
#   A = a·G_σ(alpha) shifted dy,  C = G_σ(colour·alpha)/G_σ(alpha) shifted dy  (the layer blurred, premultiplied)
# Reads abl/<slug>-{full,noShadow,off,canvas}.png (ablate.mjs renders), like shadowfit.py. Unlike shadowfit.py's
# one-colour fit it is not degenerate over a white canvas: two unknowns, a and a·κ.
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
L=lambda n: np.asarray(Image.open('abl/'+n+'.png').convert('RGB')).astype(np.float64)
slug=sys.argv[1]
off=L(slug+'-off'); cv=L(slug+'-canvas'); f=L(slug+'-full'); ns=L(slug+'-noShadow')
mask=np.abs(off-cv).max(-1)>24
use=~ndi.binary_dilation(mask,iterations=5); use[:40]=use[-40:]=False; use[:,:40]=use[:,-40:]=False
yy,xx=np.nonzero(use); yy=yy[::3]; xx=xx[::3]
D=(f-ns)[yy,xx]; bg=ns[yy,xx]
print('rms0',np.sqrt((D**2).mean()).round(3))
al=mask.astype(float); pm=off*al[...,None]
res=[]
for sg in [16,20,24,28,32]:
    Ga=ndi.gaussian_filter(al,sg); Gc=np.stack([ndi.gaussian_filter(pm[...,k],sg) for k in range(3)],-1)
    for dy in [24,32,40,48]:
        A=np.zeros_like(Ga); A[dy:]=Ga[:1024-dy]; Cc=np.zeros_like(Gc); Cc[dy:]=Gc[:1024-dy]
        a_=A[yy,xx]; c_=Cc[yy,xx]            # c_ = blurred premultiplied colour = G(alpha)*C
        # D = -a*A*bg + a*κ*c_  → unknowns p=a, q=a·κ
        M=np.stack([(-a_[:,None]*bg).ravel(), c_.ravel()],1); y=D.ravel()
        sol,*_=np.linalg.lstsq(M,y,rcond=None); r=np.sqrt(((M@sol-y)**2).mean())
        # black only
        m0=M[:,0]; a0=float(m0@y/(m0@m0)); r0=np.sqrt(((m0*a0-y)**2).mean())
        res.append((r,sg,dy,sol[0],sol[1]/sol[0],r0,a0))
res.sort()
for r in res[:5]: print('layer-colour rms %.3f  σ %d dy %d  a %.3f  κ %.3f   | black at same kernel rms %.3f a %.3f'%r)
print('best black:', min((r[5],r[1],r[2],r[6]) for r in res))
