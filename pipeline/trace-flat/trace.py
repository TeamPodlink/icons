#!/usr/bin/env python3
"""Trace a raster-only bundle layer into a flat icon.svg.

For a platform whose bundle carries its artwork only as a PNG and for which no
official vector exists (icon-to-flat-svg, "Falling back to a trace"). The
bundle's own raster is the only tracing input; the glass master is never read
here (the audit scores against it afterwards).

  python3 pipeline/trace-flat/trace.py <platform-id> [--work <dir>] [--out <file>]

reads pipeline/<platform-id>-flat/trace.json and writes
platforms/<platform-id>/icon.svg. Needs numpy, scipy, Pillow, contourpy
(installed with matplotlib) and headless Chrome, which renders the result once
for the closing measurement (the icon itself does not depend on it).

Stages, all deterministic:

  target    the raster placed by the layer law (icon.json: natural size ×
            scale, centred, plus the translation) over the declared plate.
            Every paint is fitted to this composite.
  segment   hard regions: connected areas of low colour gradient (< g0 per
            px) are the seeds of a watershed on the gradient magnitude, so
            region borders run along the raster's own edges. An edge may be
            followed below g0 (g_lo, hysteresis) and its small gaps sealed
            (edge_close), so a chain of faint crisp edges (a row of feathers)
            still parts two regions.
  paint     each region gets a STACK of linear gradients: an opaque base on
            its best axis, then translucent overlays on other axes, their
            stop colours and opacities fitted together by least squares.
            Sums of gradients on different axes carry two-dimensional
            shading that one gradient cannot.
  features  what a stack cannot carry is crisp, low-contrast detail (a
            feather's edge, a fold's shadow). Where the smoothed residual of
            a region's stack exceeds tau, the connected area becomes a child
            shape painted as translucent overlays on its parent's paint.
  matte     region borders to sub-pixel precision: a border pixel's colour is
            a mix of its two regions' paints, and the mixing fraction is its
            coverage. Shapes are the 0.5 contour of those coverage fields.
  shapes    contours fitted with cubic Béziers (Schneider), corners kept.
            Regions are drawn back to front, each extended a few px under
            the ones drawn after it, so no border is antialiased twice. A
            region with several layers or children is a masked group (Chrome
            conflates the antialiasing of stacked or clip-path layers).

Solving the colours afterwards on Chrome renders (regrade-flat/recolour.py)
was tried and gains nothing: the paints are already least-squares fits to the
same target.
"""
import argparse, json, os, pickle, subprocess, time
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.optimize import least_squares, minimize
from contourpy import contour_generator

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
DEFAULTS = dict(
    g0=6.0,            # seeds: colour gradient below this (levels per px, sigma 1)
    g_lo=0.0,          # ... and, when set below g0, an edge stronger than g0 is followed down to this (hysteresis)
    edge_close=4,      # px: half the widest gap in an edge that is sealed before the seeds are labelled
    seed_min=300,      # px: smaller seeds are absorbed
    stops=6,           # stops per gradient
    max_layers=3,      # translucent overlays per region, at most
    layer_energy=100e3, # an overlay must take this much squared error (levels² × px² of the 1024 render) off its region
    feature_energy=80e3, # ... and a feature must hold this much before it is given a shape
    stops_min_area=3000, # px² of the 1024 render: a smaller region's gradients get at most 4 stops
    tau=6.0,           # feature threshold on the smoothed residual (levels)
    feature_min=500,   # px
    feature_grad=3.0,  # levels per px: an outline pixel with more gradient than this lies on a real edge
    feature_crisp=0.3, # share of a feature's outline that must lie on a real edge (soft blobs are left to the stack)
    feature_halfwidth=6, # px: a feature narrower than twice this everywhere is a rim band and is left to the stack
    feature_grow=14,   # px a feature may grow past its tau outline while the residual stays above tau / 3
    feature_open=2,    # px: opening radius, drops slivers along borders
    feature_smooth=2.5,  # px: Gaussian that rounds a feature's thresholded outline
    max_radials=3,     # radial overlays per region, at most
    max_depth=2,       # feature recursion
    feature_min_parent=6000, # px: a smaller region is not searched for features
    underlap=4,        # px a region extends under the ones drawn after it
    band=2.5,          # px either side of a border where the matte is measured
    tol=0.3,           # Bézier fit tolerance on a crisp border, px of the 1024 render
    tol_loose=1.0,     # ... on a border nobody sees sharply (hidden under a later region, or without contrast)
    smooth=1.5,        # px of arc: Gaussian along a crisp border between corners (takes out the matte's pixel noise)
    smooth_loose=4.0,  # ... along a border nobody sees sharply
    corner=38.0,       # degrees: a turn sharper than this is a corner
    samples=4000,      # pixels per fit
    stop_tol=1.5,      # levels: a stop within this of the line between its neighbours is dropped
)

# ---------------------------------------------------------------- raster, target
def hexrgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)

