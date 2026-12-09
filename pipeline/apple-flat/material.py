#!/usr/bin/env python3
"""Apple Podcasts: the Liquid Glass material, as measured, into the flat.

Takes the rimmed flat that pipeline/specular-flat.mjs writes (the bundle's
three layers verbatim, their fades, and the rim BAND GEOMETRY) and replaces
its paints and shadows with the laws read off ictool on this icon
(pipeline/README.md, "Apple Podcasts: the rim shadow, and the laws on the
real backdrop"):

  shadow  cast by the layer's RIM, not its filled silhouette:
          SourceAlpha out blur(SourceAlpha, 14) -> blur 18 -> dy 33 ->
          black at ALPHA[n]  (1024-px figures)
  bend    the person only: what its body refracts, as paths beneath it
          (refract.py; "Apple Podcasts: the person's refraction as paths")
  fade    the rings': as it was, raised only where the fill it implies
          would leave the gamut (ring 2: ictool's plus-lighter blue clips
          at 255). The person's: 1 - its measured transmittance
  fill    per row, so that the unrimmed flat equals ictool with specular
          off:  C = (T - (1 - a) B) / a   over the layer's interior, B
          being the backdrop under the layer's own shadow
  shade   the shade law on what is ACTUALLY beneath the band (the plate
          for ring 1, ring 1 for ring 2, both rings and the plate for the
          person), less the layer's own shadow, with its contact term
  light   the light law on the layer's own surface, opaque

Everything this adds is marked for the flat variant (pipeline/README.md,
"Glass and flat variants: the markers"): the shadow <use>s, rims and the
refraction band carry data-variant="glass", the fade wrappers
data-flat-mask="", and each refitted fill keeps the rimmed flat's own fill
as a flat-only twin (<id>-flat, data-variant="flat") named by the path's
data-flat-fill.

Every colour is sampled from headless-Chrome renders of the flat as it is
being built (rsvg mishandles display-p3, and Chrome is what the audit
scores), layer by layer, so each law sees the backdrop the flat really has.

  node pipeline/apple-flat/ablate.mjs <work>/abl
  node pipeline/specular-flat.mjs apply --only apple --file icon.svg \
       --src <(git show 63ec16c:platforms/apple/icon.svg) --out <work>/rim.svg \
       --layer "#apple-material-1-layer" --layer "#apple-material-2-layer" --layer "#apple-material-3-layer"
  python3 pipeline/apple-flat/material.py --rim <work>/rim.svg --abl <work>/abl --work <work> \
       [--out platforms/apple/icon.svg] [--no-refraction]
"""
import argparse
import hashlib
import os
import re
import shutil
import subprocess

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import refract

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
N = 1024
ID = "apple"
LAYERS = (1, 2, 3)  # ring 1 (outer), ring 2 (inner), person: the flat's paint order
FILL = {1: f"{ID}-ring1", 2: f"{ID}-ring2", 3: f"{ID}-person"}
# ictool with specular off and nothing above the layer in the way
TARGET = {1: "so_onlyRing1", 2: "so_noPerson", 3: "specOff"}

# ---- the measured constants (1024-px units) ------------------------------
RIM_SIGMA = 14    # the rim: SourceAlpha out its own blur at this sigma
SHADOW_SIGMA = 18
SHADOW_DY = 33
ALPHA = {1: 0.058, 2: 0.190, 3: 0.747}  # flood opacity; ~ shadow.opacity x the layer's alpha
CONTACT = 0.094   # x ALPHA: the extra darkening in the first 3 px outside a side edge
MARGIN = 12       # px kept clear of every edge when a layer's interior is read
EDGE = 4          # px kept clear of a ring's edge behind the person, once the person's fade is its measured one
LUMA = np.array([0.2126, 0.7152, 0.0722])


def law_shade(v):
    """outside a side-facing edge, on the backdrop (sRGB-coded 8-bit)"""
    v = np.asarray(v, float)
    return np.clip(1.225 * v - 0.357 * (v * LUMA).sum(-1, keepdims=True) - 34.8, 0, 255)


def law_light(v):
    """inside an up- or down-facing edge, on the layer's own colour"""
    v = np.asarray(v, float)
    return np.clip(1.271 * v - 0.273 * (v * LUMA).sum(-1, keepdims=True) + 51.2, 0, 255)


