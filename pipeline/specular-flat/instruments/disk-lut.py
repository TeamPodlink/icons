# Cwd-relative session instrument (run from a scratch directory; the renders need ictool).
# python3 disk-lut.py — the Podcasts disk-1 group alone on gray .25/.75 canvases (the July calibration's own
# instrument), at 1024 and 4096, with and without --design-generation 27: edge profiles and the LUT gain K,
# to compare with .metal-src's disk-lut-d1.npy.
import json, os, shutil, subprocess, numpy as np
from PIL import Image
import pathlib; R=str(pathlib.Path(__file__).resolve().parents[3])
import glob
A=glob.glob(R+'/platforms/apple/*.icon/Assets')[0]
ICT="/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool"
cfg=dict(asset="3_circle1.svg", ctr=(512.0,474.0), R=372.0,
  group={"hidden": False, "shadow": {"kind": "neutral", "opacity": 0.4},"blend-mode-specializations": [{"value": "plus-lighter"}],"lighting": "individual", "specular": True,"translucency-specializations": [{"value": {"enabled": True, "value": 0.36}}]},
  layer={"image-name": "3_circle1.svg", "name": "3_circle1","opacity-specializations": [{"value": 0.17}], "glass": True})
def render(tag, bg, size, spec=True, gen=True, blend=True, shadow=True):
    name=f'diskcal/{tag}.icon'; shutil.rmtree(name,ignore_errors=True); os.makedirs(name+'/Assets')
    shutil.copy(f'{A}/{cfg["asset"]}', name+'/Assets/')
    g=json.loads(json.dumps(cfg['group'])); g['layers']=[cfg['layer']]; g['specular']=spec
    if not blend: del g['blend-mode-specializations']
    if not shadow: g['shadow']={"kind":"none","opacity":0}
    json.dump({"fill":{"solid":f"extended-gray:{bg:.5f},1.00000"},"groups":[g],"supported-platforms":{"circles":["watchOS"],"squares":"shared"}},open(name+'/icon.json','w'))
    out=f'diskcal/{tag}.png'
    cmd=[ICT,name,"--export-image","--output-file",out,"--platform","macOS","--rendition","Default","--width",str(size),"--height",str(size),"--scale","1"]
    if gen: cmd+=["--design-generation","27"]
    subprocess.run(cmd,check=True,capture_output=True)
    return np.asarray(Image.open(out).convert('RGBA')).astype(np.float32)
def prof(I,size):
    sc=size/1024; cx,cy=512*sc,474*sc; Rr=372*sc
    yy,xx=np.mgrid[0:size,0:size].astype(np.float32)+0.5
    r=np.hypot(xx-cx,yy-cy); d=(r-Rr)/sc; ang=np.degrees(np.arctan2(yy-cy,xx-cx))
    out={}
    for nm,a0 in (('right',0),('down',90),('up',-90)):
        sel=np.abs(((ang-a0)+180)%360-180)<6
        out[nm]=[I[...,1][sel&(d>=lo)&(d<lo+1)].mean() for lo in range(-8,10)]
    far=I[...,1][(d>95)&(d<110)&(np.abs(ang)<10)].mean()
    return out,far
np.set_printoptions(linewidth=220,suppress=True,precision=1)
for size,gen in ((1024,True),(4096,False),(1024,False)):
    P={}
    for bg in (0.25,0.75):
        for spec in (True,False):
            I=render(f'd1-{int(bg*100)}-{size}-{"s" if spec else "n"}-{"g27" if gen else "def"}',bg,size,spec,gen)
            P[(bg,spec)]=prof(I,size)
    print('== size',size,'gen27' if gen else 'default-gen','  d bins -8..9')
    for nm in ('right','down','up'):
        a25=np.array(P[(0.25,True)][0][nm]); a75=np.array(P[(0.75,True)][0][nm]); g25=P[(0.25,True)][1]; g75=P[(0.75,True)][1]
        n25=np.array(P[(0.25,False)][0][nm]); n75=np.array(P[(0.75,False)][0][nm])
        print(nm,'far grays',round(g25,1),round(g75,1))
        print('   full25',a25); print('   nosp25',n25); print('   full75',a75); print('   nosp75',n75)
        print('   K(full)',((a75-a25)/(g75-g25)).round(2))