class Job:
    def __init__(self, cfg, work):
        self.cfg = {**DEFAULTS, **cfg}; self.work = work; os.makedirs(work, exist_ok=True)
        a = np.asarray(Image.open(os.path.join(ROOT, cfg["raster"])).convert("RGBA")).astype(np.float64)
        self.rgb, self.alpha = a[..., :3], a[..., 3] / 255
        self.h, self.w = self.alpha.shape
        icon = json.load(open(os.path.join(ROOT, cfg["icon"])))
        layer = next(l for g in icon["groups"] for l in g["layers"] if l["image-name"] == os.path.basename(cfg["raster"]))
        pos = layer.get("position", {}); scale = pos.get("scale", 1.0); tr = pos.get("translation-in-points", [0, 0])
        # the layer law, in 32-unit space: natural size × scale on the 1024-pt canvas, centred, plus the translation
        self.s = scale / 32; self.tx = (32 - self.w * self.s) / 2 + tr[0] / 32; self.ty = (32 - self.h * self.s) / 2 + tr[1] / 32
        for k in ("tol", "tol_loose", "smooth", "smooth_loose"): self.cfg[k] = self.cfg[k] / (self.s * 32)   # given in px of the 1024 render
        self.plate = [hexrgb(c) for c in cfg["plate"]]
        e = 1e-6; self.bleed = (self.tx <= e, self.ty <= e, self.tx + self.w * self.s >= 32 - e, self.ty + self.h * self.s >= 32 - e)   # raster edges on the icon's edge
        yy, xx = np.mgrid[0:self.h, 0:self.w]; self.xx, self.yy = xx.astype(float), yy.astype(float)
        v = np.clip((self.ty + (self.yy + 0.5) * self.s) / 32, 0, 1)[..., None]
        self.plate_r = self.plate[0] + (self.plate[1] - self.plate[0]) * v      # the plate under each raster pixel
        self.T = self.rgb * self.alpha[..., None] + self.plate_r * (1 - self.alpha[..., None])
        self.rng = np.random.default_rng(0)
        self.log = open(os.path.join(work, "trace.log"), "w")
    def say(self, *a):
        print(*a, flush=True); print(*a, file=self.log, flush=True)
    def target1024(self, ss=4):
        """The raster by the layer law over the plate, 1024 px, box-filtered from ss× supersampling."""
        H = 1024 * ss; k = self.s * 32 * ss
        pm = np.concatenate([self.rgb * self.alpha[..., None], self.alpha[..., None] * 255], -1).astype(np.float32)
        ch = [np.asarray(Image.fromarray(pm[..., c], mode="F").transform((H, H), Image.AFFINE, (1 / k, 0, -(self.tx * 32 * ss) / k, 0, 1 / k, -(self.ty * 32 * ss) / k), resample=Image.BICUBIC)).reshape(1024, ss, 1024, ss).mean((1, 3)) for c in range(4)]
        r = np.stack(ch, -1).astype(np.float64); y = ((np.arange(1024) + 0.5) / 1024)[:, None, None]
        bg = self.plate[0] + (self.plate[1] - self.plate[0]) * y; a = np.clip(r[..., 3:4] / 255, 0, 1)
        return np.clip(r[..., :3] + bg * (1 - a), 0, 255)

# ---------------------------------------------------------------- segmentation
def gradmag(rgb, sigma=1.0):
    g = 0
    for c in range(3):
        g = g + ndi.gaussian_filter(rgb[..., c], sigma, order=(0, 1)) ** 2 + ndi.gaussian_filter(rgb[..., c], sigma, order=(1, 0)) ** 2
    return np.sqrt(g)

def segment(J):
    c = J.cfg; sil = J.alpha >= 0.5
    idx = ndi.distance_transform_edt(J.alpha < 0.98, return_distances=False, return_indices=True)
    filled = J.rgb[idx[0], idx[1]]                     # opaque colours carried outward, so the silhouette is no edge
    g = gradmag(filled); J.grad = g
    edge = g >= c["g0"]
    if c["g_lo"] and c["g_lo"] < c["g0"]:              # hysteresis: a strong edge keeps its faint continuation
        el, _ = ndi.label(g >= c["g_lo"], structure=np.ones((3, 3))); keep = np.unique(el[edge])
        edge = np.isin(el, keep[keep > 0])
    if c["edge_close"]:                                # ... and gaps this small in an edge are sealed
        edge |= ndi.binary_closing(edge, structure=ndi.iterate_structure(ndi.generate_binary_structure(2, 1), c["edge_close"]))
    smooth = ~edge & ndi.binary_erosion(sil, iterations=2)
    lab, n = ndi.label(smooth); sizes = ndi.sum(smooth, lab, range(1, n + 1))
    markers = np.zeros(lab.shape, np.int32); k = 0
    for i in np.argsort(-sizes):
        if sizes[i] < c["seed_min"]: break
        k += 1; markers[lab == i + 1] = k
    markers[~sil] = -1
    ws = ndi.watershed_ift(np.clip(g * 4, 0, 65535).astype(np.uint16), markers); ws[~sil] = 0
    return ws

# ---------------------------------------------------------------- gradient stacks
def hat(t, n):
    x = np.clip(t, 0, 1) * (n - 1); i = np.minimum(x.astype(int), n - 2); f = x - i
    B = np.zeros((t.size, n)); r = np.arange(t.size); B[r, i] = 1 - f; B[r, i + 1] = f; return B

def axis_t(xy, ang, ext=None):
    d = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang))]); p = xy @ d
    if ext is None: ext = (float(p.min()), float(p.max()))
    return (p - ext[0]) / max(ext[1] - ext[0], 1e-9), ext

def forward(p, Bs, n, below=None):
    """The stack at the sample points. Without `below` the first layer is an opaque base (n colours); every other
    layer is an overlay (n opacities, n colours) composited source-over. With `below` (the parent's paint at the
    samples) every layer is an overlay on it."""
    if below is None: out = Bs[0] @ p[:3 * n].reshape(n, 3); o = 3 * n; ov = Bs[1:]
    else: out = below; o = 0; ov = Bs
    for B in ov:
        a = (B @ p[o:o + n])[:, None]; C = B @ p[o + n:o + 4 * n].reshape(n, 3); out = out * (1 - a) + a * C; o += 4 * n
    return out

def jacobian(p, Bs, n, below=None):
    N = Bs[0].shape[0]; based = below is None; ov = Bs[1:] if based else Bs; K = len(ov); o0 = 3 * n if based else 0; P = o0 + 4 * n * K
    outs = [Bs[0] @ p[:3 * n].reshape(n, 3) if based else below]; As, Cs = [], []; o = o0
    for B in ov:
        a = B @ p[o:o + n]; C = B @ p[o + n:o + 4 * n].reshape(n, 3); As.append(a); Cs.append(C)
        outs.append(outs[-1] * (1 - a[:, None]) + a[:, None] * C); o += 4 * n
    F = np.ones(N); Fs = [None] * (K + 1)                  # Fs[k]: what the layers above k let through
    for k in range(K, -1, -1):
        Fs[k] = F.copy()
        if k > 0: F = F * (1 - As[k - 1])
    Jm = np.zeros((N, 3, P))
    if based:
        for j in range(n):
            for c in range(3): Jm[:, c, 3 * j + c] = Fs[0] * Bs[0][:, j]
    o = o0
    for k in range(1, K + 1):
        B = ov[k - 1]; a = As[k - 1]
        for j in range(n):
            Jm[:, :, o + j] = (Fs[k] * B[:, j])[:, None] * (Cs[k - 1] - outs[k - 1])
            for c in range(3): Jm[:, c, o + n + 3 * j + c] = Fs[k] * a * B[:, j]
        o += 4 * n
    return Jm.reshape(N * 3, P)

