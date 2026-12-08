# Shared by the shape-rim instruments: signed distance to the icon's outer edge and the edge's outward normal.
# Signed distance (px, positive inside, 0 at the 50%-alpha contour) and outward-normal angle of the ictool mask.
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
def geom(alpha):
    a=alpha.astype(np.float32)/255
    # the mask is tangent to the frame on its straight runs: pad so the frame itself is an edge
    inside=np.pad(a>=0.5,1)
    din=ndi.distance_transform_edt(inside)[1:-1,1:-1]; dout=ndi.distance_transform_edt(~inside)[1:-1,1:-1]
    inside=inside[1:-1,1:-1]
    s=np.where(inside,din-0.5,-(dout-0.5)).astype(np.float32)
    sm=ndi.gaussian_filter(np.pad(s,8,mode='reflect',reflect_type='odd'),3)[8:-8,8:-8]
    gy,gx=np.gradient(sm)
    ang=np.degrees(np.arctan2(-gy,-gx))  # outward normal: 0=right, 90=down, -90=up
    return s,ang
def load(p): return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)
