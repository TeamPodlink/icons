#!/usr/bin/env python3
"""Apple Podcasts: the Liquid Glass material, as measured, into the flat.

Takes the scene (the bundle's three layers verbatim, their fades, the rim
BAND GEOMETRY and the refraction contours) and refits its paints and
shadows with the laws read off ictool on this icon (pipeline/README.md,
"Apple Podcasts: the rim shadow, and the laws on the real backdrop"):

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

It reads the scene sources (platforms/apple/scene.ts, fit.json, derived.json)
and writes only fit.json: the shadows, fades, fills, the refraction band's
paints and each rim's shade and light. The geometry is not its own: the rim
bands come from derive.ts and the refraction contours from refract.py, both
in derived.json; the flat-variant paints and markers are scene.ts's.

Every colour is sampled from headless-Chrome renders of the icon as it is
being built (rsvg mishandles display-p3, and Chrome is what the audit
scores), compiled by the scene compiler stage by stage, so each law sees
the backdrop the icon really has.

  node pipeline/apple-flat/ablate.mjs <work>/abl
  python3 pipeline/apple-flat/refract.py
  python3 pipeline/apple-flat/material.py --abl <work>/abl --work <work> [--out platforms/apple/fit.json]
  node pipeline/scene/compile.ts --only apple
"""
import argparse
import copy
import hashlib
import os
import shutil
import subprocess

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

import refract
import scene_io

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
N = 1024
ID = "apple"
LAYERS = (1, 2, 3)  # ring 1 (outer), ring 2 (inner), person: the paint order
LID = refract.LAYER_IDS  # their ids in scene.ts and fit.json (paints and layers)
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


# ---- the scene, stage by stage ----------------------------------------------
class Stack:
    """The scene sources being refitted: `fit` is what this file writes."""

    def __init__(self, inputs, cache):
        self.scene, self.fit, self.derived, self.cache = inputs["scene"], inputs["fit"], inputs["derived"], cache
        self.layer = {n: next(i for i, it in enumerate(self.scene["items"]) if it["kind"] == "layer" and it["id"] == LID[n])
                      for n in LAYERS}
        self.geometry = refract.layer_geometry(self.scene)

    def svg(self, upto=3, stage="full", fit=None):
        """The icon up to layer `upto`; that layer drawn as its shadow only
        ('shadow'; 'bare' is the stack beneath it without it), shadow and
        paint ('layer'), or with its rim ('full')."""
        k = self.layer[upto]
        items = copy.deepcopy(self.scene["items"][:k + (stage != "bare")])
        if stage in ("layer", "shadow"):
            items[-1]["effects"]["rim"] = False
        svg = scene_io.compile_svg({**self.scene, "items": items}, fit or self.fit, self.derived)
        if stage == "shadow":  # the <use> casts nothing unless its layer is in the document
            i = svg.rindex(f'<g mask="url(#{ID}-material-{upto}-mask)"')
            j = svg.rindex("</svg>")
            svg = svg[:i] + "<defs>" + svg[i:j] + "</defs>" + svg[j:]
        return svg

    def render(self, upto=3, stage="full", fit=None):
        return render(self.svg(upto, stage, fit), self.cache)

    def silhouette(self, n):
        if n == 3:
            shape = f'<path fill-rule="evenodd" d="{self.geometry[n]}"/>'
        else:
            cx, cy, r = self.geometry[n]
            shape = f'<circle cx="{cx}" cy="{cy}" r="{r}"/>'
        return white_on_black(f'<g fill="#fff" transform="scale(.03125)">{shape}</g>', self.cache)

    def band(self, n, which):
        d = self.derived["rims"][LID[n]][which]["d"]
        return white_on_black(f'<path fill="#fff" fill-rule="evenodd" d="{d}"/>', self.cache) > 0.5


def white_on_black(markup, cache):
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
           f'<rect width="32" height="32" fill="#000"/>{markup}</svg>')
    return render(svg, cache)[..., 0] / 255


# ---- fit.json values ---------------------------------------------------------
def rnd(x, places=3):
    x = round(float(x), places)
    return int(x) if x.is_integer() else x


def hexc(c):
    return "#" + "".join(f"{int(round(v)):02x}" for v in c)


def gradient(stops, y0, y1):
    """a fit.json linear paint: vertical, userSpaceOnUse, [offset, colour] stops"""
    return {"kind": "linear", "x1": 0, "y1": rnd(y0, 4), "x2": 0, "y2": rnd(y1, 4), "units": "userSpaceOnUse",
            "stops": [[rnd(o), hexc(c)] for o, c in stops]}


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
def rim_shadow(st, n):
    """The four-primitive drop shadow with the rim taken first: what casts
    is the layer's alpha less its own blur, a soft band inside the edge."""
    st.fit["layers"][LID[n]]["shadow"] = {"kind": "rim", "rimSigma": rnd(RIM_SIGMA / 32, 4), "sigma": rnd(SHADOW_SIGMA / 32, 4),
                                          "dy": rnd(SHADOW_DY / 32, 5), "color": "#000", "opacity": ALPHA[n]}


