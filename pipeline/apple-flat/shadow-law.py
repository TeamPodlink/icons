#!/usr/bin/env python3
"""How Liquid Glass casts a shadow, read off Apple Podcasts.

  python3 pipeline/apple-flat/shadow-law.py <abl dir from ablate.mjs>

Each layer's shadow is isolated as the fractional darkening r = 1 - A/B
between two ictool renders that differ only in that group's `shadow`
(specular off in both, so no rim band is in the way), then fitted as
alpha x a blurred, shifted source, three ways:

  filled   the silhouette M                      (the generic law, material-flat.mjs)
  knocked  the silhouette, cut out by the caster ( x (1 - M) )
  rim      M x (1 - blur(M, s)): the layer's rim, a soft band inside the edge

and the rim family once more with ONE (s, sigma, dy) for all three layers.
The person is read outside its silhouette only (inside, the field is seen
through the person's own translucency); the rings everywhere, since a
plus-lighter ring shows its backdrop's darkening 1:1.

Layer silhouettes: the person from packages/engine/calibration/
person-mask-1024.png (the bundle's 1_person.svg at 1024), the rings as the
bundle's circles (2_circle2.svg r 232 at 512,466; 3_circle1.svg r 372 at
512,474).
"""
import itertools
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

abl = sys.argv[1]
repo = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
load = lambda t: np.asarray(Image.open(os.path.join(abl, t + ".png")).convert("RGBA")).astype(np.float32)
yy, xx = np.mgrid[0:1024, 0:1024] + 0.5
person = np.asarray(Image.open(os.path.join(repo, "packages/engine/calibration/person-mask-1024.png")).convert("L")).astype(np.float32) / 255
sd_person = ndi.distance_transform_edt(person <= 0.5) - ndi.distance_transform_edt(person > 0.5)
sd_ring1 = np.hypot(xx - 512, yy - 474) - 372
sd_ring2 = np.hypot(xx - 512, yy - 466) - 232
body = ndi.binary_erosion(load("specShOff")[..., 3] > 250, iterations=30)  # clear of the canvas rim

# layer: (shadow on, shadow off, signed distance, read outside only, shadow.opacity, layer alpha)
CASES = {
    "ring 1": ("so_onlyRing1", "so_onlyRing1_shOff", sd_ring1, False, 0.40, 0.17),
    "ring 2": ("so_noPerson", "so_noPerson_sh1", sd_ring2, False, 1.44, 0.18),
    "person": ("so_shPerson", "specShOff", sd_person, True, 0.84, 0.95 * 0.87),
    "person, rings hidden": ("so_personOnly", "so_personOnly_shOff", sd_person, True, 0.84, 0.95 * 0.87),
}
RIM_S, SIGMA, DY = (10, 14, 18, 22, 26), (14, 16, 18, 20, 23), (29, 33, 37)
tables = {}
for name, (on, off, sd, outside, opacity, alpha) in CASES.items():
    a, b = load(on)[..., :3], load(off)[..., :3]
    r = (1 - a / np.maximum(b, 1)).mean(-1)
    sel = body & (sd < 120) & ((sd > 1.5) if outside else True)
    m = np.clip(0.5 - sd, 0, 1)
    t = r[sel]

    def fit(source):
        s = source[sel]
        k = (s * t).sum() / max((s * s).sum(), 1e-9)
        return 1000 * np.sqrt(((t - k * s) ** 2).mean()), k

    # per-channel darkening where the shadow is strong: equal fractions = black at an alpha
    strong = sel & (r > 0.5 * t.max())
    per_channel = (1 - a[strong] / np.maximum(b[strong], 1)).mean(0)
    print(f"== {name}: no-shadow rms {1000 * np.sqrt((t ** 2).mean()):.2f} (x1000 of the backdrop), "
          f"peak {t.max():.3f}, R/G/B darkening where strong {per_channel.round(3)}")
    filled = {(s, d): fit(np.roll(ndi.gaussian_filter(m, s), d, 0)) for s in (16, 20, 23, 26) for d in (26, 33, 40)}
    knocked = {(s, d): fit(np.roll(ndi.gaussian_filter(m, s), d, 0) * (1 - m)) for s in (16, 20, 23, 26) for d in (26, 33, 40)}
    rim = {}
    for rs in RIM_S:
        band = m * (1 - ndi.gaussian_filter(m, rs))
        for s in SIGMA:
            blurred = ndi.gaussian_filter(band, s)
            for d in DY:
                rim[(rs, s, d)] = fit(np.roll(blurred, d, 0))
    tables[name] = rim
    for label, tab in (("filled ", filled), ("knocked", knocked), ("rim    ", rim)):
        best = min(tab, key=lambda g: tab[g][0])
        print(f"   {label} best {best}: rms {tab[best][0]:.2f}, alpha {tab[best][1]:.4f}")
    print(f"   filled  at the header's sigma 23, dy 33: rms {filled[(23, 33)][0]:.2f}, alpha {filled[(23, 33)][1]:.4f}")

layers = ("ring 1", "ring 2", "person")
cost = lambda g: sum(tables[k][g][0] / min(v[0] for v in tables[k].values()) for k in layers)
print("== one rim law for the three layers (rim sigma, blur sigma, dy), best first")
for g in sorted(tables["person"], key=cost)[:5]:
    print(f"   {g}: cost {cost(g):.3f}  " + "  ".join(f"{k} rms {tables[k][g][0]:.2f} alpha {tables[k][g][1]:.3f}" for k in CASES))
g = (14, 18, 33)
print("== at the adopted (14, 18, 33): alpha against the bundle's shadow.opacity x the layer's alpha")
for k in layers:
    opacity, alpha = CASES[k][4], CASES[k][5]
    print(f"   {k}: alpha {tables[k][g][1]:.3f}  shadow.opacity {opacity} x layer alpha {alpha:.2f} = {opacity * alpha:.3f}  ratio {tables[k][g][1] / (opacity * alpha):.2f}")