CAND = np.arange(0, 180, 15)
def REG(n, N):
    """A stop no sample reaches copies its neighbour (first-difference penalty) instead of falling to black."""
    D = np.diff(np.eye(n), axis=0); return (D.T @ D) * (1e-3 * N / n) + 1e-9 * np.eye(n)

def basis(layer, xy, n):
    """A layer's stop basis at xy: position along a linear axis, or elliptical radius from a centre."""
    if layer["type"] == "lin": return hat(axis_t(xy, layer["ang"], layer["ext"])[0], n)
    t = np.radians(layer["rot"]); d = xy - np.array(layer["c"]); u = (d[:, 0] * np.cos(t) + d[:, 1] * np.sin(t)) / layer["r"][0]; v = (-d[:, 0] * np.sin(t) + d[:, 1] * np.cos(t)) / layer["r"][1]
    return hat(np.sqrt(u * u + v * v), n)

def fit_stack(xy, col, ext_xy, n, max_layers, worth, robust=False, radials=(), below=None):
    """Fit a stack to the samples xy/col. Axis extents are taken over ext_xy (the whole region). Linear overlays are
    added on the axis that best explains the residual while `worth(drop in mean squared error)` says so; then
    `radials`, elliptical overlays for the soft blobs found in the residual. With `below`, the stack is overlays on
    the parent's paint (a feature) and its first layer is taken whatever it is worth."""
    based = below is None
    def lin(ang, y):
        t, ext = axis_t(xy, ang, axis_t(ext_xy, ang)[1]); B = hat(t, n)
        sol = np.linalg.lstsq(B.T @ B + REG(n, len(xy)), B.T @ y, rcond=None)[0]
        return ((B @ sol - y) ** 2).sum(), ext, B, sol
    rms = lambda q, bs: float(np.sqrt(((forward(q, bs, n, below) - col) ** 2).mean()))
    def refine(p, bs, ls):
        P = len(p); lo = np.zeros(P); hi = np.full(P, 255.0); o = 3 * n if based else 0; rows = []
        if based:
            for j in range(n - 1):
                for ch in range(3): row = np.zeros(P); row[3 * j + ch] = -1; row[3 * j + 3 + ch] = 1; rows.append(row)
        for l in (ls[1:] if based else ls):
            hi[o:o + n] = 1.0
            if l["type"] == "rad": hi[o + n - 1] = 1e-4          # a radial overlay ends transparent: no disc edge
            for j in range(n - 1):
                row = np.zeros(P); row[o + j] = -255; row[o + j + 1] = 255; rows.append(row)
                for ch in range(3): row = np.zeros(P); row[o + n + 3 * j + ch] = -1; row[o + n + 3 * j + 3 + ch] = 1; rows.append(row)
            o += 4 * n
        # two light pulls: neighbouring stops toward each other (a stop no sample reaches follows its neighbour), and
        # overlay opacities toward zero (an overlay that does nothing fades out)
        am = hi <= 1.0; Jp = np.zeros((int(am.sum()), P)); Jp[np.arange(int(am.sum())), np.flatnonzero(am)] = 0.15 * np.sqrt(col.size)
        Jp = np.vstack([Jp, np.array(rows) * (0.004 * np.sqrt(col.size))])
        r = least_squares(lambda q: np.concatenate([(forward(q, bs, n, below) - col).ravel(), Jp @ q]), np.clip(p, lo + 1e-6, hi - 1e-6),
                          jac=lambda q: np.vstack([jacobian(q, bs, n, below), Jp]), bounds=(lo, hi), x_scale=np.where(hi <= 1.0, 1.0, 255.0),
                          max_nfev=40, loss="soft_l1" if robust else "linear", f_scale=5.0)
        return r.x
    if based:
        e, ext, B, sol, ang = min(((*lin(a, col), a) for a in CAND), key=lambda r: r[0])
        layers = [dict(type="lin", ang=float(ang), ext=ext)]; Bs = [B]; p = np.clip(sol, 0, 255).ravel()
        if robust: p = refine(p, Bs, layers)
        cur = rms(p, Bs)
    else:
        layers, Bs, p = [], [], np.zeros(0); cur = float(np.sqrt(((below - col) ** 2).mean()))
    gains = []
    def attempt(layer, B, a_init, force=False):
        nonlocal p, cur
        now = forward(p, Bs, n, below) if Bs else below; res = col - now
        r = np.linalg.lstsq(B.T @ B + REG(n, len(xy)), B.T @ res, rcond=None)[0]
        under = np.linalg.lstsq(B.T @ B + REG(n, len(xy)), B.T @ now, rcond=None)[0]
        p2 = refine(np.concatenate([p, a_init, np.clip(under + r / np.maximum(a_init, 0.3)[:, None], 0, 255).ravel()]), Bs + [B], layers + [layer])
        new = rms(p2, Bs + [B]); gains.append(cur * cur - new * new)
        if not (force or worth(cur * cur - new * new)): return False
        p, cur = p2, new; Bs.append(B); layers.append(layer); return True
    for it in range(max_layers + (0 if based else 1)):
        res = col - (forward(p, Bs, n, below) if Bs else below); used = [l["ang"] for l in layers if l["type"] == "lin"]
        cands = [a for a in CAND if all(abs(((a - u + 90) % 180) - 90) >= 14 for u in used[-2:])]
        e, ext, B, r, ang = min(((*lin(a, res), a) for a in cands), key=lambda r: r[0])
        first = not based and it == 0
        if not attempt(dict(type="lin", ang=float(ang), ext=ext), B, np.full(n, 0.6 if first else 0.3), force=first): break
    for rad in radials:
        # tune the ellipse (centre, radii, rotation) on the residual with an additive radial profile, then fit it as an overlay
        res = col - forward(p, Bs, n, below); x0 = np.array([rad["c"][0], rad["c"][1], np.log(rad["r"][0]), np.log(rad["r"][1]), np.radians(rad["rot"])])
        mk = lambda x: dict(type="rad", c=[float(x[0]), float(x[1])], r=[float(np.exp(x[2])), float(np.exp(x[3]))], rot=float(np.degrees(x[4])))
        def cost(x):
            B = basis(mk(x), xy, n)[:, :n - 1]                    # the last stop is transparent
            return float(((B @ np.linalg.lstsq(B.T @ B + REG(n - 1, len(xy)), B.T @ res, rcond=None)[0] - res) ** 2).sum())
        sim = np.vstack([x0] + [x0 + d for d in np.diag([rad["r"][1] * 0.4, rad["r"][1] * 0.4, 0.3, 0.3, 0.3])])
        opt = minimize(cost, x0, method="Nelder-Mead", options=dict(initial_simplex=sim, maxfev=300, xatol=0.05, fatol=1.0))
        layer = mk(opt.x); attempt(layer, basis(layer, xy, n), np.append(np.full(n - 1, 0.4), 0.0))
    return dict(layers=layers, p=p, n=n, rms=cur, gains=gains, overlay=not based)

