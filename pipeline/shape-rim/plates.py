# Cwd-relative session instrument (run from a scratch directory, maintainer Mac: the renders need ictool).
# python3 plates.py — the canvas-rim instrument: an icon that is ONLY a canvas fill (no groups), in 22 colours,
# through ictool in Default and Dark; the raw P3 render kept (*.p3.png), P3→sRGB 8-bit written to plates/.
import json, os, pathlib, shutil, subprocess, sys
R=str(pathlib.Path(__file__).resolve().parents[2])
ICT="/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool"
PLATES={'white':[255,255,255],'black':[0,0,0],'g32':[32,32,32],'g64':[64,64,64],'g128':[128,128,128],'g191':[191,191,191],'g235':[235,235,235],
 'red':[255,0,50],'orange':[255,123,61],'blue':[0,88,178],'green':[0,160,80],'purple':[132,51,174],'yellow':[255,221,0],
 'cream':[250,235,224],'mint':[214,245,230],'sky':[205,228,250],'R':[255,0,0],'G':[0,255,0],'B':[0,0,255],'cyan':[42,202,234],'pink':[255,200,215],'navy':[10,20,60]}
def conv(raw,out):
    subprocess.run(['node','-e',f'const sharp=require("{R}/node_modules/sharp");sharp("{raw}").withIccProfile("srgb",{{attach:false}}).png().toFile("{out}")'],check=True,capture_output=True)
def render(tag, doc, rendition='Default', size=1024, outdir='plates', assets=()):
    os.makedirs(outdir,exist_ok=True)
    out=f'{outdir}/{tag}-{rendition}-{size}.png'
    if os.path.exists(out): return out
    name=f'{outdir}/x.icon'; shutil.rmtree(name,ignore_errors=True); os.makedirs(name+'/Assets')
    for a in assets: shutil.copy(a,name+'/Assets/')
    json.dump(doc,open(name+'/icon.json','w'))
    raw=out.replace('.png','.p3.png')
    r=subprocess.run([ICT,name,"--export-image","--output-file",raw,"--platform","macOS","--rendition",rendition,"--width",str(size),"--height",str(size),"--scale","1","--design-generation","27"],capture_output=True)
    if r.returncode or not os.path.exists(raw): print('FAIL',tag,r.stderr.decode()[:300]); return None
    conv(raw,out); return out
c=lambda v: 'srgb:'+','.join(f'{x/255:.5f}' for x in v)+',1.00000'
if __name__=='__main__':
    for t,v in PLATES.items():
        for rend in ('Default','Dark'):
            render(t,{"fill":{"solid":c(v)},"groups":[],"supported-platforms":{"squares":"shared"}},rend)
    print('ok')