def fade(st, n):
    """(alpha per 1024 row, the fade, its y1 and y2 in 1024 px, its offsets) from fit.json"""
    f = st.fit["layers"][LID[n]]["fade"]
    y1, y2 = f["y1"] * 32, f["y2"] * 32
    offsets = [o for o, _ in f["stops"]]
    t = np.clip((np.arange(N) + 0.5 - y1) / (y2 - y1), 0, 1)
    return np.interp(t, offsets, [a for _, a in f["stops"]]), f, (y1, y2), offsets


def interior(sd, n):
    """Layer n's own surface: inside it, clear of every edge, not under a higher layer."""
    m = sd[n] < -MARGIN
    for k in LAYERS:
        if k > n:
            m &= sd[k] > MARGIN
        elif k < n:
            m &= np.abs(sd[k]) > MARGIN
    return m


def raise_fade(st, n, sd, target):
    """A normal-blend fill cannot exceed 255: where the fade would ask it
    to, the fade rises to a >= max_c (T - B) / (255 - B)."""
    back = st.render(n, "shadow")
    a, f, (y1, y2), offsets = fade(st, n)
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
    f["stops"] = [[rnd(o), rnd(v)] for o, v in zip(offsets, vals)]
    return True


def refraction(st):
    """The backdrop as the person's body bends it (refract.py's contours in
    derived.json), beneath the person: a band R0 deep inside the body's edge
    in the outer disk's paint, the bowl in the plate's and the bent inner
    disk in its own. Each paint is the icon's own backdrop, sampled where
    the law looks, as a gradient (in 1024 units, like the group)."""
    r = refract.Refraction(st.geometry[3], st.geometry[1], st.geometry[2])
    group = next(i for i in st.scene["items"] if i["kind"] == "group" and i.get("id") == f"{ID}-refraction")
    x, y, w, h = group["shapes"][0]["rect"]
    x0, y0, x1, y1 = r.body.box
    if not (x <= x0 and y <= y0 and x + w >= x1 and y + h >= y1):
        raise SystemExit(f"scene.ts: the refraction group's outer rect no longer covers the body ({x0:.0f} {y0:.0f} {x1:.0f} {y1:.0f})")
    seen = r.remap(st.render(2))  # plate, both rings, their rims and shadows
    masks = r.regions()
    for name in ("outer", "plate", "inner"):
        stops, y0, y1 = band_stops(seen, masks[name], lambda v: v)
        st.fit["paints"][BAND[name]] = gradient(stops, y0 * 32, y1 * 32)
    for ring in ("outer", "inner"):  # each ring's light band where the body shows it: one colour, the mean of what the law samples
        st.fit["paints"][BAND[f"{ring}-light"]] = hexc(seen[masks[f"{ring}-light"]].mean(0))
    return r


BAND = {"outer": "refractionOuter", "plate": "refractionPlate", "inner": "refractionInner",
        "outer-light": "refractionOuterLight", "inner-light": "refractionInnerLight"}


def band_paints(st, r, target):
    """The band's three paints against ictool. A pixel of the band is
    A + K * paint (A the person's own share, K what its fade and shadow let
    through: read off two renders, the band black and the band white), so
    the paint that reads as the target T is (T - A) / K. Per row over each
    region, as refit_fill does for a layer's own colour; it takes in what the
    law leaves out (the glass is a little lighter along its top edge and
    darker down its sides than in its middle)."""
    def stack(colour):
        return st.render(3, "layer", {**st.fit, "paints": {**st.fit["paints"], **{p: colour for p in BAND.values()}}})
    black, white = stack("#000"), stack("#fff")
    k = (white - black) / 255
    want = np.clip((target - black) / np.maximum(k, 0.02), 0, 255)
    depth, masks, err = r.depth_map(), r.regions(), {}
    for name in ("outer", "plate", "inner"):
        m = masks[name] & (depth > 3)
        stops, y0, y1 = band_stops(want, m, lambda v: v)
        st.fit["paints"][BAND[name]] = gradient(stops, y0 * 32, y1 * 32)
        t = np.clip(((np.arange(N) + 0.5) / 32 - y0) / (y1 - y0), 0, 1)
        fit = np.stack([np.interp(t, [o for o, _ in stops], [c[i] for _, c in stops]) for i in range(3)], 1)
        err[name] = float(np.sqrt((((want - fit[:, None, :]) * k) ** 2)[m].mean()))
    return err