def predict(fit, xy, below=None):
    n = fit["n"]; return np.clip(forward(fit["p"], [basis(l, xy, n) for l in fit["layers"]], n, below), 0, 255)

def node_predict(node, xy):
    """A region's paint at xy: its own stack, over its parent's paint when it is a feature."""
    return predict(node.fit, xy, node_predict(node.parent, xy) if node.fit["overlay"] else None)

# ---------------------------------------------------------------- regions, features
class Node:
    def __init__(self, mask, parent=None):
        self.mask = mask; self.parent = parent; self.children = []; self.fit = None; self.id = None
    @property
    def depth(self): return 0 if self.parent is None else self.parent.depth + 1
    @property
    def root(self): return self if self.parent is None else self.parent.root
    def walk(self):
        yield self
        for c in self.children: yield from c.walk()
    def own(self):
        m = self.mask.copy()
        for c in self.children: m &= ~c.mask
        return m

def fit_node(J, node, robust=False, radials=()):
    c = J.cfg; own = node.own(); area = int(own.sum())
    inner = own
    for it in (2, 1):
        e = ndi.binary_erosion(own, iterations=it) & (J.alpha > 0.98)
        if e.sum() >= max(60, 0.25 * area): inner = e; break
    ii = np.flatnonzero(inner.ravel())
    if len(ii) > c["samples"]: ii = np.sort(J.rng.choice(ii, c["samples"], replace=False))
    xy = np.stack([J.xx.ravel()[ii], J.yy.ravel()[ii]], 1); col = J.T.reshape(-1, 3)[ii]
    jj = np.flatnonzero(node.mask.ravel()); ext_xy = np.stack([J.xx.ravel()[jj], J.yy.ravel()[jj]], 1)
    out_area = area * (J.s * 32) ** 2                          # px² of the 1024 render
    n = c["stops"] if out_area >= c["stops_min_area"] else max(2, min(4, c["stops"]))
    below = node_predict(node.parent, xy) if node.parent is not None else None      # a feature is an overlay on its parent's paint
    node.fit = fit_stack(xy, col, ext_xy, n, c["max_layers"], lambda dmse: out_area * dmse >= c["layer_energy"], robust, radials, below)
    node.fit["energy"] = [out_area * g for g in node.fit["gains"]]

def predict_on(J, node, mask):
    out = np.zeros(mask.shape + (3,)); ii = np.nonzero(mask)
    if len(ii[0]): out[ii] = node_predict(node, np.stack([J.xx[ii], J.yy[ii]], 1))
    return out

def find_features(J, node):
    """Child regions where the stack's smoothed residual exceeds tau: crisp detail a sum of gradients cannot carry."""
    c = J.cfg; own = node.own()
    if node.depth >= c["max_depth"] or own.sum() < c["feature_min_parent"]: return [], []
    res = np.where(own[..., None], J.T - predict_on(J, node, own), 0)
    wt = ndi.gaussian_filter(own.astype(float), 1.5)
    sm = np.stack([ndi.gaussian_filter(res[..., k], 1.5) for k in range(3)], -1) / np.maximum(wt, 1e-3)[..., None]
    core = ndi.binary_erosion(own, iterations=2) & (J.alpha > 0.98)
    v = sm[core]
    if len(v) < 50: return [], []
    w, vec = np.linalg.eigh(v.T @ v); pc = vec[:, -1]; s = sm @ pc          # the residual's principal colour direction
    out = []; soft = []
    for sign in (1, -1):
        m = (sign * s > c["tau"]) & core
        m = ndi.binary_opening(m, iterations=c["feature_open"])
        lab, k = ndi.label(m)
        for i in range(1, k + 1):
            b = lab == i
            if b.sum() < c["feature_min"]: continue
            b = ndi.binary_dilation(b, iterations=c["feature_grow"], mask=own & (sign * s > c["tau"] / 3))   # out to where the residual is a third of tau: no step where it ends
            b = ndi.binary_dilation(b, iterations=4, mask=b | (own & ~core))                   # ... and through its antialiased rim
            ext = b | (ndi.binary_dilation(b, iterations=6) & ~own)                            # smooth the threshold's wiggles, not the border
            b = (ndi.gaussian_filter(ext.astype(float), c["feature_smooth"]) > 0.5) & own
            b = ndi.binary_fill_holes(b) & own
            edge = b & ~ndi.binary_erosion(b) & core                                           # its outline, away from the region's own border
            crisp = float((J.grad[edge] > c["feature_grad"]).mean()) if edge.any() else 0.0
            energy = float((res[b] ** 2).mean(1).sum()) * (J.s * 32) ** 2
            J.say(f"      feature? area {int(b.sum())} crisp {crisp:.2f} energy {energy / 1e3:.0f}k")
            if b.sum() < c["feature_min"]: continue
            if ndi.distance_transform_edt(np.pad(b, 1)).max() < c["feature_halfwidth"]: continue   # a band along a border, not a shape
            if crisp >= c["feature_crisp"]:
                if energy >= c["feature_energy"]: out.append(b)
            elif energy >= c["layer_energy"]:                                                  # a soft blob: an elliptical radial overlay
                ys, xs = np.nonzero(b); wgt = np.abs(s[ys, xs]); cen = np.array([(xs * wgt).sum(), (ys * wgt).sum()]) / wgt.sum()
                d = np.stack([xs - cen[0], ys - cen[1]], 1); ev, evec = np.linalg.eigh((d * wgt[:, None]).T @ d / wgt.sum())
                soft.append((energy, dict(c=[float(cen[0]), float(cen[1])], r=[float(2.5 * np.sqrt(ev[1])), float(2.5 * np.sqrt(ev[0]))], rot=float(np.degrees(np.arctan2(evec[1, 1], evec[0, 1]))))))
    # features must not overlap
    taken = np.zeros(own.shape, bool); res_out = []
    for b in sorted(out, key=lambda b: -b.sum()):
        b = b & ~taken
        if b.sum() >= c["feature_min"]: taken |= b; res_out.append(b)
    return res_out, [r for _, r in sorted(soft, key=lambda t: -t[0])][:c["max_radials"]]

