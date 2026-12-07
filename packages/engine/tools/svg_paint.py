"""Resolve SVG layer geometry and paint into procedural recipe paths."""

import math
import re
import xml.etree.ElementTree as ET

import numpy as np
from PIL import ImageColor

from recipe_color import p3_to_render, resample_law_stops, srgb_to_render
from svg_geometry import NUM, parse_path, parse_transform

SHAPES = {"path", "rect", "circle", "ellipse", "polygon", "polyline", "line"}
CONTAINERS = {"svg", "g", "a"}
XLINK_HREF = "{http://www.w3.org/1999/xlink}href"
LOCAL_URL = re.compile(r"""url\(\s*['"]?#([^)'"]+)['"]?\s*\)\s*(.*)""")
INHERITED = {
    "fill": "black", "color": "black", "fill-opacity": "1", "fill-rule": "nonzero",
    "visibility": "visible", "stroke": "none", "stroke-width": "1",
    "stroke-opacity": "1", "stroke-linecap": "butt",
}


def tag(node):
    return node.tag.rsplit("}", 1)[-1]


def properties(node):
    result = dict(node.attrib)
    for declaration in result.get("style", "").split(";"):
        key, separator, value = declaration.partition(":")
        if separator:
            result[key.strip().lower()] = value.strip().removesuffix("!important").strip()
    return result


def fraction(value):
    return float(value.rstrip("%")) / (100 if value.endswith("%") else 1)


def opacity(value):
    return min(max(fraction(value), 0), 1)


def color(value, current):
    value = value.lower()
    if value == "currentcolor":
        value = current.lower()
    if value in ("none", "transparent"):
        return ("srgb", (0, 0, 0)), 0
    match = re.fullmatch(r"color\(\s*(srgb|display-p3)\s+([^)]*)\)", value)
    if match:
        space, values = match.groups()
        rgb, slash, alpha = values.partition("/")
        return ("p3" if space == "display-p3" else "srgb", tuple(map(fraction, rgb.split()))), (
            opacity(alpha.strip()) if slash else 1
        )
    match = re.fullmatch(r"rgba?\(([^)]*)\)", value)
    if match:
        values = re.split(r"\s*[,/]\s*|\s+", match[1].strip())
        rgb = tuple(fraction(v) if v.endswith("%") else float(v) / 255 for v in values[:3])
        return ("srgb", rgb), opacity(values[3]) if len(values) > 3 else 1
    rgba = ImageColor.getcolor(value, "RGBA")
    return ("srgb", tuple(v / 255 for v in rgba[:3])), rgba[3] / 255


def solid(spec):
    space, rgb = spec
    if space == "p3":
        return {"t": "solid", "c": p3_to_render(rgb)}
    return {"t": "solid", "c": srgb_to_render(rgb)}


def shape_path(node, attrs):
    kind = tag(node)

    def length(name, default=0):
        return float(attrs.get(name, default))

    if kind == "path":
        return attrs.get("d", "")
    if kind == "rect":
        x, y, w, h = (length(n) for n in ("x", "y", "width", "height"))
        if w <= 0 or h <= 0:
            return ""
        rx, ry = min(length("rx", length("ry")), w / 2), min(length("ry", length("rx")), h / 2)
        right, bottom = x + w, y + h
        if rx <= 0 or ry <= 0:
            return f"M{x},{y}H{right}V{bottom}H{x}Z"
        arc = f"A{rx},{ry} 0 0 1"
        return (f"M{x+rx},{y}H{right-rx}{arc} {right},{y+ry}V{bottom-ry}"
                f"{arc} {right-rx},{bottom}H{x+rx}{arc} {x},{bottom-ry}V{y+ry}{arc} {x+rx},{y}Z")
    if kind in ("circle", "ellipse"):
        cx, cy = length("cx"), length("cy")
        rx = ry = length("r")
        if kind == "ellipse":
            rx, ry = length("rx"), length("ry")
        if rx <= 0 or ry <= 0:
            return ""
        return f"M{cx-rx},{cy}A{rx},{ry} 0 1 0 {cx+rx},{cy}A{rx},{ry} 0 1 0 {cx-rx},{cy}Z"
    if kind == "line":
        return f'M{length("x1")},{length("y1")}L{length("x2")},{length("y2")}'
    pts = re.findall(NUM, attrs.get("points", ""))
    if len(pts) < 4:
        return ""
    return "M" + " ".join(pts) + ("Z" if kind == "polygon" else "")


