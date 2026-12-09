#!/usr/bin/env python3
# Build a calibrated Liquid Glass recipe for an SVG-art .icon bundle. Consumes:
#   - the .icon bundle (icon.json + Assets/*.svg)
#   - its ictool ground-truth render (previews/<Name>-1024.png)
# Emits recipes/<id>.mjs for the engine from build_engine.py.
#
# Two-phase like every bake in this project:
#   python3 tools/build_recipe.py --bundle X.icon --gt X-1024.png --id x --outdir D
#   node render (pass 1) -> PNG
#   python3 tools/build_recipe.py ... --lightmap pass1.png
import numpy as np, base64, json, argparse, os, re, zlib
import shutil, subprocess, tempfile
from PIL import Image

from recipe_color import read_ictool_render
from svg_geometry import parse_path, parse_transform
from svg_paint import SvgArtwork, canvas_transform, transform_cubics, with_opacity

ap = argparse.ArgumentParser()
ap.add_argument("--bundle", required=True)
ap.add_argument("--gt", required=True)
ap.add_argument("--id", required=True)
ap.add_argument("--outdir", required=True)
ap.add_argument("--lightmap", default=None)
ap.add_argument("--reuse-recipe", action="store_true", help="Bake from the pass-one recipe in outdir")
ap.add_argument("--fit-glass-gradient", action="store_true",
                help="Fit a vertical glass material gradient from the two-gray probes")
# Lightmap resolution. The engine's sampler is scale-aware (ds), so this is
# a pure size/fidelity dial: 512 maximizes 1024-render fidelity; 128
# (default) is ~9x smaller and indistinguishable at display sizes <=256.
ap.add_argument("--lm-res", type=int, default=128, choices=[64, 128, 256, 512])
a = ap.parse_args()

def layer_image(l, appearance=None):
    """A layer's asset: `image-name`, or the entry of
    `image-name-specializations` for `appearance` (None = the unqualified
    light entry). Icon Composer's per-appearance asset swap, 2026-09-17."""
    if "image-name" in l:
        return l["image-name"]
    specs = l.get("image-name-specializations") or []
    for s in specs:
        if s.get("appearance") == appearance:
            return s.get("value")
    for s in specs:
        if "appearance" not in s:
            return s.get("value")
    return None


def b64z(u8bytes):
    return base64.b64encode(zlib.compress(u8bytes, 9)).decode()

# ---------------- full SVG path parser -> cubics ----------------
def svg_to_cubics(path):
    s = open(path).read()
    vb = [float(v) for v in re.findall(r'viewBox="([^"]+)"', s)[0].split()]
    # walk elements, tracking group transforms (flat regex walk is enough for
    # CoreSVG output: <g transform=...> ... <path .../> ... </g>)
    cubics = []
    rules = set()
    stack = [np.eye(3)]
    for m in re.finditer(r"<(g|path|/g)([^>]*?)(/?)>", s):
        tag, attrs = m.group(1), m.group(2)
        if tag == "g":
            tr = re.findall(r'transform="([^"]+)"', attrs)
            stack.append(stack[-1] @ (parse_transform(tr[0]) if tr else np.eye(3)))
            if m.group(3) == "/": stack.pop()
        elif tag == "/g":
            if len(stack) > 1: stack.pop()
        elif tag == "path":
            d = re.findall(r' d="([^"]+)"', attrs)
            if not d: continue
            tr = re.findall(r'transform="([^"]+)"', attrs)
            M = stack[-1] @ (parse_transform(tr[0]) if tr else np.eye(3))
            fr = re.findall(r'fill-rule="([^"]+)"', attrs)
            rules.add(fr[0] if fr else "nonzero")
            for cu in parse_path(d[0]):
                tc = []
                for (x, y) in cu:
                    p = M @ np.array([x, y, 1.0])
                    tc.append((float(p[0]), float(p[1])))
                cubics.append(tuple(tc))
    rule = "evenodd" if rules == {"evenodd"} else "nonzero"
    return cubics, vb, rule

