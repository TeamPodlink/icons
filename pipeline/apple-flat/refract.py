#!/usr/bin/env python3
"""Apple Podcasts: the person's Liquid Glass refraction, as plain paths.

ictool bends what lies behind the person's body: a point p at depth d inside
the silhouette shows the backdrop at

    q = p + g(d) n(p)

n the inward normal of the silhouette at the nearest edge point, g the Snell
offset through a height profile (packages/engine/tools/metal/
MetalPodcastsFull.swift, the same law with today's constants and no box blur):

    h(d) = A0 (1 - (1 - min(d / R0, 1))^2)^pw          A0 223.8, R0 26.09, pw 0.065
    s = h'(d),  nz = 1 / sqrt(1 + s^2),  ETA = 1 / 1.5
    coef = ETA nz - sqrt(1 - ETA^2 (1 - nz^2)),  tz = -ETA + coef nz
    g = -coef (s nz) / |tz| h                           held at g(1) for d < 1

Nothing moves deeper than R0, so only a 26 px band inside the body's edge
needs drawing. Behind the body are three paints (plate, outer disk, inner
disk) and two circles; the band is the outer disk's paint, with

    plate   the points whose q leaves the outer disk (the bowl),
    inner   the points whose q lands in the inner disk, and
    light   the points whose q lands in a ring's 4 px light band (hairlines)

traced as the zero contours of |q - c| - R on a quarter-pixel grid and fitted
with cubics. A mask holds the three to the band. The head needs nothing: every
q of every point in it lies in the inner disk.

Run this file to write the contours into platforms/apple/derived.json
(paths refraction.band / .plate / .inner / .outerLight / .innerLight), read
off the ring and person paths in platforms/apple/scene.ts; material.py then
paints them (fit.json). With --abl it also checks the law against ictool:

    python3 pipeline/apple-flat/refract.py [--abl <dir from ablate.mjs>]

These paths are not derive.ts outputs, but their inputs (the three layers'
paths) are rim-bearing artwork, so the scene's geometry-scoped key covers
them. Each path's source label is stamped with the key it was traced
against ("key <12 hex>"); a stamp other than the current key is stale.
"""
import importlib.util
import os
import re

import numpy as np
from contourpy import contour_generator
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

import scene_io

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("trace_flat", os.path.join(HERE, "../trace-flat/trace.py"))
_trace = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_trace)  # the cubic fitter (Schneider, gallop and bisect)

N = 1024
ETA = 1 / 1.5
A0, R0, PW = 223.8, 26.09, 0.065  # refit to ictool on 2026-12-08; the shader's were 159.3, 26.1, 0.14, box-blurred
D_MIN = 1.0     # px: the law is held below this depth (unmeasurable, and h' diverges at 0)
STEP = 0.25     # px: the contour grid
OVER = 3.0      # px: how far a region may run past the body's edge, under the mask
TOL = 0.15      # px: the cubic fit
RIM = 6.0       # px: a ring's own rim, kept out of the paint fits
LIGHT = 4.0     # px: the light band inside a ring's lower edge (specular-flat.mjs, --d 0.125)


def offset(d, a0=A0, r0=R0, pw=PW):
    """g(d): how far inward the backdrop is sampled, px of 1024"""
    d = np.maximum(np.asarray(d, float), D_MIN)
    t = np.clip(d / r0, 0, 1)
    u = np.clip(1 - (1 - t) ** 2, 1e-12, 1)
    h = a0 * u ** pw
    s = a0 * pw * u ** (pw - 1) * 2 * (1 - t) / r0
    nz = 1 / np.sqrt(s * s + 1)
    coef = ETA * nz - np.sqrt(np.maximum(0, 1 - ETA * ETA * (1 - nz * nz)))
    return -coef * s * nz / np.abs(-ETA + coef * nz) * h


# ---- outlines ----------------------------------------------------------------
def subpaths(d):
    return re.findall(r"[Mm][^Mm]*", d)


def cubics(d):
    """One subpath (M, C/c, S/s, Z) as absolute cubic segments."""
    toks = re.findall(r"[MmCcSsZz]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?", d)
    i, pos, last, cmd, out = 0, np.zeros(2), None, None, []

    def take(k):
        nonlocal i
        v = np.array([float(x) for x in toks[i:i + k]]).reshape(-1, 2)
        i += k
        return v

    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
            if cmd in "Zz":
                continue
        if cmd in "Mm":
            pos = take(2)[0] + (pos if cmd == "m" else 0)
        elif cmd in "Cc":
            a = take(6) + (pos if cmd == "c" else 0)
            out.append((pos, a[0], a[1], a[2]))
            last, pos = a[1], a[2]
        elif cmd in "Ss":
            a = take(4) + (pos if cmd == "s" else 0)
            out.append((pos, 2 * pos - last, a[0], a[1]))
            last, pos = a[0], a[1]
        else:
            raise SystemExit(f"unexpected path command {cmd!r} in the person's outline")
    return out