def bounds(cubics):
    """Tight local bounds, including the interior extrema of cubic Béziers."""
    curve = np.array(cubics)
    low = np.minimum(curve[:, 0], curve[:, 3]).min(axis=0)
    high = np.maximum(curve[:, 0], curve[:, 3]).max(axis=0)
    for p0, p1, p2, p3 in curve:
        for axis in range(2):
            a, b, c, d = p0[axis], p1[axis], p2[axis], p3[axis]
            for t in np.roots([d - 3*c + 3*b - a, 2*(c - 2*b + a), b - a]):
                if np.isreal(t) and 0 < t.real < 1:
                    t = t.real
                    s = 1 - t
                    v = s**3*a + 3*s*s*t*b + 3*s*t*t*c + t**3*d
                    low[axis], high[axis] = min(low[axis], v), max(high[axis], v)
    return (*low, *(high - low))


def canvas_transform(vb, position):
    x, y, w, h = vb
    scale = position.get("scale", 1)
    dx, dy = position.get("translation-in-points", (0, 0))
    return np.array([[scale, 0, (1024 - w*scale)/2 + dx - x*scale],
                     [0, scale, (1024 - h*scale)/2 + dy - y*scale],
                     [0, 0, 1]])


def transform_cubics(cubics, matrix):
    return np.array(cubics) @ matrix[:2, :2].T + matrix[:2, 2]


def gradient_descriptor(kind, attrs, stops, viewbox, cubics, matrix):
    if not stops:
        return None, 0
    if len(stops) == 1:
        stops = [(0, *stops[0][1:]), (1, *stops[0][1:])]
    st, cs, als = resample_law_stops(stops)
    bbox_space = attrs.get("gradientUnits", "objectBoundingBox") == "objectBoundingBox"
    vx, vy, vw, vh = viewbox
    if bbox_space:
        x, y, w, h = bounds(cubics)
        if not w or not h:
            return None, 0
        matrix = matrix @ np.array([[w, 0, x], [0, h, y], [0, 0, 1]])
        vx, vy, vw, vh = 0, 0, 1, 1
    matrix = matrix @ parse_transform(attrs.get("gradientTransform"))
    if abs(np.linalg.det(matrix)) < 1e-12:
        return None, 0

    def coord(name, fallback, start, span):
        value = attrs.get(name, fallback)
        return start + fraction(value)*span if value.endswith("%") else float(value)

    if kind == "linearGradient":
        x0, y0 = coord("x1", "0%", vx, vw), coord("y1", "0%", vy, vh)
        x1, y1 = coord("x2", "100%", vx, vw), coord("y2", "0%", vy, vh)
        axis = np.array([x1-x0, y1-y0])
        if not axis.any():
            return {"t": "solid", "c": cs[-1]}, als[-1]
        # The projection vector is a covector. Transforming both endpoints
        # directly skews the ramp under nonuniform scaling or shear.
        proj = np.linalg.solve(matrix[:2, :2].T, axis / (axis @ axis))
        p0 = (matrix @ (x0, y0, 1))[:2]
        p1 = p0 + proj / (proj @ proj)
        fill = dict(t="lin", x0=p0[0], y0=p0[1], x1=p1[0], y1=p1[1])
    else:
        cx, cy = coord("cx", "50%", vx, vw), coord("cy", "50%", vy, vh)
        span = math.hypot(vw, vh) / math.sqrt(2)
        radius = coord("r", "50%", 0, span)
        if radius <= 0:
            return {"t": "solid", "c": cs[-1]}, als[-1]
        fx = coord("fx", str(cx), vx, vw)
        fy = coord("fy", str(cy), vy, vh)
        fr = coord("fr", "0%", 0, span)
        transform = matrix @ np.array([[radius, 0, cx], [0, radius, cy], [0, 0, 1]])
        fill = {"t": "rad", "m": np.linalg.inv(transform)[:2].ravel().tolist()}
        focal = np.array([fx-cx, fy-cy]) / radius
        inner = min(max(fr / radius, 0), 0.999999)
        distance = np.linalg.norm(focal)
        if distance + inner >= 1:
            focal *= (0.999999 - inner) / max(distance, 1e-9)
        if focal.any() or inner:
            fill["focal"] = [*focal, inner]

    if attrs.get("spreadMethod") in ("reflect", "repeat"):
        fill["spread"] = attrs["spreadMethod"]
    fill.update(st=st, cs=cs)
    if any(alpha < 1 for alpha in als):
        fill["as"] = als
    return fill, 1


def with_opacity(layers, alpha):
    if not layers or alpha == 0:
        return []
    if alpha == 1:
        return layers
    if len(layers) == 1:
        layer = layers[0]
        return [{**layer, "op": round(layer.get("op", 1) * alpha, 5)}]
    return [{"t": "begin", "op": alpha}, *layers, {"t": "end"}]