# ---------------- color ----------------
def p3_to_srgb(r, g, b):
    def lin(u): return u/12.92 if u <= 0.04045 else ((u+0.055)/1.055)**2.4
    def enc(u): return 12.92*u if u <= 0.0031308 else 1.055*u**(1/2.4) - 0.055
    rl, gl, bl = lin(r), lin(g), lin(b)
    M1 = np.array([[0.4865709, 0.2656677, 0.1982173],
                   [0.2289746, 0.6917385, 0.0792869],
                   [0.0000000, 0.0451134, 1.0439444]])
    M2 = np.linalg.inv(np.array([[0.4123908, 0.3575843, 0.1804808],
                                 [0.2126390, 0.7151687, 0.0721923],
                                 [0.0193308, 0.1191948, 0.9505322]]))
    rgb = M2 @ (M1 @ np.array([rl, gl, bl]))
    return [round(max(0.0, min(1.0, enc(max(0.0, min(1.0, v)))))*255, 1) for v in rgb]

def parse_color(cstr):
    kind, vals = cstr.split(":")
    v = [float(x) for x in vals.split(",")]
    if kind == "display-p3":
        return p3_to_srgb(v[0], v[1], v[2])
    if kind in ("srgb", "gray"):
        if kind == "gray": v = [v[0], v[0], v[0], v[1]]
        return [round(v[0]*255, 1), round(v[1]*255, 1), round(v[2]*255, 1)]
    raise ValueError(cstr)

def light_value(spec, key):
    # The recipe builder targets Default macOS. An idiom-only entry for
    # watchOS belongs to the circle rendition.
    if key in spec: return spec[key]
    sp = spec.get(key + "-specializations")
    if sp:
        for e in sp:
            if "appearance" not in e and "idiom" not in e: return e["value"]
    return None

# ---------------- python coverage rasterizer (for GT fill measurement) ----
def rasterize_cov(seg, rule, size=512):
    sc = size/1024.0
    pts_all = []
    for si in range(0, len(seg), 8):
        x0, y0, x1, y1, x2, y2, x3, y3 = [v*sc for v in seg[si:si+8]]
        t = np.linspace(0, 1, 33)
        mt = 1-t
        xs = mt**3*x0 + 3*mt*mt*t*x1 + 3*mt*t*t*x2 + t**3*x3
        ys = mt**3*y0 + 3*mt*mt*t*y1 + 3*mt*t*t*y2 + t**3*y3
        pts_all.append(np.stack([xs, ys], 1))
    E = []
    for P in pts_all:
        for j in range(len(P)-1):
            if P[j][1] != P[j+1][1]:
                E.append((P[j][0], P[j][1], P[j+1][0], P[j+1][1]))
    cov = np.zeros((size, size), np.float32)
    if not E:
        return cov
    E = np.array(E)
    for row in range(size):
        yy = row + 0.5
        m = (np.minimum(E[:,1], E[:,3]) <= yy) & (np.maximum(E[:,1], E[:,3]) > yy)
        if not m.any(): continue
        e = E[m]
        xc = e[:,0] + (yy - e[:,1])*(e[:,2]-e[:,0])/(e[:,3]-e[:,1])
        wd = np.where(e[:,3] > e[:,1], 1, -1)
        order = np.argsort(xc)
        xs2, ws2 = xc[order], wd[order]
        wind = 0
        for k in range(len(xs2)):
            inside0 = (wind != 0) if rule == "nonzero" else (wind % 2 != 0)
            wind += ws2[k] if rule == "nonzero" else 1
            inside1 = (wind != 0) if rule == "nonzero" else (wind % 2 != 0)
            if not inside0 and inside1: a2 = xs2[k]
            elif inside0 and not inside1:
                ia, ib = int(max(np.floor(a2), 0)), int(min(np.floor(xs2[k]), size-1))
                if ia <= ib: cov[row, ia:ib+1] = 1
    return cov


def path_coverage(path):
    cov = rasterize_cov(path["seg"], path["rule"])
    for shapes in path.get("clips", []):
        if not shapes:
            return np.zeros_like(cov)
        cov *= np.maximum.reduce([path_coverage(shape) for shape in shapes])
    return cov