# ---- Chrome ----------------------------------------------------------------
def render(svg, cache):
    key = hashlib.sha1(svg.encode()).hexdigest()[:16]
    png = os.path.join(cache, key + ".png")
    if not os.path.exists(png):
        tmp = os.path.join(cache, "c" + key)
        os.makedirs(tmp, exist_ok=True)
        with open(os.path.join(tmp, "icon.svg"), "w") as f:
            f.write(svg)
        with open(os.path.join(tmp, "wrap.html"), "w") as f:
            f.write("<!doctype html><html><head><style>html,body{margin:0;padding:0}"
                    f"img{{width:{N}px;height:{N}px;display:block}}</style></head>"
                    '<body><img src="icon.svg"></body></html>')
        for _ in range(3):
            subprocess.run([CHROME, "--headless=new", "--disable-gpu", f"--screenshot={png}",
                            f"--window-size={N},{N}", "--default-background-color=00000000",
                            os.path.join(tmp, "wrap.html")],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if os.path.exists(png):
                break
        shutil.rmtree(tmp, ignore_errors=True)
        if not os.path.exists(png):
            raise SystemExit(f"headless Chrome wrote no screenshot - is {CHROME} installed?")
    return np.asarray(Image.open(png).convert("RGB")).astype(np.float32)


# ---- the rimmed flat, in parts ----------------------------------------------
def parse(svg):
    m = re.match(r"(<svg[^>]*>)<defs>(.*?)</defs>(.*)</svg>$", svg.strip(), re.S)
    if not m:
        raise SystemExit("unexpected flat: no <defs> first")
    parts = {"head": m.group(1), "defs": m.group(2)}
    m = re.match(rf'(<path fill="url\(#{ID}-plate\)"[^>]*/>)(.*)$', m.group(3), re.S)
    parts["plate"], rest = m.groups()
    for n in LAYERS:
        m = re.match(rf'(<use href="#{ID}-material-{n}-layer"[^>]*/>)(<g mask=.*?</g></g></g>)'
                     rf'<g id="{ID}-specular-{n}"[^>]*>(<path [^>]*/>)(<path [^>]*/>)</g>(.*)$', rest, re.S)
        if not m:
            raise SystemExit(f"unexpected flat: layer {n} is not shadow / masked layer / rim")
        parts[f"use{n}"], parts[f"layer{n}"], parts[f"shade{n}"], parts[f"light{n}"], rest = m.groups()
    if rest:
        raise SystemExit("unexpected flat: trailing elements")
    return mark(parts)


def mark(parts):
    """The flat-variant markers on the parts the material owns, before any
    fill is refitted: the fill each layer has now is its flat fill."""
    def ensure(tag, attr):
        return tag if attr.split("=")[0] in tag else re.sub(r"\s*(/?)>$", lambda m: f" {attr}{m.group(1)}>", tag)
    for n in LAYERS:
        parts[f"use{n}"] = ensure(parts[f"use{n}"], 'data-variant="glass"')
        parts[f"layer{n}"] = re.sub(r"^<g mask=[^>]*>", lambda m: ensure(m.group(0), 'data-flat-mask=""'), parts[f"layer{n}"])
        gid = FILL[n]
        if f'id="{gid}-flat"' not in parts["defs"]:
            grad = re.search(rf'<linearGradient id="{re.escape(gid)}".*?</linearGradient>', parts["defs"], re.S).group(0)
            twin = grad.replace(f'id="{gid}"', f'id="{gid}-flat" data-variant="flat"', 1)
            parts["defs"] = parts["defs"].replace(grad, grad + twin, 1)
        if "data-flat-fill" not in parts[f"layer{n}"]:
            parts[f"layer{n}"] = parts[f"layer{n}"].replace(
                f'fill="url(#{gid})"', f'fill="url(#{gid})" data-flat-fill="url(#{gid}-flat)"', 1)
    return parts


def build(parts, upto=3, stage="full"):
    """The flat up to layer `upto`; that layer drawn as its shadow only
    ('shadow'; 'bare' is the same without it), shadow and paint ('layer'),
    or with its rim ('full')."""
    out = [parts["head"], "<defs>", parts["defs"], "</defs>", parts["plate"]]
    for n in LAYERS[:upto]:
        if n == 3:  # part of the backdrop: beneath the person's shadow as well
            out.append(parts.get("refraction", ""))
        out.append(parts[f"use{n}"])
        if n == upto and stage in ("shadow", "bare"):
            if stage == "shadow":  # the <use> casts nothing unless its layer is in the document
                out.append(f"<defs>{parts[f'layer{n}']}</defs>")
            break
        out.append(parts[f"layer{n}"])
        if n == upto and stage == "layer":
            break
        out += [f'<g id="{ID}-specular-{n}" data-variant="glass">', parts[f"shade{n}"], parts[f"light{n}"], "</g>"]
    out.append("</svg>")
    return "".join(out)


def white_on_black(markup, cache):
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
           f'<rect width="32" height="32" fill="#000"/>{markup}</svg>')
    return render(svg, cache)[..., 0] / 255