def measured_fade(st, n, r, abl):
    """The person's fade from its measured transmittance: 1 - tau at the
    fade's own stops. With the band beneath it the ring edges no longer
    have to hide in the fill."""
    tau = refract.person_transmittance(r, abl)
    _, f, (y1, y2), offsets = fade(st, n)
    vals = [1 - float(tau[int(np.clip(y1 + o * (y2 - y1), 0, N - 1))]) for o in offsets]
    f["stops"] = [[rnd(o), rnd(v)] for o, v in zip(offsets, vals)]
    return vals


def refit_fill(st, n, sd, target, step=8, tol=1.0, m=None):
    """C(y) = (T - (1 - a) B) / a: the fill under which the unrimmed icon
    reads as ictool with specular off, row bin by row bin."""
    back = st.render(n, "shadow")
    a = fade(st, n)[0]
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
    st.fit["paints"][LID[n]] = gradient([((ys[i] - ys[0]) / (ys[-1] - ys[0]), cols[i]) for i in keep], ys[0], ys[-1])
    return len(keep)


def paint_shade(st, n):
    # what the band is drawn over, less the layer's own shadow: the law's constants and the
    # contact term were read on that backdrop (on the shadowed one the flat scores 0.1 worse)
    back = st.render(n, "bare")
    c = CONTACT * ALPHA[n]
    stops, y0, y1 = band_stops(back, st.band(n, "shade"), lambda v: law_shade(v * (1 - c)))
    st.fit["layers"][LID[n]]["rim"]["shade"] = gradient(stops, y0, y1)
    return len(stops)


def paint_light(st, n):
    surface = st.render(n, "layer")  # the layer's own colour, unrimmed
    stops, y0, y1 = band_stops(surface, st.band(n, "light"), law_light)
    st.fit["layers"][LID[n]]["rim"]["light"] = gradient(stops, y0, y1)
    return len(stops)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--abl", required=True, help="directory written by pipeline/apple-flat/ablate.mjs")
    ap.add_argument("--work", required=True, help="scratch directory for Chrome renders")
    ap.add_argument("--out", default=scene_io.path(ID, "fit.json"), help="where to write fit.json")
    args = ap.parse_args()
    inputs = scene_io.load(ID)
    if inputs["derived"].get("key") != inputs["key"]:
        raise SystemExit(f"derived.json key is stale: run `node pipeline/scene/derive.ts --only {ID}` (the rim bands) first")
    for pid, k in refract.stamps(inputs["derived"]).items():
        if k is None:
            print(f"warn: {pid} has no key stamp (imported); python3 pipeline/apple-flat/refract.py retraces it")
        elif k != inputs["key"][:12]:
            raise SystemExit(f"{pid} was traced against key {k}, not {inputs['key'][:12]}: run python3 pipeline/apple-flat/refract.py first")
    abl = lambda name: np.asarray(Image.open(os.path.join(args.abl, name + ".png")).convert("RGB")).astype(np.float64)
    cache = os.path.join(args.work, "chrome")
    os.makedirs(cache, exist_ok=True)

    st = Stack(inputs, cache)
    sd = {}
    for n in LAYERS:
        inside = st.silhouette(n) > 0.5
        sd[n] = ndi.distance_transform_edt(~inside) - ndi.distance_transform_edt(inside)
    for n in LAYERS:
        rim_shadow(st, n)
    for n in LAYERS:
        target = np.asarray(Image.open(os.path.join(args.abl, TARGET[n] + ".png")).convert("RGB")).astype(np.float32)
        if n == 3:
            r = refraction(st)
            print(f"refraction: A0 {refract.A0}, R0 {refract.R0}, pw {refract.PW}")
            vals = measured_fade(st, n, r, abl)
            print(f"layer 3: fade from the measured transmittance, {vals[0]:.3f} to {vals[-1]:.3f}")
        raised = raise_fade(st, n, sd, target)
        m = None
        if n == 3:
            # the person's own colour is read where nothing is bent: the head, and the body deeper than R0
            depth = r.depth_map()
            m = (sd[3] < -MARGIN) & ~((depth > 0) & (depth <= refract.R0)) & (np.abs(sd[1]) > EDGE) & (np.abs(sd[2]) > EDGE)
        fill = refit_fill(st, n, sd, target, m=m)
        if n == 3:
            err = band_paints(st, r, target)
            print("refraction: band paints refitted to ictool, rms of the fit " + ", ".join(f"{k} {v:.1f}" for k, v in err.items()))
        shade = paint_shade(st, n)
        light = paint_light(st, n)
        print(f"layer {n}: shadow alpha {ALPHA[n]}, fade {'raised' if raised else 'kept'}, "
              f"fill {fill} stops, shade {shade} stops, light {light} stops")
    scene_io.write(args.out, st.fit)
    print(f"wrote {os.path.relpath(args.out, scene_io.ROOT)}; next: node pipeline/scene/compile.ts --only {ID}")


if __name__ == "__main__":
    main()