def pack_background_paths(recipe):
    paths = [layer for layer in recipe["bg"] if layer["t"] == "path"]
    # The three stroke-stack recipes have over 72,000 coordinates each.
    # The next largest painted stack has fewer than 4,000.
    if sum(len(path["seg"]) for path in paths) < 8192:
        return
    history = {}
    encoded = []
    for path in paths:
        fixed = np.rint(np.asarray(path["seg"]) * 1000)
        if np.any(np.abs(fixed) >= 2**31):
            return
        coords = fixed.astype(np.int64)
        # Successive offsets of the same contour are often evenly spaced.
        previous, older = history.get(len(coords), (None, None))
        residual = coords - previous if previous is not None else coords
        if older is not None:
            residual -= previous - older
        history[len(coords)] = (coords, previous)
        # Delta-code each axis separately in the interleaved x/y stream.
        deltas = np.diff(residual.reshape(-1, 2), axis=0, prepend=[[0, 0]])
        encoded.append(deltas.ravel().tolist())
    recipe["bgPathDeltas"] = b64z(json.dumps(encoded, separators=(",", ":")).encode())
    for path in paths:
        del path["seg"]


# ---------------- build ----------------
GT = read_ictool_render(a.gt)

out = os.path.join(a.outdir, "recipes", f"{a.id}.mjs")


