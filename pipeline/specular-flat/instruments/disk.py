# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 disk.py — the disk instrument: one glass disk (Apple Podcasts' 3_circle1.svg) in a chosen colour on a
# chosen canvas, specular on/off, translucency 0/.25, optional shadow; ictool → P3→sRGB PNGs in disk2/.
import json, os, shutil, subprocess, numpy as np, glob, sys
from PIL import Image
import pathlib; R=str(pathlib.Path(__file__).resolve().parents[3])
A=glob.glob(R+'/platforms/apple/*.icon/Assets')[0]
ICT="/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool"
def render(tag, glass, canvas, spec=True, transl=0.0, shadow=None):
    out=f'disk2/{tag}.png'
    if os.path.exists(out): return
    name=f'disk2/x.icon'; shutil.rmtree(name,ignore_errors=True); os.makedirs(name+'/Assets')
    shutil.copy(f'{A}/3_circle1.svg', name+'/Assets/')
    c=lambda v: 'srgb:'+','.join(f'{x/255:.5f}' for x in v)+',1.00000'
    g={"hidden":False,"blend-mode":"normal","lighting":"individual","specular":spec,"shadow":shadow or {"kind":"none","opacity":0},
       "translucency":{"enabled":transl>0,"value":transl},
       "layers":[{"image-name":"3_circle1.svg","name":"disk","glass":True,"fill":{"solid":c(glass)}}]}
    json.dump({"fill":{"solid":c(canvas)},"groups":[g],"supported-platforms":{"squares":"shared"}},open(name+'/icon.json','w'))
    raw='disk2/x.raw.png'
    subprocess.run([ICT,name,"--export-image","--output-file",raw,"--platform","macOS","--rendition","Default","--width","1024","--height","1024","--scale","1","--design-generation","27"],check=True,capture_output=True)
    subprocess.run(['node','-e',f'const sharp=require("{R}/node_modules/sharp");sharp("{raw}").withIccProfile("srgb",{{attach:false}}).png().toFile("{out}")'],check=True,capture_output=True)
G={}
for g in [0,32,64,96,128,160,191,225,255]: G[f'g{g}']=[g,g,g]
G.update({'red':[255,0,50],'dark':[52,51,53],'orange':[255,123,61],'blue':[0,0,235],'green':[0,160,80],'cream':[254,240,228],'Y':[255,255,0],'C':[0,255,255],'M':[255,0,255],'purple':[132,51,174],'brown':[29,10,0],'R':[255,0,0],'B':[0,0,255],'G':[0,255,0]})
json.dump(G,open('glass.json','w'))
for t,v in G.items():
    for tr in (0.0,0.25):
        for spec in (True,False):
            render(f'{t}-t{int(tr*100)}-{"s" if spec else "n"}',v,[128,128,128],spec,tr)
# canvas dependence of the light, and shadow instruments
for cv in ([32,32,32],[220,220,220],[255,123,61]):
    for spec in (True,False):
        render(f'dark-cv{cv[0]}_{cv[1]}-t0-{"s" if spec else "n"}',[52,51,53],cv,spec,0.0)
print('ok')