class SvgArtwork:
    def __init__(self, root):
        self.root = root
        self.ids = {node.get("id"): node for node in root.iter() if node.get("id")}
        self.parents = {child: node for node in root.iter() for child in node}
        self.viewbox = tuple(map(float, re.findall(NUM, root.attrib["viewBox"])))
        self.warnings = set()

    @classmethod
    def read(cls, path):
        return cls(ET.parse(path).getroot())

    def gradient(self, id_, seen=frozenset()):
        node = self.ids.get(id_)
        if node is None or tag(node) not in ("linearGradient", "radialGradient") or id_ in seen:
            raise ValueError(f"invalid SVG gradient reference #{id_}")
        kind = tag(node)
        attrs = properties(node)
        href = attrs.get("href", attrs.get(XLINK_HREF, ""))
        inherited, stops = {}, []
        if href.startswith("#"):
            previous_kind, inherited, stops = self.gradient(href[1:], seen | {id_})
            if previous_kind != kind:
                inherited = {k: v for k, v in inherited.items()
                             if k in ("gradientUnits", "gradientTransform", "spreadMethod")}
        children = [child for child in node if tag(child) == "stop"]
        if children:
            stops = []
            last = 0
            for stop in children:
                props = properties(stop)
                last = min(1, max(last, fraction(props.get("offset", "0"))))
                current = self.inherited_property(stop, "color", "black")
                value = self.inherited_property(stop, "stop-color", "black")
                spec, alpha = color(value, current)
                alpha *= opacity(self.inherited_property(stop, "stop-opacity", "1"))
                stops.append((last, spec, alpha))
            # Some CoreSVG exports omit the color on a fade-to-none stop.
            colored = [s for s, stop in zip(stops, children)
                       if self.inherited_property(stop, "stop-color", "black") != "none"]
            if colored:
                stops = [(o, min(colored, key=lambda s: abs(s[0] - o))[1], a)
                         if self.inherited_property(stop, "stop-color", "black") == "none"
                         else (o, c, a) for (o, c, a), stop in zip(stops, children)]
        return kind, {**inherited, **attrs}, stops

    def inherited_property(self, node, key, default):
        while node is not None:
            val = properties(node).get(key)
            if val is not None and val != "inherit":
                return default if val in ("initial", "unset") else val
            node = self.parents.get(node)
        return default

    def layers(self, position, geometry_only=False):
        matrix = canvas_transform(self.viewbox, position)

        def walk(node, parent, matrix, seen, clip=False):
            attrs = properties(node)
            kind = tag(node)
            if attrs.get("display") == "none":
                return []
            local = {k: parent[k] if attrs.get(k, "inherit") in ("inherit", "unset")
                     else default if attrs[k] == "initial" else attrs[k]
                     for k, default in INHERITED.items()}
            if local["color"].lower() == "currentcolor":
                local["color"] = parent["color"]
            op = attrs.get("opacity", "1")
            op = parent["opacity"] if op == "inherit" else "1" if op in ("initial", "unset") else op
            local["opacity"] = op
            matrix = matrix @ parse_transform(attrs.get("transform"))
            if kind in CONTAINERS or (clip and kind in ("mask", "clipPath")):
                layers = [layer for child in node for layer in walk(child, local, matrix, seen, clip)]
            elif kind == "use":
                href = attrs.get("href", attrs.get(XLINK_HREF, ""))
                target = self.ids.get(href[1:]) if href.startswith("#") else None
                if target is None or href in seen:
                    self.warnings.add(f"unresolved SVG use {href}")
                    return []
                x, y = (float(attrs.get(n, 0)) for n in ("x", "y"))
                layers = walk(target, local, matrix @ np.array([[1, 0, x], [0, 1, y], [0, 0, 1]]),
                              seen | {href}, clip)
            elif kind in SHAPES and local["visibility"] == "visible":
                layers = []
                d = shape_path(node, attrs)
                if clip:
                    cubics = parse_path(d, close_open=True)
                    if not cubics:
                        return []
                    seg = transform_cubics(cubics, matrix).round(3).ravel().tolist()
                    return [{"seg": seg, "rule": attrs.get("clip-rule", local["fill-rule"])}]
                # Fill geometry closes open subpaths. An open stroke keeps its endpoints.
                for source, cubics, rule, alpha in (
                    (local["fill"], parse_path(d, close_open=True) if local["fill"] != "none" else [],
                     local["fill-rule"], opacity(local["fill-opacity"])),
                    (local["stroke"], stroke_outline(d, local), "evenodd", opacity(local["stroke-opacity"])),
                ):
                    if not cubics or not alpha or source == "none":
                        continue
                    match = LOCAL_URL.fullmatch(source)
                    if geometry_only:
                        fill, paint_alpha = {"t": "solid", "c": [255, 255, 255]}, 1
                    elif match and match[1] in self.ids:
                        fill, paint_alpha = gradient_descriptor(
                            *self.gradient(match[1]), self.viewbox, cubics, matrix
                        )
                    else:
                        fallback = match[2] or "none" if match else source
                        spec, paint_alpha = color(fallback, local["color"])
                        fill = solid(spec)
                    if fill is not None and paint_alpha:
                        seg = transform_cubics(cubics, matrix).round(3).ravel().tolist()
                        layers.extend(with_opacity(
                            [{"t": "path", "seg": seg, "rule": rule, "fill": fill}], alpha * paint_alpha
                        ))
            else:
                return []

            for effect in ("clip-path", "mask"):
                reference = LOCAL_URL.fullmatch(attrs.get(effect, ""))
                if not reference:
                    continue
                target = self.ids.get(reference[1])
                is_clip = target is not None and tag(target) == "clipPath"
                is_alpha = target is not None and tag(target) == "mask" and properties(target).get("mask-type") == "alpha"
                if target is not None and properties(target).get("clipPathUnits") == "objectBoundingBox":
                    is_clip = False
                if (is_clip or is_alpha) and reference[1] not in seen:
                    shapes = walk(target, local, matrix, seen | {reference[1]}, clip=True)
                    # CoreSVG treats an empty clip definition as a no-op.
                    if shapes or is_alpha:
                        for path in layers:
                            if path.get("t") in ("path", None):
                                path.setdefault("clips", []).append(shapes)
                else:
                    self.warnings.add(f"unmodeled SVG {effect}")
            if attrs.get("filter", "none") != "none":
                self.warnings.add("unmodeled SVG filter")
            if clip:
                return layers
            return with_opacity(layers, opacity(op))

        return walk(self.root, {**INHERITED, "opacity": "1"}, matrix, frozenset())


