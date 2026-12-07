#!/usr/bin/env python3
"""Recolour a traced flat to its master by least squares, all paints at once.

With the geometry, the gradient axes, the stop offsets and every opacity held
fixed, what Chrome renders is LINEAR in the document's colours: source-over
compositing, gradient interpolation, antialiasing and a blur of a one-colour
shape all are. So each colour's share of each pixel can be measured instead of
modelled — render the flat with that colour white and every other colour of
the glyph black — and the colours that bring the render closest to the master
are one bounded least-squares solve per channel. Unlike regrade.py this reads
through stacks: a gore painted as an opaque gradient under three translucent
overlays (airshow) is solved as the stack it is, edges included.

  python3 pipeline/regrade-flat/recolour.py <flat.svg> <master.png> <out.svg>
      [--group "<substring of the glyph group's opening tag>"]  default "scale("
      [--densify <n>]   first give every gradient n evenly spaced stops, each on
                        the line between its neighbours (the render does not
                        change) — more colours for the solve to measure
      [--ridge 1e-3]    pull toward the colour the document already has, in
                        units of the mean squared weight: a colour that barely
                        shows keeps its value
      [--work <dir>]

Three colours go into one render (one per channel: the channels never mix).
Prints the glyph's rms against the master before, as the solve predicts, and
as Chrome renders the result.
"""
import argparse, hashlib, os, re, subprocess, sys
import numpy as np
from PIL import Image
from scipy.optimize import lsq_linear

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ap = argparse.ArgumentParser()
ap.add_argument("flat"); ap.add_argument("master"); ap.add_argument("out")
ap.add_argument("--group", default="scale("); ap.add_argument("--densify", type=int, default=0)
ap.add_argument("--ridge", type=float, default=1e-3); ap.add_argument("--work", default="/tmp/regrade-flat-work")
a = ap.parse_args(); os.makedirs(a.work, exist_ok=True)

def raster(svg):
    h = hashlib.sha1(svg.encode()).hexdigest()[:16]; png = os.path.join(a.work, f"r-{h}.png")
    for _ in range(3):
        if os.path.exists(png): break
        d = os.path.join(a.work, f"c-{h}"); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "icon.svg"), "w").write(svg)
        open(os.path.join(d, "wrap.html"), "w").write('<!doctype html><html><head><style>html,body{margin:0;padding:0}img{width:1024px;height:1024px;display:block}</style></head><body><img src="icon.svg"></body></html>')
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", f"--screenshot={png}", "--window-size=1024,1024", "--default-background-color=00000000", os.path.join(d, "wrap.html")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return np.asarray(Image.open(png).convert("RGB")).astype(np.float32)
half = lambda im: im.reshape(512, 2, 512, 2, -1).mean((1, 3))
def parse(c):
    c = c.strip(); m = re.fullmatch(r"#([0-9a-fA-F]{3})", c)
    if m: c = "#" + "".join(ch * 2 for ch in m.group(1))
    m = re.fullmatch(r"#([0-9a-fA-F]{6})", c)
    if m: return [int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)]
    m = re.fullmatch(r"rgb\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*\)", c)
    if m: return [float(m.group(i)) for i in (1, 2, 3)]
    return None
hexc = lambda v: "#%02X%02X%02X" % tuple(int(round(min(255, max(0, x)))) for x in v)

