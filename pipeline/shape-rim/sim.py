# Cwd-relative session instrument (after law.py).
# python3 sim.py — candidate drawn forms (ring count, tail, gain) composited in numpy and scored against the
# ictool plates over the edge band (s < 40 px of 1024).
import numpy as np, json, itertools
from geom import *
from plates import PLATES
np.set_printoptions(linewidth=260,suppress=True,precision=3)
law=json.load(open('law.json')); P=np.array(law['P']); st=np.array(law['stations'])
base=load('plates/g64-Default-1024.png'); s,_=geom(base[...,3]); inside=base[...,3]>=254
yy,xx=np.mgrid[0:1024,0:1024]+0.5
psi=np.abs(np.degrees(np.arctan2(xx-512,-(yy-512))))
A=np.interp(psi,st[:,0],st[:,1])                 # signed band amplitude at s=.5
f=lambda l: 1.5*l-0.5*l**3                       # additive-clip -> alpha, least squares over a uniform backdrop
edge=inside&(s<40)
tags=['black','g32','g64','g128','g191','g235','white','red','orange','blue','green','purple','yellow','cream','mint','sky','cyan','pink','navy']
ref={t:load(f'plates/{t}-Default-1024.png')[...,:3] for t in tags}
def overlay(K,depths,gain=1.0,tail=None,mapf=f):
    """returns white alpha, black alpha maps for K nested rings with inner depths (px)."""
    depths=np.array(depths,float); lo=np.concatenate([[0],depths[:-1]])
    # zone means of P (continuous exp profile through the measured points)
    tau=6.9; Pz=np.array([tau*(np.exp(-a/tau)-np.exp(-b/tau))/(b-a) for a,b in zip(lo,depths)])/np.exp(-0.5/tau)
    # pole targets per zone, light: top pole amplitude
    A0=st[0,1]
    tz=mapf(np.clip(A0*Pz/255,0,1))*gain
    # ring opacities so that nested stacking hits the zone targets at the pole: zone k covered by rings j>=k
    o=np.zeros(K); acc=0.0
    for k in range(K-1,-1,-1):
        o[k]=1-(1-tz[k])/(1-acc); acc=tz[k]
    # gradient g(psi): match the width-weighted band alpha at each station
    w=(depths-lo)
    def stack(g):  # g scalar/array -> zone alphas
        out=[]; 
        for k in range(K):
            out.append(1-np.prod([1-o[j]*g for j in range(k,K)],axis=0))
        return np.array(out)
    gs=np.linspace(0,1.3,261); table=np.array([(w[:,None]*stack(gs)).sum(0)/w.sum()]).ravel()
    amp=np.abs(st[:,1]); tgt=np.array([(w*mapf(np.clip(a*Pz/255,0,1))*gain).sum()/w.sum() for a in amp])
    g_st=np.interp(tgt,table,gs)
    g=np.interp(psi,st[:,0],g_st); sign=np.interp(psi,st[:,0],np.sign(st[:,1]))
    zone=np.searchsorted(depths,s,side='right')   # 0..K ; K = beyond band
    alpha=np.zeros_like(s)
    for k in range(K):
        m=zone==k
        alpha[m]=1-np.prod([1-o[j]*g[m] for j in range(k,K)],axis=0)
    if tail:
        td,to=tail   # depth px, opacity factor on g
        m=(s<td); ta=np.where(m,to*g,0); alpha=1-(1-alpha)*(1-ta)
    alpha[~inside]=0
    return np.where(sign>0,alpha,0),np.where(sign<=0,alpha,0),o,g_st
def score(aw,ab,verbose=False):
    tot=0;tot0=0;rows=[]
    for t in tags:
        v=np.array(PLATES[t],float)
        sim=(v*(1-ab[...,None]))*(1-aw[...,None])+255*aw[...,None]
        e=np.sqrt(((sim-ref[t])[edge]**2).mean()); e0=np.sqrt(((v-ref[t])[edge]**2).mean())
        rows.append((t,e0,e)); tot+=e;tot0+=e0
    if verbose:
        for r in rows: print(f'   {r[0]:7s} none {r[1]:6.2f}  rim {r[2]:6.2f}')
    return tot0/len(tags),tot/len(tags)
if __name__=='__main__':
    for name,K,depths,tail in [('K1',1,[10],None),('K2',2,[4,10],None),('K3',3,[3,6.5,10],None),('K3eq',3,[3.33,6.67,10],None),('K4',4,[2,4.5,7,10],None),('K5',5,[2,4,6,8,10],None),
                               ('K10',10,list(range(1,11)),None),('K3+tail20',3,[3,6.5,10],(22,.1)),('K3+tail28',3,[3,6.5,10],(28,.08)),('K10+tail',10,list(range(1,11)),(24,.09))]:
        for gain in (0.8,1.0,1.2):
            aw,ab,o,g=overlay(K,depths,gain,tail)
            n,r=score(aw,ab)
            print(f'{name:10s} gain {gain}: mean edge-band RMSE none {n:.2f} -> rim {r:.2f}   ring opacities {np.round(o,3)}')
    aw,ab,o,g=overlay(3,[3,6.5,10],1.0,None); score(aw,ab,True)
