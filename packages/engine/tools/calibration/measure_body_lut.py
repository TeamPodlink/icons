#!/usr/bin/env python3
# Measure the body Liquid Glass lighting field from squircle-exploration.icon
# (bare gray body, no layers) as a (normal-angle x depth) LUT.
#
# Key facts this measurement established (2026-07-05):
#   - the field is fully parameterized by (outward-normal angle, signed body
#     distance): for a squircle, normal angle == arc position, so corners are
#     captured implicitly (no separate "corner glow" elements needed)
#   - the field is NEUTRAL (max chroma deviation ~1/255) and plain-ADDITIVE
#     with clamp over any fill (verified on the purple L0: R/G scale ~1.0,
#     B "scale" 0.77 is just 255-saturation)
#   - the EDT must treat the canvas border as outside (the body touches the
#     canvas top/bottom; without padding, the flat-section rims read as deep
#     interior and the LUT top/bottom rows are wrong)
#   - d<0 LUT bins are garbage (premultiplied transparent fringe) — the
#     shader clamps its lookup to d>=0
#
# Run after reconstituting squircle-exploration.icon
# (spec: tools/calibration/icons/, see its README) and rendering it at 4096
# (ictool) to <scratch>/squircle-4096.png. Writes the EDT and analytic
# body-light LUTs (180 angle bins x 208 depth bins,
# d = -4..48 px @0.25, row = (phi+pi)/2pi*180).
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

CAL = Path(__file__).resolve().parents[2] / "calibration"
ap = argparse.ArgumentParser()
ap.add_argument("--scratch", required=True, type=Path)
ap.add_argument("--outdir", type=Path, default=CAL)
a = ap.parse_args()

img4 = np.asarray(Image.open(a.scratch / "squircle-4096.png").convert("RGBA")).astype(np.float32)
A4 = img4[..., 3]/255.0
N = 4098
INF = 1e7; S2 = 2**0.5
idx = np.arange(N, dtype=np.float64)

def scan(d, top_down):
    rng = range(1, N) if top_down else range(N-2, -1, -1)
    step = -1 if top_down else 1
    for i in rng:
        prev = d[i+step]
        cand = np.minimum(d[i], prev+1.0)
        cand[1:] = np.minimum(cand[1:], prev[:-1]+S2)
        cand[:-1] = np.minimum(cand[:-1], prev[1:]+S2)
        aa = np.minimum.accumulate(cand-idx)+idx
        bb = (np.minimum.accumulate((cand+idx)[::-1]))[::-1]-idx
        d[i] = np.minimum(aa, np.minimum(bb, cand))
    return d

def edt(mask):
    inside = mask > 0.5
    d0 = np.where(inside, INF, 0.0)
    b = inside & ((~inside[np.r_[0, 0:N-1], :]) | (~inside[np.r_[1:N, N-1], :]) |
                  (~inside[:, np.r_[0, 0:N-1]]) | (~inside[:, np.r_[1:N, N-1]]))
    d0[b] = np.clip(mask[b]-0.5, 0.01, 1.0)
    d0 = scan(d0, True); d0 = scan(d0, False); d0 = scan(d0, True)
    return d0

Ap = np.zeros((N, N)); Ap[1:-1, 1:-1] = A4   # canvas border = outside
bsd4 = (np.where(Ap > 0.5, edt(Ap), -edt(1.0-Ap))[1:-1, 1:-1]).astype(np.float32)/4.0

def boxblur(arr, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(arr, [(r+1, r) if k == ax else (0, 0) for k in (0, 1)], mode="edge"), axis=ax)
        arr = (c[2*r+1:, :]-c[:-2*r-1, :])/(2*r+1) if ax == 0 else (c[:, 2*r+1:]-c[:, :-2*r-1])/(2*r+1)
    return arr
bs = boxblur(boxblur(bsd4.astype(np.float64), 6), 6)
gy, gx = np.gradient(bs)
phi4 = np.arctan2(-gy, -gx).astype(np.float32)

np.save(a.scratch / "bsd4_padded.npy", bsd4)
np.save(a.scratch / "phi4_padded.npy", phi4)

F = img4[..., :3].mean(axis=2)
F -= F[1536:2560, 1536:2560].mean()
NB = 180; D0, D1, DS = -4.0, 48.0, 0.25
ND = int((D1-D0)/DS)
a.outdir.mkdir(parents=True, exist_ok=True)


def write_lut(name, depth, angle, delta, visible):
    # The consumers clamp at the rim. Replicate its first opaque depth
    # into the fringe bins and interpolate empty bins between samples.
    depth_bin = np.clip(((np.maximum(depth, 0) - D0) / DS).astype(int), 0, ND - 1)
    angle_bin = np.rint((angle + np.pi) / (2 * np.pi) * NB).astype(int) % NB
    ids = angle_bin[visible] * ND + depth_bin[visible]
    sums = np.bincount(ids, weights=delta[visible], minlength=NB * ND).reshape(NB, ND)
    counts = np.bincount(ids, minlength=NB * ND).reshape(NB, ND)
    lut = sums / np.maximum(counts, 1)
    for d in range(int(-D0 / DS), ND):
        sampled = np.flatnonzero(counts[:, d])
        lut[:, d] = np.interp(np.arange(NB), sampled, lut[sampled, d], period=NB)
    lut[:, :int(-D0 / DS)] = lut[:, int(-D0 / DS), None]
    np.save(a.outdir / name, lut.astype(np.float32))
    print(f"wrote {a.outdir / name} (range {lut.min():.1f}..{lut.max():.1f})")


ys, xs = np.nonzero((bsd4 > -1) & (bsd4 < D1 + 2))
delta = F[ys, xs]
visible = A4[ys, xs] > 0.98
write_lut("body-light-lut.npy", bsd4[ys, xs], phi4[ys, xs], delta,
          visible & (bsd4[ys, xs] < D1))

# The engine and Metal use the polynomial's Newton foot point and
# outward normal. Evaluate them at the 4096 render's pixel centers.
smax, *coef = np.load(CAL / "body-corner-poly.npy")
poly = np.zeros(2 * len(coef) - 1)
poly[::2] = coef
corner = np.polynomial.Polynomial(poly)
slope = corner.deriv()
x = (xs + 0.5) / 4
y = (ys + 0.5) / 4
dx, dy = np.minimum(x, 1024 - x), np.minimum(y, 1024 - y)
jx, jy = np.where(x < 512, 1, -1), np.where(y < 512, 1, -1)
root2 = np.sqrt(2)
s, q = (dx - dy) / root2, (dx + dy) / root2
t = np.clip(s, -smax, smax)
for _ in range(3):
    f = corner(t / smax)
    df = slope(t / smax) / smax
    t = np.clip(t - ((t - s) + (f - q) * df) / (1 + df**2), -smax, smax)
df = slope(t / smax) / smax
corner_depth = ((q - corner(t / smax)) - (s - t) * df) / np.sqrt(1 + df**2)
flat_depth = np.minimum(dx, dy)
use_corner = corner_depth < flat_depth
nx = np.where(use_corner, (df - 1) * jx, np.where(dx < dy, -jx, 0))
ny = np.where(use_corner, (-df - 1) * jy, np.where(dx < dy, 0, -jy))
depth = np.minimum(corner_depth, flat_depth)
write_lut("body-light-lut-analytic.npy", depth, np.arctan2(ny, nx), delta,
          visible & (depth < D1))