src = open(a.flat).read()
g0 = src.rindex("<g", 0, src.index(a.group)); head, body = src[:g0], src[g0:]
if a.densify:
    def dens(m):
        stops = [(float(re.search(r'offset="([^"]*)"', s).group(1)) if 'offset="' in s else 0.0,
                  parse(re.search(r'stop-color="([^"]*)"', s).group(1)),
                  float(re.search(r'stop-opacity="([^"]*)"', s).group(1)) if "stop-opacity" in s else 1.0) for s in re.findall(r"<stop\b[^>]*>", m.group(3))]
        if len(stops) < 2 or any(s[1] is None for s in stops): return m.group(0)
        lo, hi = stops[0][0], stops[-1][0]
        if hi - lo < 1e-6: return m.group(0)
        offs = sorted(set([round(o, 4) for o, _, _ in stops] + [round(lo + (hi - lo) * k / (a.densify - 1), 4) for k in range(a.densify)]))
        def at(o):
            for (o0, c0, a0), (o1, c1, a1) in zip(stops, stops[1:]):
                if o0 <= o <= o1: t = 0 if o1 == o0 else (o - o0) / (o1 - o0); return [c0[k] + t * (c1[k] - c0[k]) for k in range(3)], a0 + t * (a1 - a0)
            return stops[-1][1], stops[-1][2]
        xml = ""
        for o in offs:
            c, al = at(o); xml += f'<stop stop-color="{hexc(c)}"' + (f' stop-opacity="{("%.3f" % al).rstrip("0").rstrip(".")}"' if al < 0.9995 else "") + f' offset="{("%.4f" % o).rstrip("0").rstrip(".") or "0"}"/>'
        return f"<{m.group(1)}{m.group(2)}>{xml}</{m.group(1)}>"
    body = re.sub(r"<(linearGradient|radialGradient)\b([^>]*)>(.*?)</\1>", dens, body, flags=re.S)
COL = re.compile(r'\b(stop-color|fill|stroke)="([^"]+)"')
params = [(m.start(2), m.end(2), parse(m.group(2))) for m in COL.finditer(body) if parse(m.group(2)) is not None]
P = len(params)
def with_colours(cols):
    out, pos = [], 0
    for (s, e, _), c in zip(params, cols): out.append(body[pos:s]); out.append(c); pos = e
    return head + "".join(out) + body[pos:]
base = half(raster(with_colours(["#000000"] * P)))
W = np.zeros((512 * 512, P), np.float32)
for i in range(0, P, 3):
    cols = ["#000000"] * P
    for k, c in enumerate(["#FF0000", "#00FF00", "#0000FF"]):
        if i + k < P: cols[i + k] = c
    im = half(raster(with_colours(cols))) - base
    for k in range(3):
        if i + k < P: W[:, i + k] = im[..., k].ravel() / 255
    print(f"\rmeasured {min(i + 3, P)}/{P} colours", end="", file=sys.stderr)
print(file=sys.stderr)
mrgba = np.asarray(Image.open(a.master).convert("RGBA")).astype(np.float32)
valid = (half(mrgba[..., 3:4])[..., 0] > 254).ravel(); master = half(mrgba[..., :3]).reshape(-1, 3)
touched = (W.sum(1) > 0.02) & valid
A = W[touched].astype(np.float64); cur = np.array([p[2] for p in params], float)
lam = a.ridge * (A ** 2).sum() / P
Aug = np.vstack([A, np.sqrt(lam) * np.eye(P)])
new = np.zeros_like(cur)
for k in range(3):
    b = np.concatenate([(master[touched, k] - base.reshape(-1, 3)[touched, k]).astype(np.float64), np.sqrt(lam) * cur[:, k]])
    new[:, k] = lsq_linear(Aug, b, bounds=(0, 255)).x
rms = lambda img: float(np.sqrt(((img.reshape(-1, 3)[touched] - master[touched]) ** 2).mean()))
before = half(raster(head + body)); pred = base.reshape(-1, 3) + W @ new
out = with_colours([hexc(c) for c in new]); open(a.out, "w").write(out)
moved = np.abs(new - cur).max(1)
print(f"{P} colours, {int(touched.sum())} px (512 render): rms {rms(before):.2f} → {float(np.sqrt(((pred[touched] - master[touched]) ** 2).mean())):.2f} predicted → {rms(half(raster(out))):.2f} rendered; "
      f"colours moved by a median {np.median(moved):.0f}, max {moved.max():.0f} /255; wrote {a.out}")
