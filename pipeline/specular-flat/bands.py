import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
def L(n): return np.asarray(Image.open('abl/'+n+'.png').convert('RGB')).astype(float)
def bands(slug, mask, label):
    f=L(slug+'-full'); ns=L(slug+'-noSpec')
    din=ndi.distance_transform_edt(mask); dout=ndi.distance_transform_edt(~mask)
    s=np.where(mask,din-0.5,-(dout-0.5))
    g=ndi.gaussian_filter(s,2.0); gy,gx=np.gradient(g); phi=np.degrees(np.arctan2(gy,gx))
    ang=lambda c: np.abs(((phi-c)+180)%360-180)<20
    for name,ori in [('side',ang(0)|ang(180)),('top',ang(90)),('bot',ang(-90)),('diag',ang(45)|ang(135)|ang(-45)|ang(-135))]:
        for bn,(a,b) in [('out2',(-7,-4)),('out',(-3.5,-0.5)),('in',(1,4)),('in2',(4.5,8))]:
            m=ori&(s>a)&(s<b)
            if m.sum()<150: continue
            A=ns[m]; B=f[m]; med=np.median(A,0); k=np.abs(A-med).max(-1)<25
            print(f'{label:8s} {name:5s} {bn:4s} n={int(k.sum()):5d} noSpec {A[k].mean(0).round(0)} → full {B[k].mean(0).round(0)}  Δ {(B[k]-A[k]).mean(0).round(0)}')
if __name__=='__main__':
    ns=L('overcast-noSpec')
    orange=(ns[...,0]>220)&(ns[...,1]>90)&(ns[...,1]<150)&(ns[...,2]<60)
    yy,xx=np.mgrid[0:1024,0:1024]; incirc=(xx-512)**2+(yy-512)**2<360**2
    bands('overcast', orange&incirc, 'waves')
    dark=(ns.max(-1)<90)
    bands('overcast', dark, 'dark')
    disc=((xx-511.6)**2+(yy-511.6)**2<409.6**2)
    cv=L('overcast-canvas'); off=L('overcast-off'); grp=np.abs(off-cv).max(-1)>24
    bands('overcast', ndi.binary_fill_holes(grp), 'group')