def build_tree(J, ws):
    roots = [Node(ws == r) for r in range(1, ws.max() + 1)]
    roots = [r for r in roots if r.mask.any()]
    todo = list(roots)
    while todo:
        node = todo.pop(0); t0 = time.time(); feats = []; soft = []
        if node.depth < J.cfg["max_depth"] and node.mask.sum() >= J.cfg["feature_min_parent"]:
            fit_node(J, node, robust=True)         # robust: the stack follows the region's majority and features stand out
            feats, soft = find_features(J, node)
            for b in feats: node.children.append(Node(b, node))
            todo.extend(node.children)
        fit_node(J, node, radials=soft)            # least squares, without the features
        J.say(f"  depth {node.depth} area {int(node.mask.sum()):7d} layers {len(node.fit['layers'])} rms {node.fit['rms']:.2f} radials {sum(l['type'] == 'rad' for l in node.fit['layers'])}/{len(soft)} layer energies {[round(e / 1e3) for e in node.fit['energy']]}k features {len(feats)} ({time.time() - t0:.1f}s)")
    return roots

# ---------------------------------------------------------------- mattes
def mattes(J, roots):
    """Coverage fields. `rootf[i]`: root i's share of each pixel against other roots and the background.
    `inf[id]`: a non-root node's share against the other nodes of its own root (1 across the root's border)."""
    c = J.cfg; nodes = [n for r in roots for n in r.walk()]
    for i, n in enumerate(nodes): n.id = i
    L = np.full((J.h, J.w), -1, np.int32)
    for n in nodes: L[n.own()] = n.id
    inside = L >= 0
    dist, idx = ndi.distance_transform_edt(~inside, return_indices=True)
    Lx = np.where(dist <= c["underlap"] + 4, L[idx[0], idx[1]], -1)          # labels carried a few px outside the silhouette
    # each pixel's nearest OTHER label within the band
    other = np.full(L.shape, -1, np.int32); od = np.full(L.shape, 1e9)
    for n in nodes:
        m = L == n.id; ys, xs = np.nonzero(m)
        if not len(ys): continue
        y0, y1, x0, x1 = max(ys.min() - 4, 0), min(ys.max() + 5, J.h), max(xs.min() - 4, 0), min(xs.max() + 5, J.w)
        d = ndi.distance_transform_edt(~m[y0:y1, x0:x1]); sub_o = od[y0:y1, x0:x1]; sub_l = other[y0:y1, x0:x1]
        upd = (d <= c["band"]) & (d > 0) & (d < sub_o) & inside[y0:y1, x0:x1]
        sub_o[upd] = d[upd]; sub_l[upd] = n.id
    f = np.zeros(L.shape)                                                    # the other label's share of the pixel
    crisp = np.zeros(L.shape)                                                # where a border is crisp: contrast between the two paints
    pairs = np.unique(np.stack([L[other >= 0], other[other >= 0]], 1), axis=0)
    opaque = J.alpha > 0.9
    for a, b in pairs:
        m = (L == a) & (other == b) & opaque
        if not m.any(): continue
        ii = np.nonzero(m); xy = np.stack([J.xx[ii], J.yy[ii]], 1)
        pa, pb = node_predict(nodes[a], xy), node_predict(nodes[b], xy); d = pb - pa; dd = (d * d).sum(1)
        frac = np.clip(((J.T[ii] - pa) * d).sum(1) / np.maximum(dd, 1e-6), 0, 1)
        contrast = np.sqrt(dd); wgt = np.clip((contrast - 6) / 12, 0, 1); wgt = wgt * wgt * (3 - 2 * wgt)   # no contrast, no measurement: the hard label stands
        f[ii] = frac * wgt; crisp[ii] = wgt
    rid = np.array([n.root.id for n in nodes]); rootL = np.where(L >= 0, rid[np.maximum(L, 0)], -1); rootO = np.where(other >= 0, rid[np.maximum(other, 0)], -1)
    rootLx = np.where(Lx >= 0, rid[np.maximum(Lx, 0)], -1)
    inter = (other >= 0) & (rootL != rootO); intra = (other >= 0) & (rootL == rootO)
    rootf = {}
    for r in roots:
        g = np.where(rootLx == r.id, 1.0, 0.0)
        g = np.where(inter & (rootL == r.id), 1 - f, g); g = np.where(inter & (rootO == r.id), f, g)
        rootf[r.id] = g * J.alpha
    inf = {}
    for r in roots:
        if not r.children: continue
        ids = [n.id for n in r.walk()]; rm = np.isin(L, ids)
        dist, idx = ndi.distance_transform_edt(~rm, return_indices=True)
        Lr = np.where(dist <= c["underlap"] + 4, L[idx[0], idx[1]], -1)          # the root's own labels carried across its border
        ramp = np.clip(c["underlap"] + 4 - dist, 0, 1)                           # ... ending on a smooth offset curve
        for n in r.walk():
            if n.parent is None: continue
            g = np.where(Lr == n.id, ramp, 0.0)
            g = np.where(intra & (L == n.id), 1 - f, g); g = np.where(intra & (other == n.id), f, g)
            inf[n.id] = g
    crisp = crisp * (od <= 1.5)                                              # ... on the border itself, not across the band
    J.tight_root = ndi.grey_dilation(np.maximum(crisp * inter, ((J.alpha > 0.03) & (J.alpha < 0.97)).astype(float)), size=3)
    J.tight_in = ndi.grey_dilation(crisp * intra, size=3)                    # a feature's outline is crisp only against its own root's regions
    return nodes, L, rootf, inf

# ---------------------------------------------------------------- contours, Béziers
def contours(field, bleed, level=0.5, pad=4):
    """Closed 0.5 contours of a coverage field, sub-pixel, in raster px (pixel centres at +0.5). Where the raster's
    edge is the icon's edge (`bleed`: left, top, right, bottom) a shape that runs off it is closed outside; where the
    raster ends inside the icon the layer ends there, and so does the shape."""
    f = ndi.gaussian_filter(field, 0.6, mode="nearest")
    for axis, (lo, hi) in ((1, (bleed[0], bleed[2])), (0, (bleed[1], bleed[3]))):
        w = [(0, 0), (0, 0)]
        for side, on in ((0, lo), (1, hi)):
            w[axis] = (pad, 0) if side == 0 else (0, pad); f = np.pad(f, w, mode="edge" if on else "constant")
    f = np.pad(f, 1, mode="constant")
    lines = contour_generator(z=f, name="serial").lines(level)
    return [l - (pad + 1) + 0.5 for l in lines if len(l) >= 8]

