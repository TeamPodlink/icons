# Cwd-relative session instrument (after law.py).
# python3 fit.py [gain] [stop tolerance] [out.json] — the drawn form's constants from law.json: nested ring
# depths/opacities and the two radial gradients' stops (top-centred: top light + upper side shade;
# bottom-centred: bottom light + lower shade). `python3 fit.py 0.8 0.02` prints what
# packages/icons/src/core/shapes.ts carries (RIM_RINGS, RIM_TOP, RIM_BOTTOM).
import numpy as np, json, sys
from geom import *
gain=float(sys.argv[1]) if len(sys.argv)>1 else 1.0
TOL=float(sys.argv[2]) if len(sys.argv)>2 else 0.006
OUT=sys.argv[3] if len(sys.argv)>3 else f"fit-{gain:g}.json"
law=json.load(open('law.json')); st=np.array(law['stations']); top=np.array(law['top'])
f=lambda l: 1.5*l-0.5*l**3
DEPTHS=np.array([3,6.5,10,26.0]); TAU=6.9; RG=0.76; XF=(82.0,98.0)
lo=np.concatenate([[0],DEPTHS[:-1]]); w=DEPTHS-lo
# zone means of the profile, relative to the amplitude at s=.5: exponential in the band, the measured tail beyond
Pz=[TAU*(np.exp(-a/TAU)-np.exp(-b/TAU))/(b-a)/np.exp(-0.5/TAU) for a,b in zip(lo[:3],DEPTHS[:3])]
Pz.append(float((top[10:26]/top[0]).mean())); Pz=np.array(Pz)
A0=st[0,1]
tz=f(A0*Pz/255)*gain
o=np.zeros(4); acc=0.0
for k in range(3,-1,-1): o[k]=1-(1-tz[k])/(1-acc); acc=tz[k]
def stack(g): return np.array([1-np.prod([1-o[j]*g for j in range(k,4)],axis=0) for k in range(4)])
gs=np.linspace(0,1.2,2401); table=(w[:3,None]*stack(gs)[:3]).sum(0)/w[:3].sum()
tgt=np.array([(w[:3]*f(abs(a)*Pz[:3]/255)*gain).sum()/w[:3].sum() for a in st[:,1]])
g_st=np.interp(tgt,table,gs)*np.sign(st[:,1])          # signed: + white, - black
# perimeter of the ictool mask per station -> distance from the top-centre / bottom-centre
a=load('plates/g64-Default-1024.png'); inside=a[...,3]>=128
def perim(psi):
    t=np.radians(psi); d=np.array([np.sin(t),-np.cos(t)]); r=np.arange(400,740,0.25)
    x=512+d[0]*r; y=512+d[1]*r; ok=(x>=0)&(x<1024)&(y>=0)&(y<1024)
    ins=np.zeros_like(r,bool); ins[ok]=inside[np.clip(y[ok],0,1023).astype(int),np.clip(x[ok],0,1023).astype(int)]
    R=r[ins].max()+0.25; return 512+d[0]*R,512+d[1]*R
pts=np.array([perim(p) for p in st[:,0]])
rhoT=np.hypot(pts[:,0]-512,pts[:,1])/1024; rhoB=np.hypot(pts[:,0]-512,pts[:,1]-1024)/1024
psi=st[:,0]
wT=np.clip((XF[1]-psi)/(XF[1]-XF[0]),0,1); wT=np.where(g_st>0,(psi<90).astype(float),wT)
wB=np.clip((psi-XF[0])/(XF[1]-XF[0]),0,1); wB=np.where(g_st>0,(psi>90).astype(float),wB)
def stops(rho,g,tol=TOL):
    order=np.argsort(rho); x=rho[order]/RG; y=g[order]
    m=x<=1.0; x=x[m]; y=y[m]
    # split at the sign change so white never blends into black
    out=[]
    def pl(xs,ys):
        keep=[0,len(xs)-1]
        while True:
            ks=sorted(keep); err=np.abs(ys-np.interp(xs,xs[ks],ys[ks])); i=int(err.argmax())
            if err[i]<tol: return [(float(xs[k]),float(ys[k])) for k in ks]
            keep.append(i)
    pos=y>0; 
    if pos.any() and (~pos).any():
        i=int(np.argmax(~pos))                      # first non-positive
        x0=float(np.interp(0,[-y[i-1],-y[i]],[x[i-1],x[i]])) if y[i]<0 else float(x[i])
        a_=pl(np.append(x[:i],x0),np.append(y[:i],0.0)); b_=pl(np.concatenate([[x0],x[i:],[1.0]]),np.concatenate([[0.0],y[i:],[0.0]]))
        return [(t,'#fff',v) for t,v in a_]+[(t,'#000',-v) for t,v in b_]
    return [(t,'#fff',v) for t,v in pl(x,y)]
T=stops(rhoT,g_st*wT); B=stops(rhoB,g_st*wB)
res={'gain':gain,'depths':(DEPTHS/1024).tolist(),'opacities':o.tolist(),'r':RG,'top':T,'bottom':B,'zoneTargets':tz.tolist(),'Pz':Pz.tolist()}
json.dump(res,open(OUT,"w"),indent=1)
print('zone P means',np.round(Pz,3),'pole targets',np.round(tz,3),'ring opacities',np.round(o,3))
print('top stops',len(T)); [print('  %.4f %s %.3f'%s_) for s_ in T]
print('bottom stops',len(B)); [print('  %.4f %s %.3f'%s_) for s_ in B]