class Outline:
    """A smooth closed outline: depth inside it and the inward normal, exactly."""

    def __init__(self, d, step=0.1):
        pts = []
        for p0, p1, p2, p3 in cubics(d):
            n = max(2, int(np.ceil((np.linalg.norm(p1 - p0) + np.linalg.norm(p2 - p1) + np.linalg.norm(p3 - p2)) / step)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.append((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3)
        self.pts = np.concatenate(pts)
        tang = np.roll(self.pts, -1, 0) - np.roll(self.pts, 1, 0)
        x, y = self.pts[:, 0], self.pts[:, 1]
        turn = np.sign(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))  # +1: clockwise on screen (y down)
        self.inward = np.stack([-tang[:, 1], tang[:, 0]], 1) * turn
        self.inward /= np.linalg.norm(self.inward, axis=1)[:, None]
        self.tree = cKDTree(self.pts)
        self.box = (x.min(), y.min(), x.max(), y.max())

    def depth(self, p):
        """(depth, positive inside; the outline's inward unit normal at the foot point)"""
        shape = p.shape[:-1]
        p = p.reshape(-1, 2)
        k = self.tree.query(p, workers=-1)[1]
        m = len(self.pts)
        best, foot, normal = np.full(len(p), np.inf), None, None
        for a, b in ((k - 1) % m, k), (k, (k + 1) % m):  # the nearer of the two segments at the nearest vertex
            ab = self.pts[b] - self.pts[a]
            t = np.clip(((p - self.pts[a]) * ab).sum(1) / (ab * ab).sum(1), 0, 1)[:, None]
            f = self.pts[a] + t * ab
            dist = np.linalg.norm(p - f, axis=1)
            n = (1 - t) * self.inward[a] + t * self.inward[b]
            take = dist < best
            best = np.where(take, dist, best)
            foot = f if foot is None else np.where(take[:, None], f, foot)
            normal = n if normal is None else np.where(take[:, None], n, normal)
        normal /= np.linalg.norm(normal, axis=1)[:, None]
        inside = ((p - foot) * normal).sum(1) >= 0
        return np.where(inside, best, -best).reshape(shape), normal.reshape(shape + (2,))


def circle(d):
    """(cx, cy, r) of a circle drawn as a path"""
    o = Outline(d, 0.5)
    x0, y0, x1, y1 = o.box
    if abs((x1 - x0) - (y1 - y0)) > 0.5:
        raise SystemExit("a ring is no longer a circle")
    return (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0 + y1 - y0) / 4


# ---- contours to cubics --------------------------------------------------------
def loops(x, y, field, least=4.0):
    out = []
    for line in contour_generator(x=x, y=y, z=field, name="serial").lines(0.0):
        if len(line) >= 8 and np.allclose(line[0], line[-1]) and abs(_trace.area(line)) >= least:
            out.append(line)
    return out


def fit(poly, corner=35.0, reach=2.5):
    """A closed polyline as cubics; turns sharper than `corner` over +-`reach` px stay corners."""
    p = poly[:-1]
    seg = np.linalg.norm(np.diff(poly, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    m = max(16, int(round(s[-1] / 0.5)))
    t = np.linspace(0, s[-1], m, endpoint=False)
    p = np.stack([np.interp(t, s, poly[:, 0]), np.interp(t, s, poly[:, 1])], 1)
    w = max(2, int(round(reach / 0.5)))
    fwd, back = np.roll(p, -w, 0) - p, p - np.roll(p, w, 0)
    ang = np.degrees(np.arccos(np.clip((fwd * back).sum(1) / (np.linalg.norm(fwd, axis=1) * np.linalg.norm(back, axis=1) + 1e-12), -1, 1)))
    corners = []
    for i in np.argsort(-ang, kind="stable"):
        if ang[i] < corner:
            break
        if all(min((i - j) % m, (j - i) % m) > 2 * w for j in corners):
            corners.append(int(i))
    corners.sort()
    if not corners:
        corners = [int(np.argmin(ang))]
    segs = []
    for a, b in zip(corners, corners[1:] + [corners[0] + m]):
        run = p[np.arange(a, b + 1) % m]
        k = min(3, len(run) - 1)
        t1, t2 = run[k] - run[0], run[-1 - k] - run[-1]
        for c in _trace.fit_cubic(run, t1 / max(np.linalg.norm(t1), 1e-12), t2 / max(np.linalg.norm(t2), 1e-12), np.full(len(run), TOL)):
            chord = np.linalg.norm(c[3] - c[0])
            if max(np.linalg.norm(c[1] - c[0]), np.linalg.norm(c[2] - c[3])) > 1.5 * chord:  # a stub between two corners: a line
                c = np.array([c[0], c[0] + (c[3] - c[0]) / 3, c[0] + (c[3] - c[0]) * 2 / 3, c[3]])
            segs.append(c)
    return segs


def path_d(polys):
    d = ""
    for poly in polys:
        segs = fit(poly)
        cur = np.round(segs[0][0], 1)
        d += f"M{_trace.num(cur[0])} {_trace.num(cur[1])}"
        for s in segs:
            d += "c" + _trace.join([_trace.num(v) for v in (np.round(s[1:], 1) - cur).ravel()])
            cur = np.round(s[3], 1)
        d += "z"
    return d


# ---- the refraction ------------------------------------------------------------
class Refraction:
    def __init__(self, person_d, outer_d, inner_d, law=(A0, R0, PW)):
        head_d, body_d = subpaths(person_d)
        self.body_d = body_d
        self.law = law
        self.body, self.head = Outline(body_d), Outline(head_d)
        self.rings = {"outer": circle(outer_d), "inner": circle(inner_d)}
        x0, y0, x1, y1 = self.body.box
        pad = int(OVER) + 3
        self.x = np.arange(int(np.floor(x0)) - pad, int(np.ceil(x1)) + pad + STEP / 2, STEP)
        self.y = np.arange(int(np.floor(y0)) - pad, int(np.ceil(y1)) + pad + STEP / 2, STEP)
        gx, gy = np.meshgrid(self.x, self.y)
        self.d, self.q = self.sample(self.body, np.stack([gx, gy], -1))
        self._head_check()

    def sample(self, outline, p):
        d, n = outline.depth(p)
        return d, p + (np.where(d < self.law[1], offset(d, *self.law), 0))[..., None] * n

    def _rho(self, q, ring, up=0.0):
        cx, cy, r = self.rings[ring]
        return np.hypot(q[..., 0] - cx, q[..., 1] - cy + up) - r

    def _light(self, q, ring):
        """positive in the ring's light band: inside the circle, outside the same circle moved up"""
        return np.minimum(-self._rho(q, ring), self._rho(q, ring, LIGHT))

    def _head_check(self):
        x0, y0, x1, y1 = self.head.box
        gx, gy = np.meshgrid(np.arange(x0, x1, 1.0), np.arange(y0, y1, 1.0))
        d, q = self.sample(self.head, np.stack([gx, gy], -1))
        if (self._rho(q, "inner")[d > 0] > -RIM).any():
            raise SystemExit("the head now refracts a ring edge: draw it")

    def paths(self):
        """{'band': the mask (body less its inset at R0), 'plate': ..., 'inner': ...} as path data, px of 1024"""
        cap = self.d + OVER
        plate = loops(self.x, self.y, np.minimum(self._rho(self.q, "outer"), cap))
        inner = loops(self.x, self.y, np.minimum(-self._rho(self.q, "inner"), cap))
        inset = loops(self.x, self.y, self.d - self.law[1])
        if len(inset) != 1 or not plate or not inner:
            raise SystemExit("unexpected refraction topology")
        out = {"band": self.body_d + path_d(inset), "plate": path_d(plate), "inner": path_d(inner)}
        for ring in self.rings:  # the rings' light bands, bent with their edges: hairlines
            out[f"{ring}-light"] = path_d(loops(self.x, self.y, np.minimum(self._light(self.q, ring), cap), least=1.5))
        return out

    def box(self):
        return self.x[0], self.y[0], self.x[-1], self.y[-1]

    # ---- at the pixels of a 1024 render ---------------------------------------
    def pixels(self):
        k = int(round(0.5 / STEP))
        sl = (slice(k, None, 2 * k), slice(k, None, 2 * k))
        rows = (self.y[sl[0]] - 0.5).astype(int)
        cols = (self.x[sl[1]] - 0.5).astype(int)
        return rows, cols, self.d[sl], self.q[sl]

    def remap(self, img):
        """img as seen through the body: img(q) inside it, img elsewhere"""
        rows, cols, d, q = self.pixels()
        out = img.astype(np.float64).copy()
        part = out[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1]
        for c in range(img.shape[-1]):
            w = ndi.map_coordinates(img[..., c].astype(np.float64), [q[..., 1] - 0.5, q[..., 0] - 0.5], order=1, mode="nearest")
            part[..., c] = np.where(d > 0, w, part[..., c])
        return out

    def regions(self):
        """{'outer' | 'plate' | 'inner': the band's pixels showing that paint, clear of the ring rims}"""
        rows, cols, d, q = self.pixels()
        ro, ri = self._rho(q, "outer"), self._rho(q, "inner")
        band = (d > D_MIN) & (d < self.law[1]) & (np.abs(ro) > RIM) & (np.abs(ri) > RIM)
        out = {}
        for name, m in (("plate", band & (ro > 0)), ("inner", band & (ri < 0)), ("outer", band & (ro < 0) & (ri > 0)),
                        ("outer-light", (d > D_MIN) & (self._light(q, "outer") > 1)), ("inner-light", (d > D_MIN) & (self._light(q, "inner") > 1))):
            full = np.zeros((N, N), bool)
            full[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] = m
            out[name] = full
        return out

    def depth_map(self, head=False):
        """depth inside the body (or the whole person) at every pixel; -1000 away from it"""
        rows, cols, d, _ = self.pixels()
        full = np.full((N, N), -1e3)
        full[rows[0]:rows[-1] + 1, cols[0]:cols[-1] + 1] = d
        if head:
            x0, y0, x1, y1 = (int(v) for v in self.head.box)
            gx, gy = np.meshgrid(np.arange(x0 - 2, x1 + 3) + 0.5, np.arange(y0 - 2, y1 + 3) + 0.5)
            part = full[y0 - 2:y1 + 3, x0 - 2:x1 + 3]
            np.maximum(part, self.head.depth(np.stack([gx, gy], -1))[0], out=part)
        return full


def transmittance(pairs, deg=3):
    """tau(y): the share of the backdrop the person lets through, per 1024 row,
    as a cubic in y. Each pair is (what changed in front, what changed behind,
    where): two renders that differ only in the backdrop, so front = tau * behind."""
    num, den = np.zeros(N), np.zeros(N)
    count = np.zeros(N)
    for front, behind, where in pairs:
        ok = where & ((behind ** 2).sum(-1) > 200)
        num += ((front * behind).sum(-1) * ok).sum(1)
        den += ((behind ** 2).sum(-1) * ok).sum(1)
        count += ok.sum(1)
    ys, vs = [], []
    for r in range(0, N, 8):
        if count[r:r + 8].sum() >= 40:
            ys.append(r + 4)
            vs.append(num[r:r + 8].sum() / den[r:r + 8].sum())
    return np.clip(np.polyval(np.polyfit(ys, vs, deg), np.arange(N) + 0.5), 0, 1)


def person_transmittance(r, abl):
    """From ictool, specular off: the person over the rings against the person
    over the bare plate (where nothing refracts, deeper than 30 px), and
    refraction on against off (the band, through this law)."""
    depth = r.depth_map(head=True)
    rings = abl("so_noPerson")
    return transmittance([
        (abl("specOff") - abl("so_personOnly"), rings - abl("so_plate"), depth > 30),
        (abl("specOff") - abl("so_refrOff"), r.remap(rings) - rings, r.depth_map() > 2),
    ])


# ---- the scene sources ---------------------------------------------------------
ID = "apple"
LAYER_IDS = {1: "ring1", 2: "ring2", 3: "person"}  # outer ring, inner ring, person
PATH_IDS = {"band": "refraction.band", "plate": "refraction.plate", "inner": "refraction.inner",
            "outer-light": "refraction.outerLight", "inner-light": "refraction.innerLight"}


def layer_paths(scene):
    """{1, 2, 3: the layer's path data, px of 1024} from scene.ts"""
    out = {}
    for n, lid in LAYER_IDS.items():
        layer = next(i for i in scene["items"] if i["kind"] == "layer" and i["id"] == lid)
        if layer.get("transform") != {"scale": 0.03125} or len(layer["shapes"]) != 1 or "d" not in layer["shapes"][0]:
            raise SystemExit(f"scene.ts: layer {lid} is no longer one path in 1024 units")
        if not layer.get("effects", {}).get("rim"):
            raise SystemExit(f"scene.ts: layer {lid} has no rim, so the derived key no longer covers it")
        out[n] = layer["shapes"][0]["d"]
    return out


def stamp(key):
    return f"refract.py (A0 {A0}, R0 {R0}, pw {PW}; key {key[:12]})"


def stamps(derived):
    """{path id: the 12-hex key its source label is stamped with; None for
    a path with no stamp (imported: provenance unknown)}"""
    out = {}
    for pid in PATH_IDS.values():
        entry = derived.get("paths", {}).get(pid)
        if entry is None:
            raise SystemExit(f"derived.json has no {pid}: run python3 pipeline/apple-flat/refract.py")
        m = re.search(r"; key ([0-9a-f]{12})\)$", entry.get("source", ""))
        out[pid] = m and m.group(1)
    return out


def write_paths(inputs, out):
    """refract.py's contours into derived.json, stamped with the current key"""
    derived, key = inputs["derived"], inputs["key"]
    if derived.get("key") != key:
        print(f"warn: derived.json key is stale: run `node pipeline/scene/derive.ts --only {ID}` too")
    d = layer_paths(inputs["scene"])
    paths = Refraction(d[3], d[1], d[2]).paths()
    store = derived.setdefault("paths", {})
    for name, pid in PATH_IDS.items():
        store[pid] = {"d": paths[name], **({"fillRule": "evenodd"} if name == "band" else {}), "source": stamp(key)}
    scene_io.write(out, derived)
    print(f"wrote {os.path.relpath(out, scene_io.ROOT)}: " + ", ".join(f"{pid} {len(paths[n])} B" for n, pid in PATH_IDS.items()))
    return d


def main():
    import argparse
    from PIL import Image
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--abl", help="directory written by pipeline/apple-flat/ablate.mjs: also score the law against ictool")
    ap.add_argument("--out", default=scene_io.path(ID, "derived.json"), help="where to write derived.json")
    args = ap.parse_args()
    d = write_paths(scene_io.load(ID), args.out)
    print(f"next: python3 pipeline/apple-flat/material.py, then node pipeline/scene/compile.ts --only {ID}")
    if not args.abl:
        return
    abl = lambda n: np.asarray(Image.open(os.path.join(args.abl, n + ".png")).convert("RGB")).astype(np.float64)
    rms = lambda a, b, m: float(np.sqrt(((a - b) ** 2)[m].mean()))
    r = Refraction(d[3], d[1], d[2])
    body, person = r.depth_map() > 0, r.depth_map(head=True) > 0
    central = np.zeros((N, N), bool)
    central[204:820, 204:820] = True
    print("ictool, the person's refractivity on against off (1024 px, RGB RMSE)")
    for name, a, b in (("as shipped", abl("full"), abl("refrOff")), ("specular off", abl("specOff"), abl("so_refrOff"))):
        diff = np.abs(a - b).max(-1)
        print(f"  {name:13s} canvas {rms(a, b, central | True):.2f}  central 60% {rms(a, b, central):.2f}  person {rms(a, b, person):.2f}  "
              f"body {rms(a, b, body):.2f}  max {diff.max():.0f}  over 8/255: {int((diff > 8).sum())} px, {int((diff > 8)[~person].sum())} outside the person")
    print("the law against ictool, specular off (body; body deeper than 2 px)")
    tau = person_transmittance(r, abl)
    on, flat, back = abl("specOff"), abl("so_refrOff"), abl("so_noPerson")
    print(f"  {'no refraction':40s} {rms(on, flat, body):.2f}  {rms(on, flat, r.depth_map() > 2):.2f}")
    for name, law in (("the shader's constants 159.3 / 26.1 / .14", (159.3, 26.1, 0.14)), (f"refit {A0} / {R0} / {PW}", (A0, R0, PW))):
        k = Refraction(d[3], d[1], d[2], law)
        pred = flat + tau[:, None, None] * (k.remap(back) - back)
        print(f"  {name:40s} {rms(on, pred, body):.2f}  {rms(on, pred, r.depth_map() > 2):.2f}")
    print("transmittance at rows 400, 500, 600, 700, 800, 900:", " ".join(f"{tau[y]:.3f}" for y in (400, 500, 600, 700, 800, 900)))


if __name__ == "__main__":
    main()