def area(poly):
    x, y = poly[:, 0], poly[:, 1]; return 0.5 * float(np.sum(x[:-1] * y[1:] - x[1:] * y[:-1]))

def bez(P, t):
    t = t[:, None]; return (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]

def one_cubic(pts, t1, t2, tol):
    """One cubic through an open point run with end tangents t1 (forward) and t2 (backward), least squares on the two
    handle lengths with Newton reparameterisation (Schneider). Returns (control points, worst error / tolerance)."""
    n = len(pts); chord = np.linalg.norm(pts[-1] - pts[0])
    if n <= 2 or chord < 1e-9: return np.array([pts[0], pts[0] + t1 * chord / 3, pts[-1] + t2 * chord / 3, pts[-1]]), 0.0
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1); u = np.concatenate([[0], np.cumsum(seg)]); u /= u[-1]; worst = np.inf; best = None
    for it in range(6):
        b0, b1, b2, b3 = (1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u ** 2, u ** 3
        A1, A2 = t1[None] * b1[:, None], t2[None] * b2[:, None]
        c11, c12, c22 = (A1 * A1).sum(), (A1 * A2).sum(), (A2 * A2).sum()
        tmp = pts - (pts[0][None] * (b0 + b1)[:, None] + pts[-1][None] * (b2 + b3)[:, None])
        x1, x2 = (A1 * tmp).sum(), (A2 * tmp).sum(); det = c11 * c22 - c12 * c12
        a1, a2 = ((x1 * c22 - x2 * c12) / det, (c11 * x2 - c12 * x1) / det) if abs(det) > 1e-12 else (0, 0)
        if a1 < 1e-6 * chord or a2 < 1e-6 * chord: a1 = a2 = chord / 3
        P = np.array([pts[0], pts[0] + t1 * a1, pts[-1] + t2 * a2, pts[-1]])
        d = bez(P, u) - pts; e = float(np.sqrt(((d * d).sum(1)) / (tol * tol)).max())
        if e < worst: worst, best = e, P
        if e <= 1 or e > 6: break
        d1 = 3 * ((1 - u) ** 2)[:, None] * (P[1] - P[0]) + 6 * ((1 - u) * u)[:, None] * (P[2] - P[1]) + 3 * (u ** 2)[:, None] * (P[3] - P[2])
        d2 = 6 * (1 - u)[:, None] * (P[2] - 2 * P[1] + P[0]) + 6 * u[:, None] * (P[3] - 2 * P[2] + P[1])
        nm = (d * d1).sum(1); den = (d1 * d1).sum(1) + (d * d2).sum(1)
        u = np.maximum.accumulate(np.clip(u - np.where(np.abs(den) > 1e-12, nm / den, 0), 0, 1)); u[0], u[-1] = 0, 1
    return best, worst

def fit_cubic(pts, t1, t2, tol):
    """An open point run to as few cubics as hold the per-point tolerance: from each start, the longest stretch one
    cubic can carry (gallop, then bisect). Joins are smooth: the tangent there is the run's own."""
    n = len(pts); out = []; i = 0
    def tangent(k):
        a, b = max(k - 3, 0), min(k + 3, n - 1); t = pts[b] - pts[a]; return t / max(np.linalg.norm(t), 1e-12)
    def attempt(i, j):
        ta = t1 if i == 0 else tangent(i); tb = t2 if j == n - 1 else -tangent(j)
        return one_cubic(pts[i:j + 1], ta, tb, tol[i:j + 1])
    while i < n - 1:
        lo = min(i + 2, n - 1); P_lo = attempt(i, lo)[0]; step = 8; hi = None
        while True:                                    # gallop
            j = min(i + step, n - 1); P, e = attempt(i, j)
            if e <= 1:
                lo, P_lo = j, P
                if j == n - 1: break
                step *= 2
            else: hi = j; break
        while hi is not None and hi - lo > 1:          # bisect
            m = (lo + hi) // 2; P, e = attempt(i, m)
            if e <= 1: lo, P_lo = m, P
            else: hi = m
        out.append(P_lo); i = lo
    return out

def fit_closed(poly, cfg, tight):
    """A closed sub-pixel polyline to cubic segments. Corners (turns sharper than cfg.corner over ±6 px of arc) are
    kept. `tight` (0..1 per pixel) says where the border is crisp: there the fit holds cfg.tol; elsewhere the polyline
    is smoothed and fitted to cfg.tol_loose."""
    p = poly[:-1] if np.allclose(poly[0], poly[-1]) else poly
    seg = np.linalg.norm(np.diff(np.vstack([p, p[:1]]), axis=0), axis=1); L = seg.sum(); m = max(12, int(round(L)))
    s = np.concatenate([[0], np.cumsum(seg)]); q = np.vstack([p, p[:1]]); t = np.linspace(0, L, m, endpoint=False)
    p = np.stack([np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])], 1); n = len(p); w = min(6, n // 4)   # ~1 px of arc per point
    iy = np.clip(np.floor(p[:, 1]).astype(int), 0, tight.shape[0] - 1); ix = np.clip(np.floor(p[:, 0]).astype(int), 0, tight.shape[1] - 1)
    inside = (p[:, 0] >= 0) & (p[:, 0] < tight.shape[1]) & (p[:, 1] >= 0) & (p[:, 1] < tight.shape[0])
    T = ndi.gaussian_filter1d(np.where(inside, tight[iy, ix], 0.0), 2.0, mode="wrap")[:, None]
    tol = cfg["tol_loose"] - T[:, 0] * (cfg["tol_loose"] - cfg["tol"])
    p = T * p + (1 - T) * ndi.gaussian_filter1d(p, cfg["smooth_loose"], axis=0, mode="wrap")   # hidden and soft borders first: their wiggles are no corners
    ps = ndi.gaussian_filter1d(p, 1.5, axis=0, mode="wrap")
    fwd = np.roll(ps, -w, 0) - ps; back = ps - np.roll(ps, w, 0)
    ang = np.degrees(np.arccos(np.clip((fwd * back).sum(1) / (np.linalg.norm(fwd, axis=1) * np.linalg.norm(back, axis=1) + 1e-12), -1, 1)))
    corners = []
    for i in np.argsort(-ang):
        if ang[i] < cfg["corner"]: break
        if all(min((i - j) % n, (j - i) % n) > w for j in corners): corners.append(int(i))
    corners.sort()
    def smooth(run, sig, closed):
        if closed: return ndi.gaussian_filter1d(run, sig, axis=0, mode="wrap")
        k = min(len(run) - 1, int(4 * sig) + 1)                 # odd reflection: the corner stays where it is
        ext = np.vstack([2 * run[0] - run[k:0:-1], run, 2 * run[-1] - run[-2:-k - 2:-1]])
        return ndi.gaussian_filter1d(ext, sig, axis=0, mode="nearest")[k:k + len(run)]
    closed = not corners
    if closed: corners = [int(np.argmin(ang))]         # a smooth closed curve: start where it is flattest
    segs = []
    for a, b in zip(corners, corners[1:] + [corners[0] + n]):
        ii = np.arange(a, b + (0 if closed else 1)) % n
        run = smooth(p[ii], cfg["smooth"], closed); tl = tol[ii]
        if closed: run = np.vstack([run, run[:1]]); tl = np.append(tl, tl[0])
        k = min(4, len(run) - 1)
        if closed:
            tang = run[2] - run[-3]; tang /= np.linalg.norm(tang); t1, t2 = tang, -tang
        else:
            t1 = run[k] - run[0]; t1 /= max(np.linalg.norm(t1), 1e-12); t2 = run[-1 - k] - run[-1]; t2 /= max(np.linalg.norm(t2), 1e-12)
        segs += fit_cubic(run, t1, t2, tl)
    return segs

def num(v):
    s = f"{v:.1f}"
    if "." in s: s = s.rstrip("0").rstrip(".")
    if s in ("-0", ""): s = "0"
    return s.replace("0.", ".", 1) if s.startswith("0.") or s.startswith("-0.") else s

def join(tokens):
    out = ""
    for t in tokens:
        if out and not (t.startswith("-") or (t.startswith(".") and "." in prev)): out += " "
        out += t; prev = t
    return out

def path_d(field, cfg, tight, bleed, xf):
    d = ""
    polys = [c for c in contours(field, bleed) if abs(area(c)) >= 12]
    if not polys: return ""
    main = max(abs(area(c)) for c in polys)
    for poly in polys:
        if abs(area(poly)) < 0.004 * main and abs(area(poly)) < 60: continue
        segs = [xf(S) for S in fit_closed(poly, cfg, tight)]          # fitted in raster px, written in px of the 1024 render
        cur = np.round(segs[0][0], 1); d += f"M{num(cur[0])} {num(cur[1])}"
        for S in segs:
            q = np.round(S[1:], 1) - cur; d += "c" + join([num(v) for v in q.ravel()]); cur = np.round(S[3], 1)
        d += "z"
    return d

# ---------------------------------------------------------------- SVG
def frac(v, places=3):
    s = ("%.*f" % (places, v)).rstrip("0").rstrip("."); s = s or "0"
    return s[1:] if s.startswith("0.") else s

def prune(offs, vals, tol):
    """Drop stops the line between their neighbours already gives to within tol (levels, premultiplied)."""
    keep = list(range(len(offs)))
    while len(keep) > 2:
        best = None
        for a in range(1, len(keep) - 1):
            trial = keep[:a] + keep[a + 1:]
            err = max(np.abs(np.array([np.interp(offs, offs[trial], vals[trial, k]) for k in range(vals.shape[1])]).T - vals).max(1))
            if best is None or err < best[0]: best = (err, trial)
        if best[0] > tol: break
        keep = best[1]
    return keep

def hexc(v): return "#%02X%02X%02X" % tuple(int(round(min(255, max(0, x)))) for x in v)

def emit(J, roots, nodes, L, rootf, inf):
    c = J.cfg; pid = c["platform"]; defs = []; gid = [0]
    k32 = J.s * 32; off = np.array([J.tx * 32, J.ty * 32]); xf = lambda p: np.asarray(p) * k32 + off   # raster px to px of the 1024 render
    def new_id():
        gid[0] += 1; return f"{pid}-t{gid[0]}"
    def gradients(node):
        """One linearGradient per layer; returns their ids. A flat base becomes a plain colour."""
        f = node.fit; n = f["n"]; ys, xs = np.nonzero(node.mask); cx, cy = xs.mean() + 0.5, ys.mean() + 0.5; out = []; o = 0
        for k, layer in enumerate(f["layers"]):
            if layer["type"] == "lin":
                ang, ext = layer["ang"], layer["ext"]
                dvec = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang))]); cen = np.array([cx, cy])
                # the fit's coordinate is the pixel index; its centre is the SVG's index + 0.5
                p1 = cen - dvec * (cen @ dvec) + dvec * (ext[0] + 0.5 * dvec.sum()); p2 = p1 + dvec * (ext[1] - ext[0])
                p1, p2 = xf(p1), xf(p2); tag = "linearGradient"; geo = f'x1="{num(p1[0])}" y1="{num(p1[1])}" x2="{num(p2[0])}" y2="{num(p2[1])}"'
            else:
                cc = xf(np.array(layer["c"]) + 0.5); tag = "radialGradient"
                geo = f'cx="0" cy="0" r="1" gradientTransform="translate({num(cc[0])} {num(cc[1])}) rotate({num(layer["rot"])}) scale({num(layer["r"][0] * k32)} {num(layer["r"][1] * k32)})"'
            if k == 0 and not f["overlay"]:
                cols = f["p"][:3 * n].reshape(n, 3); al = np.ones(n); o = 3 * n
                if np.ptp(cols, axis=0).max() < 1.5: out.append(hexc(cols.mean(0))); continue
            else:
                al = f["p"][o:o + n]; cols = f["p"][o + n:o + 4 * n].reshape(n, 3); o += 4 * n
            i = new_id(); stops = ""; offs = np.arange(n) / (n - 1)
            keep = prune(offs, np.concatenate([cols * al[:, None], al[:, None] * 255], 1), c["stop_tol"])
            for j in keep:
                stops += "<stop" + (f' offset="{frac(offs[j])}"' if j else "") + f' stop-color="{hexc(cols[j])}"' + (f' stop-opacity="{frac(al[j], 2)}"' if al[j] < 0.995 else "") + "/>"
            defs.append(f'<{tag} id="{i}" gradientUnits="userSpaceOnUse" {geo}>{stops}</{tag}>')
            out.append(f"url(#{i})")
        return out
    def near(mask, r): return np.clip(r + 1 - ndi.distance_transform_edt(~mask), 0, 1)   # a soft cut: the hidden border is a smooth offset curve
    def draw(node, field):
        d = path_d(field, c, J.tight_root if node.parent is None else J.tight_in, J.bleed, xf)
        if not d: return ""
        paints = gradients(node)
        if len(paints) == 1 and not node.children: return f'<path fill="{paints[0]}" d="{d}"/>'
        i = new_id(); defs.append(f'<mask id="{i}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><path fill="#fff" d="{d}"/></mask>')
        ys, xs = np.nonzero(node.mask); pad = c["underlap"] + 6
        (x0, y0), (x1, y1) = np.floor(xf([xs.min() - pad, ys.min() - pad])).astype(int), np.ceil(xf([xs.max() + pad, ys.max() + pad])).astype(int)
        rect = f"M{x0} {y0}h{x1 - x0}v{y1 - y0}h{x0 - x1}z"
        body = "".join(f'<path fill="{p}" d="{rect}"/>' for p in paints)
        kids = sorted(node.children, key=lambda k: -int(k.mask.sum()))
        for a, kid in enumerate(kids):
            fld = sum(inf[q.id] for q in kid.walk())
            later = [q for k2 in kids[a + 1:] for q in k2.walk()]
            if later: fld = fld + sum(inf[q.id] for q in later) * near(kid.mask, c["underlap"])
            body += draw(kid, np.clip(fld, 0, 1))
        return f'<g mask="url(#{i})">{body}</g>'
    order = sorted(roots, key=lambda r: -int(r.mask.sum())); body = ""
    for a, r in enumerate(order):
        fld = rootf[r.id].copy()
        if order[a + 1:]: fld = fld + sum(rootf[q.id] for q in order[a + 1:]) * near(r.mask, c["underlap"])
        body += draw(r, np.clip(fld, 0, 1))
    plate = f'<linearGradient id="{pid}-plate" gradientUnits="userSpaceOnUse" x1="16" y1="0" x2="16" y2="32"><stop stop-color="{c["plate"][0]}"/><stop offset="1" stop-color="{c["plate"][1]}"/></linearGradient>'
    tf = "scale(.03125)"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">\n  <!--HEADER-->\n  <defs>{plate}</defs><path fill="url(#{pid}-plate)" d="M0 0h32v32H0z"/>'
            f'<g transform="{tf}"><defs>{"".join(defs)}</defs>{body}</g>\n</svg>\n')

