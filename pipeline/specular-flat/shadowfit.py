# shadowfit.py slug… — fit the group shadow as an alpha blend of ONE colour:
#   full − noShadow = a·B·(c − noShadow),  B = gaussian_σ(silhouette) shifted down dy
# outside the silhouette (dilated 4 px). Reads abl/<slug>-{full,noShadow,off,canvas}.png.
import numpy as np, sys, json
from PIL import Image
from scipy import ndimage as ndi
def L(n): return np.asarray(Image.open('abl/'+n+'.png').convert('RGBA')).astype(np.float64)[...,:3]
res={}
for slug in sys.argv[1:]:
    off=L(slug+'-off'); cv=L(slug+'-canvas'); f=L(slug+'-full'); ns=L(slug+'-noShadow')
    mask=np.abs(off-cv).max(-1)>24
    use=~ndi.binary_dilation(mask,iterations=5)
    use[:40]=use[-40:]=False; use[:,:40]=use[:,-40:]=False   # canvas rim lighting
    yy,xx=np.nonzero(use); sel=slice(None,None,3); yy=yy[sel]; xx=xx[sel]
    D=(f-ns)[yy,xx]/255; bg=ns[yy,xx]/255
    best=None; bestb=None
    for sg in [8,12,16,20,24,28,32,40]:
        Bf=ndi.gaussian_filter(mask.astype(np.float64),sg)
        for dy in [0,8,16,24,32,40,48]:
            B=np.zeros_like(Bf); B[dy:]=Bf[:1024-dy] if dy else Bf; b=B[yy,xx]
            # unknowns: A_r,A_g,A_b, a : D_k = b*A_k - a*b*bg_k
            M=np.zeros((len(b)*3,4)); y=np.zeros(len(b)*3)
            for k in range(3):
                M[k::3,k]=b; M[k::3,3]=-b*bg[:,k]; y[k::3]=D[:,k]
            sol,_,_,_=np.linalg.lstsq(M,y,rcond=None)
            r=np.sqrt(((M@sol-y)**2).mean())*255
            if best is None or r<best[0]: best=(r,sg,dy,sol)
            m3=M[:,3]; ab=float(m3@y/(m3@m3)); rb=np.sqrt(((m3*ab-y)**2).mean())*255
            if bestb is None or rb<bestb[0]: bestb=(rb,sg,dy,ab)
    r,sg,dy,sol=best; a=sol[3]; c=np.clip(sol[:3]/a,0,1) if a>1e-4 else np.zeros(3)
    # black-only fit for comparison at the same kernel
    base=np.sqrt((D**2).mean())*255
    hexc='#'+''.join(f'{int(round(v*255)):02x}' for v in c)
    rb,sgb,dyb,ab=bestb
    coloured = r < 0.8*rb and 0 < a < 0.5
    if not coloured: sg,dy,a,hexc,r=sgb,dyb,ab,'#000',rb
    res[slug]=dict(kind='colour' if coloured else 'black',blackRms=round(rb,2),dy=dy,sigma=sg,opacity=round(float(a),3),colour=hexc,rms=round(r,2),rms0=round(base,2))
    print(slug,res[slug], f'--shadow "{dy},{sg},{a:.3f},{hexc}"' if a>0.004 else 'no shadow')
json.dump(res,open('shadowfit.json','w'),indent=1)
