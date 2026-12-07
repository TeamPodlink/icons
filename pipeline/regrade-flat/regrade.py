#!/usr/bin/env python3
"""Regrade a traced flat's paints to its master, shape by shape.

A QuiverAI vector carries the model's own reading of the artwork's colours
(ledger, "airshow: graded to the master"): the --grade step fixes the mean
with ONE affine RGB map. This tool measures every paint on its own. The
geometry is not touched — no path, no gradient axis, no transform:

  1. id map    the flat with every painted element in a flat code colour,
               antialiasing off, rasterised by headless Chrome: which element
               shows at each pixel of the 1024 render.
  2. t map     the flat with every gradient's stops replaced by black → white:
               the pixel's value IS its position t along that gradient's own
               axis, whatever the gradient's geometry (linear, radial,
               gradientTransform) — Chrome does the geometry.
  3. per paint over the pixels where its elements show (eroded --erode px so
               antialiased edges stay out): a solid fill becomes the master's
               mean there; a gradient gets --stops stops, evenly spaced over
               the t range it actually shows, their colours the least-squares
               piecewise-linear fit of the master along t.

--refit-axis also re-measures each LINEAR gradient's axis: the master's
colour over the paint's pixels is fitted as a plane per channel, the axis is
the principal direction of those three slopes, and it runs from the paint's
first to its last pixel along that direction (userSpaceOnUse in the glyph
group's own units; any gradientTransform is dropped with the old axis). It
is kept only where it lowers that paint's rms by --axis-gain (default 10%).
--promote <rms> does the same for a SOLID fill whose mean leaves more than
<rms>: it becomes a linear gradient on the measured axis.

Elements that are translucent (opacity, stop-opacity) or filtered are left
exactly as they are and their pixels are kept out of every fit, unless
--drop names them (CSS-less: a substring of the element's fill id), in which
case they are removed and what lay beneath is fitted through.

  python3 pipeline/regrade-flat/regrade.py <flat.svg> <master.png> <out.svg>
      [--group "<substring of the glyph group's opening tag>"] [--stops 6]
      [--erode 2] [--drop <id substring> …] [--work <dir>] [--min-px 400]
      [--refit-axis] [--axis-gain 0.1] [--promote <rms>]

Prints one line per paint (pixels, rms before → after against the master) and
the interior rms of the whole glyph before → after.
"""
import argparse, hashlib, os, re, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
ap = argparse.ArgumentParser()
ap.add_argument("flat"); ap.add_argument("master"); ap.add_argument("out")
ap.add_argument("--group", default='scale(')
ap.add_argument("--stops", type=int, default=6)
ap.add_argument("--erode", type=int, default=2)
ap.add_argument("--min-px", type=int, default=400)
ap.add_argument("--drop", action="append", default=[])
ap.add_argument("--work", default="/tmp/regrade-flat-work")
ap.add_argument("--refit-axis", action="store_true"); ap.add_argument("--axis-gain", type=float, default=0.1)
ap.add_argument("--promote", type=float, default=None)
a = ap.parse_args()
os.makedirs(a.work, exist_ok=True)

def raster(svg, tag):
    h = hashlib.sha1(svg.encode()).hexdigest()[:16]
    png = os.path.join(a.work, f"{tag}-{h}.png")
    if not os.path.exists(png):
        d = os.path.join(a.work, f"c-{h}"); os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "icon.svg"), "w").write(svg)
        open(os.path.join(d, "wrap.html"), "w").write('<!doctype html><html><head><style>html,body{margin:0;padding:0}img{width:1024px;height:1024px;display:block}</style></head><body><img src="icon.svg"></body></html>')
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", f"--screenshot={png}", "--window-size=1024,1024", "--default-background-color=00000000", os.path.join(d, "wrap.html")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return np.asarray(Image.open(png).convert("RGBA")).astype(np.float64)

src = open(a.flat).read()
g0 = src.index(a.group); g0 = src.rindex("<g", 0, g0)          # the glyph group: everything after the plate
head, body = src[:g0], src[g0:]
if a.drop:
    for sub in a.drop:
        body, n = re.subn(r'<(path|circle|ellipse|use)\b[^>]*%s[^>]*/>' % re.escape(sub), "", body)
        print(f"dropped {n} element(s) matching {sub}")