def silhouette(parts, n, cache):
    inner = re.search(rf'<g id="{ID}-material-{n}-layer">.*</g></g>', parts[f"layer{n}"], re.S).group(0)
    inner = inner[:-len("</g>")]  # drop the masked wrapper's close
    return white_on_black(re.sub(r'fill="url\([^)]*\)"', 'fill="#fff"', inner), cache)


def band(parts, n, which, cache):
    d = re.search(r' d="([^"]*)"', parts[f"{which}{n}"]).group(1)
    return white_on_black(f'<path fill="#fff" fill-rule="evenodd" d="{d}"/>', cache) > 0.5


# ---- writers ----------------------------------------------------------------
def fmt(x, places=3):
    return (f"{x:.{places}f}".rstrip("0").rstrip(".")) or "0"


def set_gradient(parts, gid, stops, y0, y1):
    body = "".join(f'<stop offset="{fmt(o)}" stop-color="#{int(round(c[0])):02x}{int(round(c[1])):02x}{int(round(c[2])):02x}"/>'
                   for o, c in stops)
    grad = (f'<linearGradient id="{gid}" x1="0" y1="{fmt(y0, 4)}" x2="0" y2="{fmt(y1, 4)}" '
            f'gradientUnits="userSpaceOnUse">{body}</linearGradient>')
    pattern = rf'<linearGradient id="{re.escape(gid)}".*?</linearGradient>'
    if re.search(pattern, parts["defs"], re.S):
        parts["defs"] = re.sub(pattern, lambda _: grad, parts["defs"], flags=re.S)
    else:
        parts["defs"] += grad


def simplify(ys, cols, tol):
    """Douglas-Peucker over a colour-against-y polyline: the stops to keep."""
    keep = [0, len(ys) - 1]

    def split(a, b):
        if b <= a + 1:
            return
        t = (ys[a + 1:b] - ys[a]) / (ys[b] - ys[a])
        err = np.abs(cols[a] + (cols[b] - cols[a]) * t[:, None] - cols[a + 1:b]).max(1)
        k = int(err.argmax())
        if err[k] > tol:
            keep.append(a + 1 + k)
            split(a, a + 1 + k)
            split(a + 1 + k, b)

    split(0, len(ys) - 1)
    return sorted(keep)


def band_stops(img, mask, law, tol=1.5, step=4):
    """Mean colour of `img` over `mask` per 4-px row bin, through `law`,
    as gradient stops in root (32-unit) coordinates."""
    rows = np.where(mask.any(1))[0]
    ys, cols = [], []
    for r0 in range(rows.min(), rows.max() + 1, step):
        m = mask[r0:r0 + step]
        if m.sum() < 6:
            continue
        ys.append(r0 + m.shape[0] / 2)
        cols.append((img[r0:r0 + step] * m[..., None]).sum((0, 1)) / m.sum())
    ys, cols = np.array(ys), law(np.array(cols))
    keep = simplify(ys, cols, tol)
    y0, y1 = ys[0] / 32, ys[-1] / 32
    return [((ys[i] / 32 - y0) / (y1 - y0), cols[i]) for i in keep], y0, y1


# ---- the material -----------------------------------------------------------
def rim_shadow(parts, n):
    """The four-primitive drop shadow with the rim taken first: what casts
    is the layer's alpha less its own blur, a soft band inside the edge."""
    f = (f'<filter id="{ID}-material-{n}-shadow" filterUnits="userSpaceOnUse" x="-8" y="-8" width="48" height="48">'
         f'<feGaussianBlur in="SourceAlpha" stdDeviation="{fmt(RIM_SIGMA / 32, 4)}" result="i"/>'
         '<feComposite in="SourceAlpha" in2="i" operator="out" result="r"/>'
         f'<feGaussianBlur in="r" stdDeviation="{fmt(SHADOW_SIGMA / 32, 4)}" result="b"/>'
         f'<feOffset in="b" dy="{fmt(SHADOW_DY / 32, 5)}" result="o"/>'
         f'<feFlood flood-color="#000" flood-opacity="{fmt(ALPHA[n])}" result="c"/>'
         '<feComposite in="c" in2="o" operator="in"/></filter>')
    pattern = rf'<filter id="{ID}-material-{n}-shadow".*?</filter>'
    if not re.search(pattern, parts["defs"], re.S):
        raise SystemExit(f"no shadow filter for layer {n}")
    parts["defs"] = re.sub(pattern, lambda _: f, parts["defs"], flags=re.S)


