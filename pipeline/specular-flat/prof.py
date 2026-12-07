import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
S='abl/'
def L(n): return np.asarray(Image.open(S+n+'.png').convert('RGBA')).astype(np.float32)
def fields(mask):
    din=ndi.distance_transform_edt(mask); dout=ndi.distance_transform_edt(~mask)
    s=np.where(mask,din-0.5,-(dout-0.5))
    g=ndi.gaussian_filter(s,2.0); gy,gx=np.gradient(g)
    phi=np.degrees(np.arctan2(gy,gx))  # inward normal; +90 = pointing down = TOP edge
    return s,phi
def profile(slug, a='full', b='noSpec', ch=None):
    off=L(slug+'-off'); cv=L(slug+'-canvas')
    mask=np.abs(off-cv)[...,:3].max(-1)>24
    s,phi=fields(mask)
    d=(L(slug+'-'+a)-L(slug+'-'+b))[...,:3]
    lum=d@np.array([.2126,.7152,.0722]) if ch is None else d[...,ch]
    names=['R edge(n←)','BR','BOTTOM','BL','L edge(n→)','TL','TOP','TR']
    cent=[180,-135,-90,-45,0,45,90,135]
    sb=np.arange(-12,13)
    print(slug,a,'-',b,' rows: signed dist px@1024 (neg=outside); cols by edge')
    print('   s  '+''.join(f'{n[:9]:>10}' for n in names))
    for s0 in sb:
        row=[]
        for c in cent:
            dphi=np.abs(((phi-c)+180)%360-180)
            m=(s>=s0-.5)&(s<s0+.5)&(dphi<22.5)
            row.append(lum[m].mean() if m.sum()>30 else np.nan)
        print(f'{s0:4d}  '+''.join(f'{v:10.1f}' for v in row))
if __name__=='__main__':
    for sl in sys.argv[1:]: profile(sl)