def build_recipe():
    vis = GT[..., 3] > 0
    doc = json.load(open(os.path.join(a.bundle, "icon.json")))

    bg_layers = []
    glass_layers = []
    groups = doc.get("groups", [])
    uses_svg_paint = False
    # icon.json lists topmost group first; SVG elements list bottommost first.
    for gi in reversed(range(len(groups))):
        g = groups[gi]
        g_op = light_value(g, "opacity")
        if light_value(g, "hidden") or g_op == 0:
            continue
        group_paths = []
        layers = g.get("layers", [])
        for li in reversed(range(len(layers))):
            l = layers[li]
            op = light_value(l, "opacity")
            if light_value(l, "hidden") or op == 0:
                continue
            op = 1 if op is None else op
            gl = light_value(l, "glass") is True
            name = layer_image(l)
            assert name.lower().endswith(".svg"), f"non-SVG layer {name} is unsupported"
            path = os.path.join(a.bundle, "Assets", name)
            pos = light_value(l, "position") or {}
            fill = light_value(l, "fill")
            if gl or not fill:
                art = SvgArtwork.read(path)
                paths = art.layers(pos, geometry_only=gl)
                for warning in sorted(art.warnings):
                    print(f"{name}: {warning}")
                if gl:
                    shape_paths = [p for p in paths if p["t"] == "path"]
                    if not shape_paths:
                        print(f"{name}: glass layer has no filled or stroked geometry")
                        continue
                    seg = [v for p in shape_paths for v in p["seg"]]
                    rules = {p["rule"] for p in shape_paths}
                    rule = "evenodd" if rules == {"evenodd"} else "nonzero"
                    cov = np.maximum.reduce([path_coverage(p) for p in shape_paths])
                    if not cov.any():
                        print(f"{name}: glass geometry is outside the canvas")
                        continue
                    shadow = light_value(g, "shadow") or {}
                    shadow_op = shadow.get("opacity", 0.5) if shadow.get("kind") == "neutral" else 0
                    glay = {"seg": seg, "rule": rule, "shadow": shadow_op, "_cov": cov,
                            "index": (gi, li), "name": name}
                    if len(shape_paths) > 1 or "clips" in shape_paths[0]:
                        glay["parts"] = [
                            {k: v for k, v in p.items() if k in ("seg", "rule", "clips")} for p in shape_paths
                        ]
                    glass_layers.append(glay)
                else:
                    uses_svg_paint = True
                    for p in paths:
                        if p["t"] == "path":
                            p["_svg"] = True
                    group_paths.extend(with_opacity(paths, op))
                continue
            cubics, vb, rule = svg_to_cubics(path)
            if not cubics:
                continue
            seg = transform_cubics(cubics, canvas_transform(vb, pos)).round(3).ravel().tolist()
            if "solid" in fill:
                fdesc = {"t": "solid", "c": parse_color(fill["solid"])}
            elif "linear-gradient" in fill:
                o = fill.get("orientation", {"start": {"x": 0.5, "y": 0}, "stop": {"x": 0.5, "y": 1}})
                fdesc = {"t": "lin", "c0": parse_color(fill["linear-gradient"][0]),
                         "c1": parse_color(fill["linear-gradient"][1]),
                         "x0": o["start"]["x"]*1024, "y0": o["start"]["y"]*1024,
                         "x1": o["stop"]["x"]*1024, "y1": o["stop"]["y"]*1024}
            else:
                raise ValueError(f"layer {name}: unsupported icon.json fill {fill}")
            group_paths.extend(with_opacity([{"t": "path", "seg": seg, "rule": rule, "fill": fdesc}], op))
        bg_layers.extend(with_opacity(group_paths, 1 if g_op is None else g_op))

    # Foreground geometry helps both color calibration and the canvas fit.
    paint_layers = [lay for lay in bg_layers if lay["t"] == "path"]
    for lay in paint_layers:
        lay["_cov"] = path_coverage(lay)

    ICTOOL = next((p for p in (
        os.environ.get("ICTOOL", ""),
        "/Applications/Icon Composer.app/Contents/Executables/ictool",
        "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool",
    ) if os.path.isfile(p)), None)


    def render_variant(change, mode="RGBA"):
        if ICTOOL is None:
            ap.error("Install Icon Composer or set ICTOOL to render calibration variants")
        with tempfile.TemporaryDirectory(prefix="recipe-probe-") as tmp:
            bundle = os.path.join(tmp, "variant.icon")
            shutil.copytree(a.bundle, bundle)
            with open(os.path.join(bundle, "icon.json")) as spec:
                variant_doc = json.load(spec)
            change(variant_doc)
            with open(os.path.join(bundle, "icon.json"), "w") as spec:
                json.dump(variant_doc, spec)
            png = os.path.join(tmp, "variant.png")
            result = subprocess.run([ICTOOL, bundle, "--export-image", "--output-file", png,
                                     "--platform", "macOS", "--rendition", "Default",
                                     "--width", "1024", "--height", "1024", "--scale", "1"],
                                    capture_output=True, text=True)
            if not os.path.exists(png):
                raise ValueError(f"ictool calibration render failed: {result.stderr.strip()}")
            return read_ictool_render(png, mode)


    def hide_glass(variant_doc):
        for group in variant_doc.get("groups", []):
            for layer in group.get("layers", []):
                if light_value(layer, "glass") is True:
                    layer["hidden"] = True


    def hide_artwork(variant_doc):
        for group in variant_doc.get("groups", []):
            group["hidden"] = True


    def erode(cov, steps):
        er = cov.copy()
        for _ in range(steps):
            er = np.minimum.reduce([er, np.roll(er, 2, 0), np.roll(er, -2, 0),
                                    np.roll(er, 2, 1), np.roll(er, -2, 1)])
        return er


    bgGT = render_variant(hide_glass) if glass_layers else None
    # fills: CALIBRATE from GT over each layer's eroded coverage (declared icon
    # colors are Display-P3 and ictool's gamut mapping is not plain clipping —
    # measuring sidesteps the color management entirely). Interior = coverage
    # eroded 6px, minus any layer above.
    depth = 0
    for lay in bg_layers:
        if lay["t"] == "begin":
            depth += 1
        elif lay["t"] == "end":
            depth -= 1
        elif depth:
            lay["_in_group"] = True

    for li, lay in enumerate(paint_layers):
        is_svg = lay.pop("_svg", False)
        nested = lay.pop("_in_group", False)
        f = lay["fill"]
        if is_svg and (nested or lay.get("op", 1) != 1 or "as" in f):
            continue  # The measured pixel already includes underlying paint.
        er = erode(lay["_cov"], 3)
        for higher in paint_layers[li+1:]:
            er = np.minimum(er, 1 - higher["_cov"])
        m = (er > 0.5) & vis[::2, ::2]
        if m.sum() < 200:
            print(f"layer {li}: too little interior to measure fill, keeping resolved color")
            continue
        ys2, xs2 = np.where(m)
        source = bgGT if is_svg and bgGT is not None else GT
        gt_px = source[ys2*2, xs2*2, :3]
        if f["t"] == "solid":
            med = np.median(gt_px, axis=0)
            if not is_svg or np.percentile(np.max(np.abs(gt_px - med), axis=1), 75) <= 5:
                print(f"layer {li}: resolved {f['c']} -> measured {med.round(1).tolist()}")
                f["c"] = med.round(1).tolist()
        elif not is_svg:
            ax = np.stack([np.ones(len(ys2)), (((xs2*2 - f["x0"])*(f["x1"]-f["x0"]) +
                          (ys2*2 - f["y0"])*(f["y1"]-f["y0"])) /
                          max((f["x1"]-f["x0"])**2 + (f["y1"]-f["y0"])**2, 1e-9)).clip(0, 1)], 1)
            coef2, *_ = np.linalg.lstsq(ax, gt_px, rcond=None)
            f["c0"] = [round(float(v), 1) for v in coef2[0]]
            f["c1"] = [round(float(v), 1) for v in (coef2[0] + coef2[1])]
            print(f"layer {li}: gradient measured c0={f['c0']} c1={f['c1']}")

    # Probe the bare canvas when SVG paint obscures or blends with it. Keep the
    # historical canvas fit for declared-only recipes.
    fit_src = bgGT if bgGT is not None else GT
    rows = []
    if uses_svg_paint:
        fit_src = render_variant(hide_artwork)
        for y in range(80, 945, 4):
            xs = np.flatnonzero(fit_src[y, :, 3] > 250)
            xs = xs[(xs > 180) & (xs < 844)]
            if len(xs) > 20:
                rows.append((y, fit_src[y, xs, :3].mean(axis=0)))
    elif bgGT is not None:
        covered = np.zeros((512, 512), bool)
        for lay in paint_layers:
            covered |= lay["_cov"] > 0.01
        for y in range(80, 945, 4):
            xs = [x for x in range(20, 1004, 4) if fit_src[y, x, 3] > 200 and not covered[y//2, x//2]]
            if len(xs) > 20:
                rows.append((y, fit_src[y, xs, :3].mean(axis=0)))
    else:
        minx = min(min(l["seg"][0::2]) for l in paint_layers) if paint_layers else 400
        for y in range(120, 905, 8):
            xs = [x for x in range(30, 1024, 4) if (x < minx - 8 or x > 1024 - (minx - 8)) and vis[y, x]]
            if len(xs) > 20:
                rows.append((y, fit_src[y, xs, :3].mean(axis=0)))
    for lay in paint_layers:
        del lay["_cov"]
    if not rows:
        c = fit_src[512, 480:545, :3].mean(axis=0)
        rows = [(80, c), (944, c)]
    ys = np.array([r[0] for r in rows], dtype=float)
    cs = np.stack([r[1] for r in rows])
    A_ = np.stack([np.ones_like(ys), ys/1024.0], 1)
    coef, *_ = np.linalg.lstsq(A_, cs, rcond=None)
    c0 = [round(float(v), 1) for v in coef[0]]
    c1 = [round(float(v), 1) for v in (coef[0] + coef[1])]
    print(f"bg vgrad fit: c0={c0} c1={c1} (residual rms {np.sqrt(((A_@coef - cs)**2).mean()):.2f})")

    # glass materials: the TWO-GRAY instrument, automated through ictool.
    # Render the bundle with the canvas fill overridden to two flat grays,
    # glass shown and glass hidden (4 renders); the per-pixel affine response
    # composite = k*bg + c falls out exactly (the disk-LUT methodology).
    prof_j = json.load(open(os.path.join(os.path.dirname(__file__), "..", "calibration", "refraction-profile.json")))
    glass_entries = []
    # stacked glass: measure each layer INCREMENTALLY — R_j = render with only
    # the bottom j glass layers shown, at two gray canvas fills; layer i's
    # affine response falls out of R_{i+1} vs R_i. Layers are identified in the
    # variant bundle by (group index, layer index) so per-layer hiding works.
    if glass_layers:
        def variant(gray, nshow, isolated=None):
            def prepare(variant_doc):
                variant_doc["fill"] = {"solid": f"srgb:{gray:.5f},{gray:.5f},{gray:.5f},1.00000"}
                variant_doc.pop("fill-specializations", None)
                hidden = glass_layers[nshow:] if isolated is None else [
                    layer for i, layer in enumerate(glass_layers) if i != isolated
                ]
                for layer in hidden:
                    gi, li = layer["index"]
                    variant_doc["groups"][gi]["layers"][li]["hidden"] = True
            return render_variant(prepare, "RGB")

        Rj1 = [variant(0.25, j) for j in range(len(glass_layers)+1)]
        Rj2 = [variant(0.75, j) for j in range(len(glass_layers)+1)]
    for gi, glay in enumerate(glass_layers):
        cov = glay.pop("_cov")
        m = erode(cov, 6) > 0.5
        if m.sum() < 32:
            m = cov > 0.5
        ys2, xs2 = np.where(m)
        s1 = Rj1[gi+1][ys2*2, xs2*2]; s2 = Rj2[gi+1][ys2*2, xs2*2]
        h1 = Rj1[gi][ys2*2, xs2*2]; h2 = Rj2[gi][ys2*2, xs2*2]
        refract_below = gi
        den = h2 - h1
        ok = np.abs(den).min(axis=1) > 25
        if ok.sum() < 100:
            print(f"glass {gi}: WARN weak base contrast ({ok.sum()} px), widening")
            ok = np.abs(den).min(axis=1) > 10
        if ok.any():
            ks = np.median((s2[ok] - s1[ok])/den[ok], axis=0)
        else:
            # An opaque layer beneath this one can remove all gray contrast.
            # Use the measured stage composite as the opaque fallback.
            ks = np.zeros(3)
            print(f"glass {gi}: opaque fallback, gray probes have no usable contrast")
        if gi > 0 and (not ok.any() or np.mean(ks) > 0.85):
            # Stacked glass can replace a colored base with a refracted
            # sample elsewhere. A local two-gray slope then measures the
            # change of base, too. Probe this material over clean grays.
            flat1 = Rj1[0][ys2*2, xs2*2]
            flat2 = Rj2[0][ys2*2, xs2*2]
            flat_den = flat2 - flat1
            usable = np.abs(flat_den).min(axis=1) > 25
            if usable.any():
                s1 = variant(0.25, 0, isolated=gi)[ys2*2, xs2*2]
                s2 = variant(0.75, 0, isolated=gi)[ys2*2, xs2*2]
                ks = np.median((s2[usable] - s1[usable])/flat_den[usable], axis=0)
                h1, h2 = flat1, flat2
                # The isolated color belongs to the group's surface. Taps
                # still see lower groups, but including sibling material
                # would tint the surface again where their shapes overlap.
                refract_below = next(
                    i for i, layer in enumerate(glass_layers) if layer["index"][0] == glay["index"][0]
                )
                print(f"glass {gi}: measured over the isolated gray base")
        k = float(np.clip(np.mean(ks), 0.0, 0.999))
        cvec = ((s1 - k*h1).mean(axis=0) + (s2 - k*h2).mean(axis=0))/2
        al = 1.0 - k
        gc = [round(float(min(max(v/max(al, 1e-3), 0), 255)), 1) for v in cvec]
        print(f"glass {gi}: k per-ch {[round(float(v),3) for v in ks]} -> alpha={al:.3f} gc={gc}")
        alpha_b = base64.b64encode(bytes([int(round(al*255))]*96)).decode()
        sh = glay["shadow"]
        entry = {"path": [round(v, 3) for v in glay["seg"]],
                 "law": {"A0": prof_j["A0"], "R0": prof_j["R0"], "pw": prof_j["pw"],
                         "sr": prof_j.get("smooth_r", 3), "sn": prof_j.get("smooth_n", 2)},
                 "alpha": alpha_b, "gc": gc,
                 "shadow": ({"dy": 29, "r": 23, "n": 3, "amp": round(17.385*sh/0.5, 3)} if sh else None),
                 "lm": None}
        if a.fit_glass_gradient and ys2.size:
            y = ys2*2
            y0, y1 = int(y.min()), int(y.max())
            if y1 > y0:
                t = (y - y0) / (y1 - y0)
                material = ((s1 - k*h1) + (s2 - k*h2)) / (2*al)
                weights = np.stack([1 - t, t], axis=1)
                ends, *_ = np.linalg.lstsq(weights, material, rcond=None)
                entry["gc"], entry["gc1"] = ends.clip(0, 255).round(1).tolist()
                entry["gcy"] = [y0, y1]
        if "parts" in glay:
            entry["parts"] = glay["parts"]
        elif glay["rule"] != "evenodd":
            entry["rule"] = glay["rule"]
        if refract_below != gi:
            entry["refractBelow"] = refract_below
        glass_entries.append(entry)

    return {"bg": [{"t": "vgrad", "c0": c0, "c1": c1}] + bg_layers,
              "dluts": [], "glass": glass_entries, "bodyLight": True, "lm": None}


if a.reuse_recipe:
    if not a.lightmap:
        ap.error("--reuse-recipe requires --lightmap")
    with open(out) as previous:
        recipe = json.loads(previous.read().split("export const recipe = ", 1)[1].strip().removesuffix(";"))
else:
    recipe = build_recipe()
    pack_background_paths(recipe)

# ------------- optional lightmap (generic: pooled luma + white-restore) ----
if a.lightmap:
    R1 = np.asarray(Image.open(a.lightmap).convert("RGBA")).astype(np.float64)
    w = np.minimum(GT[..., 3], R1[..., 3])/255.0
    L = (GT[..., :3] - R1[..., :3])*w[..., None]
    Y = L.mean(axis=2)
    DS = 1024 // a.lm_res
    y0, x0 = 0, 0
    h2, w2 = 1024//DS, 1024//DS
    small = Y.reshape(h2, DS, w2, DS).mean(axis=(1, 3))
    Q = 1.5
    q = np.round(small/Q)
    q = np.where(np.abs(small) >= 1.0, q, 0)
    q = np.clip(q, -100, 100)
    lz = b64z((q+128).astype(np.uint8).tobytes())
    # white-restore chroma fit
    lum = R1[..., :3].mean(axis=2)
    headr = np.maximum(255.0-lum, 1.0)
    wrst = Y[..., None]*(255.0-R1[..., :3])/headr[..., None]
    regm = w > 0.5
    num2 = ((L - Y[..., None])*(wrst - Y[..., None]))[regm].sum()
    den = max(((wrst - Y[..., None])**2)[regm].sum(), 1e-9)
    bfit = float(np.clip(num2/den, 0.0, 1.5))
    print(f"lightmap: ds{DS} luma {w2}x{h2}, deflate {len(zlib.compress((q+128).astype(np.uint8).tobytes(),9))}B, b={bfit:.2f}")
    recipe["lm"] = {"y": lz, "q": Q, "b": round(bfit, 3), "x0": x0, "y0": y0, "ds": DS, "w": w2, "h": h2}

os.makedirs(os.path.join(a.outdir, "recipes"), exist_ok=True)
open(out, "w").write(
    f"// recipes/{a.id}.mjs — Liquid Glass recipe (data only).\n"
    f"// GENERATED by packages/engine/tools/build_recipe.py from {os.path.basename(a.bundle)}\n"
    f"// — do not edit by hand.\n"
    "export const recipe = " + json.dumps(recipe, separators=(",", ":"), allow_nan=False) + ";\n")
print(f"wrote {out}: {os.path.getsize(out)} bytes")
