# holefit.py slug… — fit the shadow that falls INTO a cutout of the glass as an
# inner shadow of the hole H:  full − noShadow = B·A,  B = gaussian_σ(¬H) shifted down dy, inside H.
# Reads abl/<slug>-{full,noShadow,noSpecNoShadow}.png (ablate.mjs renders), like shadowfit.py.
import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
L=lambda n: np.asarray(Image.open('abl/'+n+'.png').convert('RGB')).astype(np.float64)
for slug in sys.argv[1:]:
    f=L(slug+'-full'); ns=L(slug+'-noShadow'); nn=L(slug+'-noSpecNoShadow')
    # hole = white pixels of the no-material render that lie inside the plate's bbox interior
    white=(nn.min(-1)>250)
    lab,n=ndi.label(white)
    # the outside canvas is the component touching the border
    border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))
    H=np.zeros_like(white)
    for i in range(1,n+1):
        if i not in border and (lab==i).sum()>200: H|=(lab==i)
    inner=ndi.binary_erosion(H,iterations=3)
    yy,xx=np.nonzero(inner)
    D=(f-ns)[yy,xx]
    print(slug,'hole px',H.sum(),'fit px',len(yy),'rms0',np.sqrt((D**2).mean()).round(2))
    best=None
    notH=(~H).astype(np.float64)
    for sg in [6,8,10,12,14,16,18,20,24,28,32]:
        Bf=ndi.gaussian_filter(notH,sg)
        for dy in [0,8,12,16,20,24,28,32,36,40,44,48,56]:
            B=np.ones_like(Bf); B[dy:]=Bf[:1024-dy] if dy else Bf
            b=B[yy,xx]
            A=(b[:,None]*D).sum(0)/(b*b).sum()
            r=np.sqrt(((b[:,None]*A-D)**2).mean())
            if best is None or r<best[0]: best=(r,sg,dy,A)
    r,sg,dy,A=best
    a=(-A).max()/255; c=np.clip(255+A/a,0,255)
    print('  best rms',round(r,2),'sigma',sg,'dy',dy,'A',A.round(1),'alpha',round(a,3),'colour','#'+''.join(f'{int(round(v)):02x}' for v in c))
    # the outer shadow's constants for comparison
    for (sg,dy) in [(24,40)]:
        Bf=ndi.gaussian_filter(notH,sg); B=np.ones_like(Bf); B[dy:]=Bf[:1024-dy]; b=B[yy,xx]
        A=(b[:,None]*D).sum(0)/(b*b).sum(); r=np.sqrt(((b[:,None]*A-D)**2).mean())
        print('  at outer kernel σ24 dy40: rms',round(r,2),'A',A.round(1))