def fade(parts, n):
    """(alpha per 1024 row, the gradient's match) from the layer's fade mask"""
    g = re.search(rf'(<linearGradient id="{ID}-material-{n}-fade"[^>]*y1="([^"]*)" y2="([^"]*)">)(.*?)</linearGradient>',
                  parts["defs"], re.S)
    y1, y2 = float(g.group(2)) * 32, float(g.group(3)) * 32
    stops = [(float(o), float(a)) for o, a in re.findall(r'offset="([^"]*)"[^>]*stop-opacity="([^"]*)"', g.group(4))]
    t = np.clip((np.arange(N) + 0.5 - y1) / (y2 - y1), 0, 1)
    return np.interp(t, [s[0] for s in stops], [s[1] for s in stops]), g, (y1, y2), [s[0] for s in stops]


def interior(sd, n):
    """Layer n's own surface: inside it, clear of every edge, not under a higher layer."""
    m = sd[n] < -MARGIN
    for k in LAYERS:
        if k > n:
            m &= sd[k] > MARGIN
        elif k < n:
            m &= np.abs(sd[k]) > MARGIN
    return m


def raise_fade(parts, n, sd, target, cache):
    """A normal-blend fill cannot exceed 255: where the fade would ask it
    to, the fade rises to a >= max_c (T - B) / (255 - B)."""
    back = render(build(parts, n, "shadow"), cache)
    a, g, (y1, y2), offsets = fade(parts, n)
    m = interior(sd, n)
    raised = a.copy()
    for r in np.where(m.sum(1) >= 8)[0]:
        t, b = target[r][m[r]].mean(0), back[r][m[r]].mean(0)
        need = float(np.max((t - b) / np.maximum(255 - b, 1e-3)))
        raised[r] = max(a[r], min(need + 0.01, 1))
    if np.max(raised - a) < 0.005:
        return False
    vals = []
    for o in offsets:
        y = y1 + o * (y2 - y1)
        vals.append(float(np.clip(raised[int(np.clip(y - 12, 0, N - 1)):int(np.clip(y + 12, 1, N))].mean(), 0, 1)))
    stops = "".join(f'<stop offset="{o:.3f}" stop-color="#fff" stop-opacity="{v:.3f}"/>' for o, v in zip(offsets, vals))
    parts["defs"] = parts["defs"].replace(g.group(0), g.group(1) + stops + "</linearGradient>")
    return True


def layer_d(parts, n):
    return re.search(r' d="([^"]*)"', parts[f"layer{n}"]).group(1)


def refraction(parts, cache):
    """The backdrop as the person's body bends it (refract.py), beneath the
    person: a band R0 deep inside the body's edge in the outer disk's paint,
    the bowl in the plate's and the bent inner disk in its own. Each paint is
    the flat's own backdrop, sampled where the law looks, as a gradient."""
    r = refract.Refraction(layer_d(parts, 3), layer_d(parts, 1), layer_d(parts, 2))
    seen = r.remap(render(build(parts, 2), cache))  # plate, both rings, their rims and shadows
    d, masks = r.paths(), r.regions()
    for name in ("outer", "plate", "inner"):
        stops, y0, y1 = band_stops(seen, masks[name], lambda v: v)
        set_gradient(parts, f"{ID}-refraction-{name}", stops, y0 * 32, y1 * 32)  # the group is in 1024 units
    x0, y0, x1, y1 = (int(v) for v in r.box())
    parts["defs"] += (f'<mask id="{ID}-refraction-band" maskUnits="userSpaceOnUse" x="0" y="0" width="{N}" height="{N}">'
                      f'<path fill="#fff" fill-rule="evenodd" d="{d["band"]}"/></mask>')
    lights = ""
    for ring in ("outer", "inner"):  # each ring's light band where the body shows it: one colour, the mean of what the law samples
        c = seen[masks[f"{ring}-light"]].mean(0)
        lights += f'<path fill="#{int(round(c[0])):02x}{int(round(c[1])):02x}{int(round(c[2])):02x}" d="{d[f"{ring}-light"]}"/>'
    parts["refraction"] = (f'<g id="{ID}-refraction" transform="scale(.03125)" data-variant="glass"><g mask="url(#{ID}-refraction-band)">'
                           f'<path fill="url(#{ID}-refraction-outer)" d="M{x0} {y0}h{x1 - x0}v{y1 - y0}h{x0 - x1}z"/>'
                           f'<path fill="url(#{ID}-refraction-plate)" d="{d["plate"]}"/>'
                           f'<path fill="url(#{ID}-refraction-inner)" d="{d["inner"]}"/>{lights}</g></g>')
    return r, {k: len(v) for k, v in d.items()}


