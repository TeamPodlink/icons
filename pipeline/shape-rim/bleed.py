# Cwd-relative session instrument (run from a scratch directory, maintainer Mac: the renders need ictool).
# python3 bleed.py — does the canvas rim sit over a layer that covers the canvas edge? White canvas, a dark
# layer over all of it or its left half, glass on/off, specular on/off. (It does, whatever the flags.)
import numpy as np, os
from plates import render, c
from geom import load
np.set_printoptions(linewidth=260,suppress=True,precision=0)
os.makedirs('bleed',exist_ok=True)
open('bleed/full.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#000"/></svg>')
open('bleed/half.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="512" height="1024" fill="#000"/></svg>')
def doc(img,glass,spec,canvas=[255,255,255],fill=[40,40,40]):
    return {"fill":{"solid":c(canvas)},"groups":[{"hidden":False,"blend-mode":"normal","lighting":"individual","specular":spec,"shadow":{"kind":"none","opacity":0},
      "translucency":{"enabled":False,"value":0},"layers":[{"image-name":img,"name":"l","glass":glass,"fill":{"solid":c(fill)}}]}],"supported-platforms":{"squares":"shared"}}
for img in ('full.svg','half.svg'):
  for glass in (False,True):
    for spec in (False,True):
        tag=f'{img[:4]}-g{int(glass)}-s{int(spec)}'
        p=render(tag,doc(img,glass,spec),outdir='bleed',assets=[f'bleed/{img}'])
        a=load(p)
        print(tag,'centre L',a[512,256,:3],'R',a[512,768,:3])
        print('   top x=256 G rows0..13',a[0:14,256,1],' top x=768',a[0:14,768,1])
        print('   left row512 G',a[512,0:12,1],' right row512',a[512,1023:1011:-1,1],' bottom x=256',a[1023:1011:-1,256,1])
