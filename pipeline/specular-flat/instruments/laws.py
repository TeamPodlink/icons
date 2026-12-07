# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 laws.py — fits v' = a·v − b·Y709(v) + c (clipped in P3) to the shade pairs (meas-castbox.npy, from
# canvas-read.py) and the light pairs (light.npy, from disk-light.py). Prints the constants specular-flat.mjs carries.
import numpy as np, json
from scipy.optimize import least_squares
np.set_printoptions(linewidth=200,suppress=True,precision=3)
S2P=np.array([[0.8224621,0.177538,0],[0.0331941,0.9668058,0],[0.0170827,0.0723974,0.9105199]]); P2S=np.linalg.inv(S2P)
def dec(v): a=np.abs(v); return np.sign(v)*np.where(a<=0.04045,a/12.92,((a+0.055)/1.055)**2.4)
def enc(v): a=np.abs(v); return np.sign(v)*np.where(a<=0.0031308,12.92*a,1.055*a**(1/2.4)-0.055)
def viaP3(x):  # extended sRGB coded 0..255 -> clip in P3 -> sRGB 8-bit
    p=np.clip(enc(dec(x/255)@S2P.T),0,1); return 255*np.clip(enc(np.clip(dec(p)@P2S.T,0,1)),0,1)
w=np.array([.2126,.7152,.0722])
def mat(p,X): a,b,c=p; return a*X-b*(X@w)[:,None]+c
def run(name,X,Y):
    for nm,post in (('plain clamp',lambda z:np.clip(z,0,255)),('clip in P3',viaP3)):
        r=least_squares(lambda p:(post(mat(p,X))-Y).ravel(),[1.2,.3,0]); e=post(mat(r.x,X))-Y
        print(f'{name:6s} {nm:12s} a {r.x[0]:.4f} b {r.x[1]:.4f} c {r.x[2]:+.2f}  luma gain {r.x[0]-r.x[1]:.4f}  rms {np.sqrt((e**2).mean()):.2f} max {np.abs(e).max():.1f}')
    return r.x
res=np.load('meas-castbox.npy',allow_pickle=True).item()
tags=[t for t in res if t not in ('g254','g255','w254','w250')]
pS=run('shade',np.array([res[t]['bg'] for t in tags]),np.array([res[t]['out'] for t in tags]))
L=np.load('light.npy',allow_pickle=True).item()
X=np.array([L[k][0] for k in L if k[1]==0]); Y=np.array([L[k][1] for k in L if k[1]==0]); names=[k[0] for k in L if k[1]==0]
pL=run('light',X,Y)
P=viaP3(mat(pL,X))
for n,x,y,p in zip(names,X,Y,P): print(f'  {n:7s} {x.round(0)} ictool {y.round(0)} law {p.round(0)}  white@.28 {(x+0.28*(255-x)).round(0)}')
# rounded constants
for nm,p,X_,Y_ in (('shade',[1.225,0.357,-34.8],np.array([res[t]['bg'] for t in tags]),np.array([res[t]['out'] for t in tags])),('light',[1.30,0.30,52],X,Y)):
    e=viaP3(mat(p,X_))-Y_; print(nm,'rounded',p,'rms %.2f max %.1f'%(np.sqrt((e**2).mean()),np.abs(e).max()))