def band_paints(parts, r, target, cache):
    """The band's three paints against ictool. A pixel of the band is
    A + K * paint (A the person's own share, K what its fade and shadow let
    through: read off two renders, the band black and the band white), so
    the paint that reads as the target T is (T - A) / K. Per row over each
    region, as refit_fill does for a layer's own colour; it takes in what the
    law leaves out (the glass is a little lighter along its top edge and
    darker down its sides than in its middle)."""
    def stack(colour):
        band = re.sub(r'fill="[^"]*"', f'fill="{colour}"', parts["refraction"])
        return render(build({**parts, "refraction": band}, 3, "layer"), cache)
    black, white = stack("#000"), stack("#fff")
    k = (white - black) / 255
    want = np.clip((target - black) / np.maximum(k, 0.02), 0, 255)
    depth, masks, err = r.depth_map(), r.regions(), {}
    for name in ("outer", "plate", "inner"):
        m = masks[name] & (depth > 3)
        stops, y0, y1 = band_stops(want, m, lambda v: v)
        set_gradient(parts, f"{ID}-refraction-{name}", stops, y0 * 32, y1 * 32)
        t = np.clip(((np.arange(N) + 0.5) / 32 - y0) / (y1 - y0), 0, 1)
        fit = np.stack([np.interp(t, [o for o, _ in stops], [c[i] for _, c in stops]) for i in range(3)], 1)
        err[name] = float(np.sqrt((((want - fit[:, None, :]) * k) ** 2)[m].mean()))
    return err


def measured_fade(parts, n, r, abl):
    """The person's fade from its measured transmittance: 1 - tau at the
    fade's own stops. With the band beneath it the ring edges no longer
    have to hide in the fill."""
    tau = refract.person_transmittance(r, abl)
    _, g, (y1, y2), offsets = fade(parts, n)
    vals = [1 - float(tau[int(np.clip(y1 + o * (y2 - y1), 0, N - 1))]) for o in offsets]
    stops = "".join(f'<stop offset="{o:.3f}" stop-color="#fff" stop-opacity="{v:.3f}"/>' for o, v in zip(offsets, vals))
    parts["defs"] = parts["defs"].replace(g.group(0), g.group(1) + stops + "</linearGradient>")
    return vals


def refit_fill(parts, n, sd, target, cache, step=8, tol=1.0, m=None):
    """C(y) = (T - (1 - a) B) / a: the fill under which the unrimmed flat
    reads as ictool with specular off, row bin by row bin."""
    back = render(build(parts, n, "shadow"), cache)
    a = fade(parts, n)[0]
    if m is None:
        m = interior(sd, n)
    rows = np.where(m.sum(1) >= 8)[0]
    ys, cols = [], []
    for r0 in range(rows.min(), rows.max() + 1, step):
        mm = m[r0:r0 + step]
        if mm.sum() < 16:
            continue
        aa = a[r0:r0 + step][:, None, None]
        ys.append(r0 + step / 2)
        cols.append(((target[r0:r0 + step] - (1 - aa) * back[r0:r0 + step]) / aa)[mm].mean(0))
    ys, cols = np.array(ys), np.clip(np.array(cols), 0, 255)
    keep = simplify(ys, cols, tol)
    # the layer's paths sit under scale(.03125): the fill gradient is in 1024 units
    set_gradient(parts, FILL[n], [((ys[i] - ys[0]) / (ys[-1] - ys[0]), cols[i]) for i in keep], ys[0], ys[-1])
    return len(keep)