def stroke_outline(d, props):
    """Approximate a stroke by offsetting a sampled centerline."""
    if props["stroke"] == "none" or not d:
        return []
    half = float(props["stroke-width"].removesuffix("px")) / 2
    if half <= 0:
        return []
    points = []
    groups = []
    last = None
    for p0, p1, p2, p3 in parse_path(d):
        if last is None or math.dist(last, p0) > 1e-8:
            points = [p0]
            groups.append(points)
        t = np.linspace(0, 1, 25)[1:, None] if p0 != p1 or p3 != p2 else np.ones((1, 1))
        s = 1 - t
        points.extend(s**3*p0 + 3*s*s*t*p1 + 3*s*t*t*p2 + t**3*p3)
        last = p3

    outline = []
    for group in groups:
        pts = np.array(group)
        keep = np.r_[True, np.linalg.norm(np.diff(pts, axis=0), axis=1) > 1e-9]
        pts = pts[keep]
        if len(pts) < 2:
            continue
        closed = np.linalg.norm(pts[-1] - pts[0]) < 1e-9
        dirs = np.diff(pts, axis=0)
        dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
        normals = np.column_stack([-dirs[:, 1], dirs[:, 0]])
        if closed:
            pts = pts[:-1]
            before, after = np.roll(normals, 1, axis=0), normals
        else:
            before = np.vstack([normals[0], normals])
            after = np.vstack([normals, normals[-1]])
        offsets = (before + after) * half / np.maximum(
            1 + np.sum(before * after, axis=1, keepdims=True), 0.25
        )
        if not closed and props["stroke-linecap"] == "square":
            pts[0] -= dirs[0] * half
            pts[-1] += dirs[-1] * half
        left, right = pts + offsets, pts - offsets
        if closed:
            polygons = [left, right]
        else:
            ends = [[], []]
            if props["stroke-linecap"] == "round":
                theta = np.linspace(0, math.pi, 25)[1:-1]
                for i, (p, n, tangent) in enumerate(
                    ((pts[-1], normals[-1], dirs[-1]), (pts[0], -normals[0], -dirs[0]))
                ):
                    ends[i] = p + half * (np.cos(theta)[:, None]*n + np.sin(theta)[:, None]*tangent)
            polygons = [np.concatenate([left, np.reshape(ends[0], (-1, 2)), right[::-1],
                                        np.reshape(ends[1], (-1, 2))])]
        for polygon in polygons:
            for p, q in zip(polygon, np.roll(polygon, -1, axis=0)):
                outline.append((p, p, q, q))
    return outline