# ---------------------------------------------------------------- Chrome, scoring
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
def chrome(svg, work, name="render"):
    d = os.path.join(work, name); os.makedirs(d, exist_ok=True); png = os.path.join(d, "out.png")
    open(os.path.join(d, "icon.svg"), "w").write(svg)
    open(os.path.join(d, "wrap.html"), "w").write('<!doctype html><html><head><style>html,body{margin:0;padding:0}img{width:1024px;height:1024px;display:block}</style></head><body><img src="icon.svg"></body></html>')
    if os.path.exists(png): os.remove(png)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", f"--screenshot={png}", "--window-size=1024,1024", "--default-background-color=00000000", os.path.join(d, "wrap.html")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return np.asarray(Image.open(png).convert("RGB")).astype(np.float64)

def central(a, b):
    """Central-crop RMSE at 256 (the ledger's figure: rows/cols 51..204 of a lanczos 256)."""
    r = lambda im: np.stack([np.asarray(Image.fromarray(im[..., k].astype(np.float32), mode="F").resize((256, 256), Image.LANCZOS)) for k in range(3)], -1)[51:205, 51:205]
    return float(np.sqrt(((r(a) - r(b)) ** 2).mean()))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("platform"); ap.add_argument("--work", default=None)
    ap.add_argument("--out", default=None)
    ap.add_argument("--reuse", action="store_true", help="development: reuse the fitted regions cached in the work dir")
    ap.add_argument("--set", action="append", default=[], help="development: override a parameter, name=value")
    a = ap.parse_args(); work = a.work or f"/tmp/trace-flat-work/{a.platform}"
    cfg = json.load(open(os.path.join(ROOT, "pipeline", f"{a.platform}-flat", "trace.json"))); cfg["platform"] = a.platform
    for kv in a.set: k, v = kv.split("="); cfg[k] = int(float(v)) if isinstance(DEFAULTS.get(k), int) else float(v)
    J = Job(cfg, work); t0 = time.time()
    tgt = J.target1024(); Image.fromarray(np.round(tgt).astype(np.uint8)).save(os.path.join(work, "target.png"))
    cache = os.path.join(work, "tree.pickle")
    if a.reuse and os.path.exists(cache): roots = pickle.load(open(cache, "rb"))
    else:
        ws = segment(J); J.say(f"{a.platform}: {int(ws.max())} hard regions")
        roots = build_tree(J, ws); pickle.dump(roots, open(cache, "wb"))
    nodes, L, rootf, inf = mattes(J, roots)
    J.say(f"{len(nodes)} regions ({len(roots)} hard, {len(nodes) - len(roots)} features)")
    pal = np.random.default_rng(1).integers(40, 255, (len(nodes) + 1, 3)); pal[0] = 0
    Image.fromarray((pal[L + 1] * 0.65 + J.T * 0.35).astype(np.uint8)).save(os.path.join(work, "regions.png"))
    svg = emit(J, roots, nodes, L, rootf, inf)
    traced = os.path.join(work, "traced.svg"); open(traced, "w").write(svg)
    rms = central(chrome(svg, work, "traced"), tgt); J.say(f"traced: {len(svg)} bytes, {svg.count('<path')} paths, {svg.count('Gradient id')} gradients; central {rms:.2f} against the target")
    header = cfg["header"].format(regions=len(nodes), hard=len(roots), features=len(nodes) - len(roots), paths=svg.count("<path"), gradients=svg.count("Gradient id") - 1, rms=f"{rms:.2f}")
    assert "--" not in header
    final = svg.replace("<!--HEADER-->", f"<!-- {header} -->")
    out = a.out or os.path.join(ROOT, "platforms", a.platform, "icon.svg"); open(out, "w").write(final)
    J.say(f"wrote {out} ({len(final)} bytes) in {time.time() - t0:.0f}s")

if __name__ == "__main__":
    main()