def paint_shade(parts, n, cache):
    # what the band is drawn over, less the layer's own shadow: the law's constants and the
    # contact term were read on that backdrop (on the shadowed one the flat scores 0.1 worse)
    back = render(build(parts, n, "bare"), cache)
    c = CONTACT * ALPHA[n]
    stops, y0, y1 = band_stops(back, band(parts, n, "shade", cache), lambda v: law_shade(v * (1 - c)))
    set_gradient(parts, f"{ID}-specular-{n}-shade", stops, y0, y1)
    return len(stops)


def paint_light(parts, n, cache):
    surface = render(build(parts, n, "layer"), cache)  # the layer's own colour, unrimmed
    stops, y0, y1 = band_stops(surface, band(parts, n, "light", cache), law_light)
    set_gradient(parts, f"{ID}-specular-{n}-light", stops, y0, y1)
    parts[f"light{n}"] = re.sub(r'fill="[^"]*"( fill-opacity="[^"]*")?',
                                f'fill="url(#{ID}-specular-{n}-light)"', parts[f"light{n}"], count=1)
    return len(stops)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--rim", required=True, help="the rimmed flat from pipeline/specular-flat.mjs")
    ap.add_argument("--abl", required=True, help="directory written by pipeline/apple-flat/ablate.mjs")
    ap.add_argument("--work", required=True, help="scratch directory for Chrome renders")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "../../platforms/apple/icon.svg"))
    ap.add_argument("--no-refraction", action="store_true", help="leave the band out and keep the person's September fade (the control)")
    args = ap.parse_args()
    out_scene = os.path.join(os.path.dirname(os.path.abspath(args.out)), "scene.ts")
    apple_scene = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../platforms", ID, "scene.ts")
    if os.path.exists(out_scene) or os.path.exists(apple_scene):
        raise SystemExit(
            f"refusing to write platforms/{ID}/icon.svg (uses scene.ts): edit fit.json / derived.json (or run `node pipeline/scene/derive.ts --only {ID}`), then run `node pipeline/scene/compile.ts --only {ID}`."
        )
    abl = lambda name: np.asarray(Image.open(os.path.join(args.abl, name + ".png")).convert("RGB")).astype(np.float64)
    cache = os.path.join(args.work, "chrome")
    os.makedirs(cache, exist_ok=True)

    parts = parse(open(args.rim).read())
    sd = {}
    for n in LAYERS:
        inside = silhouette(parts, n, cache) > 0.5
        sd[n] = ndi.distance_transform_edt(~inside) - ndi.distance_transform_edt(inside)
    for n in LAYERS:
        rim_shadow(parts, n)
    for n in LAYERS:
        target = np.asarray(Image.open(os.path.join(args.abl, TARGET[n] + ".png")).convert("RGB")).astype(np.float32)
        if n == 3 and not args.no_refraction:
            r, sizes = refraction(parts, cache)
            print(f"refraction: A0 {refract.A0}, R0 {refract.R0}, pw {refract.PW}; " + ", ".join(f"{k} {v} B" for k, v in sizes.items()))
            vals = measured_fade(parts, n, r, abl)
            print(f"layer 3: fade from the measured transmittance, {vals[0]:.3f} to {vals[-1]:.3f}")
        raised = raise_fade(parts, n, sd, target, cache)
        m = None
        if n == 3 and not args.no_refraction:
            # the person's own colour is read where nothing is bent: the head, and the body deeper than R0
            depth = r.depth_map()
            m = (sd[3] < -MARGIN) & ~((depth > 0) & (depth <= refract.R0)) & (np.abs(sd[1]) > EDGE) & (np.abs(sd[2]) > EDGE)
        fill = refit_fill(parts, n, sd, target, cache, m=m)
        if n == 3 and not args.no_refraction:
            err = band_paints(parts, r, target, cache)
            print("refraction: band paints refitted to ictool, rms of the fit " + ", ".join(f"{k} {v:.1f}" for k, v in err.items()))
        shade = paint_shade(parts, n, cache)
        light = paint_light(parts, n, cache)
        print(f"layer {n}: shadow alpha {ALPHA[n]}, fade {'raised' if raised else 'kept'}, "
              f"fill {fill} stops, shade {shade} stops, light {light} stops")
    svg = build(parts) + "\n"
    with open(args.out, "w") as f:
        f.write(svg)
    print(f"wrote {os.path.normpath(args.out)} ({len(svg)} B)")


if __name__ == "__main__":
    main()