SHAPE = re.compile(r'<(path|circle|ellipse|rect|polygon)\b[^>]*?/>')
GRAD = re.compile(r'<(linearGradient|radialGradient)\b([^>]*)>(.*?)</\1>', re.S)
grads = {re.search(r'id="([^"]+)"', m.group(2)).group(1): m for m in GRAD.finditer(body)}
translucent_grads = {i for i, m in grads.items() if "stop-opacity" in m.group(3)}
shapes = []
for m in SHAPE.finditer(body):
    t = m.group(0); f = re.search(r'\bfill="([^"]+)"', t)
    if not f or f.group(1) == "none": continue
    ref = re.match(r'url\(#(.+)\)', f.group(1))
    fixed = bool(re.search(r'\b(opacity|fill-opacity|filter|mask)="', t)) or (ref and ref.group(1) in translucent_grads)
    shapes.append(dict(span=m.span(), tag=t, fill=f.group(1), grad=ref.group(1) if ref else None, fixed=fixed))
if re.search(r'<use\b|clip-path=|<g\b[^>]*(opacity|filter)=', body[body.index(">") + 1:]):
    sys.exit("this flat reuses or clips its shapes (<use>, clip-path, group opacity): the id map cannot tell what shows where — not supported")
code = lambda i: (40 + (i % 6) * 40, 40 + ((i // 6) % 6) * 40, 40 + ((i // 36) % 6) * 40)
hexc = lambda c: "#%02x%02x%02x" % tuple(int(round(min(255, max(0, v)))) for v in c)

def rewrite(fn, gradfn=None):
    out, pos = [], 0
    for i, s in enumerate(shapes):
        out.append(body[pos:s["span"][0]]); out.append(fn(i, s)); pos = s["span"][1]
    out.append(body[pos:]); b = "".join(out)
    if gradfn: b = GRAD.sub(gradfn, b)
    return b
strip = lambda t: re.sub(r'\s(opacity|fill-opacity|stroke-opacity|filter)="[^"]*"', "", t)
def as_id(i, s):
    c = hexc(code(i)); t = strip(s["tag"]); t = re.sub(r'\bfill="[^"]+"', f'fill="{c}"', t)
    return re.sub(r'\bstroke="[^"]+"', f'stroke="{c}"', t)
crisp = lambda b: b.replace("<g", '<g shape-rendering="crispEdges"', 1)
idmap = raster(head + crisp(rewrite(as_id)), "id")
tmap = raster(head + crisp(rewrite(lambda i, s: strip(s["tag"]) if s["grad"] else re.sub(r'\bfill="[^"]+"', 'fill="#808080"', strip(s["tag"])),
                                   lambda m: f'<{m.group(1)}{m.group(2)}><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#fff"/></{m.group(1)}>')), "t")[..., 0] / 255
master = np.asarray(Image.open(a.master).convert("RGBA")).astype(np.float64)
valid = ndi.binary_erosion(master[..., 3] > 250, iterations=2)   # ictool's own mask: artwork that runs off the canvas has no master there
master = master[..., :3]
before = raster(src, "before")[..., :3]
which = np.full(idmap.shape[:2], -1)
for i in range(len(shapes)):
    which[(np.abs(idmap[..., :3] - np.array(code(i))).max(-1) < 3) & (idmap[..., 3] > 250) & valid] = i
fixedpx = np.isin(which, [i for i, s in enumerate(shapes) if s["fixed"]])
paints = {}
for i, s in enumerate(shapes):
    if not s["fixed"]: paints.setdefault(s["grad"] or f"solid:{i}", []).append(i)
new_stops, new_solid, new_axis, promoted = {}, {}, {}, {}
gt = re.search(r'transform="translate\(([-\d.]+)[ ,]+([-\d.]+)\)\s*scale\(([-\d.]+)\)"', body[:body.index(">")])
def local(px, py):   # 1024-px render → the glyph group's own units
    if not gt: sys.exit("--refit-axis/--promote need the glyph group as translate(x y) scale(s)")
    tx, ty, sc = map(float, gt.groups()); return ((px + 0.5) / 32 - tx) / sc, ((py + 0.5) / 32 - ty) / sc
def stops_fit(t, M, K):
    lo, hi = np.percentile(t, 0.5), np.percentile(t, 99.5)
    if hi - lo <= 0.04 or K == 1: c = M.mean(0); return [(0.0, c)], np.sqrt(((c - M) ** 2).mean()), lo, hi
    n = len(t); offs = np.linspace(lo, hi, K); u = np.clip((t - lo) / (hi - lo), 0, 1) * (K - 1)
    j = np.minimum(u.astype(int), K - 2); w = u - j
    A = np.zeros((n, K)); A[np.arange(n), j] = 1 - w; A[np.arange(n), j + 1] = w
    # ridge toward the mean keeps a stop no pixel reaches from running away
    lam = 1e-3 * n / K; C = np.clip(np.linalg.solve(A.T @ A + lam * np.eye(K), A.T @ M + lam * M.mean(0)), 0, 255)
    return list(zip(offs, C)), np.sqrt(((A @ C - M) ** 2).mean()), lo, hi
def measured_axis(m, M):
    """Principal direction of the master's per-channel colour planes over the mask; the axis end to end."""
    yy, xx = np.nonzero(m); X = np.stack([xx - xx.mean(), yy - yy.mean()], 1).astype(float)
    B = np.linalg.lstsq(X, M - M.mean(0), rcond=None)[0]          # 2×3 slopes
    w, v = np.linalg.eigh(B @ B.T); d = v[:, -1]
    if abs(d[1]) >= abs(d[0]) and d[1] < 0 or abs(d[0]) > abs(d[1]) and d[0] < 0: d = -d
    p = X @ d; lo, hi = p.min(), p.max(); c = np.array([xx.mean(), yy.mean()])
    return c + lo * d, c + hi * d, (p - lo) / (hi - lo)
for key, idx in paints.items():
    m = np.isin(which, idx)
    m = ndi.binary_erosion(m, iterations=a.erode) if a.erode else m
    n = int(m.sum())
    if n < a.min_px: print(f"{key}: {n} px — left as it is"); continue
    M = master[m]; rb = np.sqrt(((before[m] - M) ** 2).mean())
    if key.startswith("solid:"):
        c = M.mean(0); new_solid[idx[0]] = hexc(c); ra = np.sqrt(((c - M) ** 2).mean())
        if a.promote is not None and ra > a.promote:
            p0, p1, t2 = measured_axis(m, M); st2, ra2, _, _ = stops_fit(t2, M, a.stops)
            if ra2 < ra * (1 - a.axis_gain) and len(st2) > 1:
                del new_solid[idx[0]]; promoted[idx[0]] = (local(*p0), local(*p1), st2)
                print(f"{key} {shapes[idx[0]]['fill']} → a {len(st2)}-stop gradient on the measured axis: {n} px, rms {rb:.2f} → {ra2:.2f} (its mean alone {ra:.2f})"); continue
        print(f"{key} {shapes[idx[0]]['fill']} → {hexc(c)}: {n} px, rms {rb:.2f} → {ra:.2f}")
        continue
    st, ra, lo, hi = stops_fit(tmap[m], M, a.stops); note = ""
    if a.refit_axis and grads[key].group(1) == "linearGradient":
        p0, p1, t2 = measured_axis(m, M); st2, ra2, lo2, hi2 = stops_fit(t2, M, a.stops)
        if ra2 < ra * (1 - a.axis_gain): st, note, ra = st2, f", axis re-measured ({ra:.2f} on the old one)", ra2; new_axis[key] = (local(*p0), local(*p1))
    new_stops[key] = st
    print(f"{key}: {n} px, {len(st)} stop(s), rms {rb:.2f} → {ra:.2f}{note}")

num = lambda v: ("%.2f" % v).rstrip("0").rstrip(".")
stops_xml = lambda st: "".join(f'<stop stop-color="{hexc(c).upper()}" offset="{("%.4f" % o).rstrip("0").rstrip(".") or "0"}"/>' for o, c in st)
axis_xml = lambda p0, p1: f'x1="{num(p0[0])}" y1="{num(p0[1])}" x2="{num(p1[0])}" y2="{num(p1[1])}" gradientUnits="userSpaceOnUse"'
def regrad(m):
    gid = re.search(r'id="([^"]+)"', m.group(2)).group(1)
    if gid not in new_stops: return m.group(0)
    attrs = f' id="{gid}" {axis_xml(*new_axis[gid])}' if gid in new_axis else m.group(2)
    return f"<{m.group(1)}{attrs}>{stops_xml(new_stops[gid])}</{m.group(1)}>"
prefix = re.search(r'id="([\w-]*?-q-)', body); prefix = prefix.group(1) if prefix else "regrade-"
def refill(i, s):
    if i in new_solid: return re.sub(r'\bfill="[^"]+"', f'fill="{new_solid[i].upper()}"', s["tag"])
    if i in promoted: return re.sub(r'\bfill="[^"]+"', f'fill="url(#{prefix}regrade-{i})"', s["tag"])
    return s["tag"]
out = rewrite(refill, regrad)
if promoted:
    defs = "".join(f'<linearGradient id="{prefix}regrade-{i}" {axis_xml(p0, p1)}>{stops_xml(st)}</linearGradient>' for i, (p0, p1, st) in promoted.items())
    out = out.replace("</defs>", defs + "</defs>", 1) if "</defs>" in out else out.replace(">", f"><defs>{defs}</defs>", 1)
out = head + out
open(a.out, "w").write(out)
after = raster(out, "after")[..., :3]
inside = ndi.binary_erosion(which >= 0, iterations=3) & ~fixedpx
r = lambda x: np.sqrt(((x[inside] - master[inside]) ** 2).mean())
print(f"glyph interior ({int(inside.sum())} px, 3 px eroded): rms {r(before):.2f} → {r(after):.2f}; wrote {a.out}")
