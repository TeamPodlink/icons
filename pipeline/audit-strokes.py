"""Find potential strokes in filled outlines or standalone circular paths.

Read-only, in local SVG units. Run after pnpm --filter @podlink/icons
build:static. Requires fontTools, NumPy and SciPy. Check the rendered
artwork before adopting any fit.
"""

import argparse
import json
import math
import xml.etree.ElementTree as ET
from itertools import combinations
from pathlib import Path

import numpy as np
from fontTools.svgLib.path import parse_path
from scipy.optimize import least_squares
from scipy.spatial import cKDTree

ICONS = Path(__file__).resolve().parents[1] / "packages/icons/static/icons"
TOLERANCE = 0.02  # maximum sampled deviation relative to stroke width or circle radius


class Contours:
    """fontTools pen. SVG fills implicitly close even subpaths without Z."""

    def __init__(self):
        self.loops = []

    def moveTo(self, point):
        self.points = [complex(*point)]
        self.lines = []

    def lineTo(self, point):
        end = complex(*point)
        if end != self.points[-1]:
            self.lines.append((self.points[-1], end))
            self.points.append(end)

    def curveTo(self, a, b, end):
        t = np.arange(1, 97) / 96
        u = 1 - t
        self.points.extend(
            u**3 * self.points[-1]
            + 3 * u * u * t * complex(*a)
            + 3 * u * t * t * complex(*b)
            + t**3 * complex(*end)
        )

    def qCurveTo(self, a, end):
        t = np.arange(1, 97) / 96
        self.points.extend(
            (1 - t) ** 2 * self.points[-1] + 2 * (1 - t) * t * complex(*a) + t**2 * complex(*end)
        )

    def closePath(self):
        self.lineTo((self.points[0].real, self.points[0].imag))
        self.loops.append((np.asarray(self.points), self.lines))

    endPath = closePath


def sample(points, count=1024):
    lengths = np.r_[0, np.cumsum(abs(np.diff(points)))]
    return np.interp(np.arange(count) * lengths[-1] / count, lengths, points), lengths[-1]


def area(points):
    return (points[:-1].conj() * points[1:]).imag.sum() / 2


def contains(parent, child):
    # Reject disjoint boxes cheaply before sampling the winding of simple loops.
    for axis in ("real", "imag"):
        a, b = getattr(parent, axis), getattr(child, axis)
        if a.min() > b.min() or a.max() < b.max():
            return False
    a, b = parent[:-1], parent[1:]
    for q in child[:: max(1, len(child) // 16)]:
        crosses = (a.imag > q.imag) != (b.imag > q.imag)
        start, delta = a[crosses], (b - a)[crosses]
        x = start.real + delta.real * (q.imag - start.imag) / delta.imag
        if np.count_nonzero(x > q.real) % 2 == 0:
            return False
    return True


def distances(points, target):
    # Use the adjacent segments, not just the nearest sample. Thin rings
    # otherwise appear to change thickness when the two sample grids drift.
    def xy(z):
        return np.column_stack((z.real, z.imag))

    index = cKDTree(xy(target)).query(xy(points))[1]
    offset = points - target[index]

    def distance(step):
        edge = target[(index + step) % len(target)] - target[index]
        t = (offset * edge.conj()).real / np.maximum(abs(edge) ** 2, 1e-24)
        return abs(offset - np.clip(t, 0, 1) * edge)

    return np.minimum(distance(-1), distance(1))


def number(x):
    return float(f"{x:.7g}")


def point(z):
    return [number(z.real), number(z.imag)]


def circle_fit(loops, tolerance):
    """Fit one disc or stroked circle without splitting compound paths or holes."""
    if len(loops) != 1:
        return None
    points, lines = loops[0]
    # Preserve the source bounds for four-quadrant Béziers such as JioSaavn's.
    x, y = points.real, points.imag
    center = complex(x.min() + x.max(), y.min() + y.max()) / 2
    radius = (np.ptp(x) + np.ptp(y)) / 4
    if radius <= 0:
        return None
    # Endpoints alone would accept a square. Check the interior of straight
    # edges too, including the implicit closing edge of a filled path.
    deviation = np.max(abs(abs(points - center) - radius))
    for start, end in lines:
        t = ((center - start) / (end - start)).real
        if 0 < t < 1:
            deviation = max(deviation, radius - abs(start + t * (end - start) - center))
    if deviation > tolerance * radius:
        return None
    # Reject retraced arcs and repeated laps, including cancelling windings.
    angles = np.unwrap(np.angle(points - center))
    if not math.isclose(abs(angles[-1] - angles[0]), math.tau):
        return None
    if np.sum(abs(np.diff(angles))) > 1.01 * math.tau:
        return None
    return dict(
        kind="circle", contours=[0], center=point(center),
        radius=number(radius), deviation=number(deviation),
    )


def closed_stroke(outer, inner, tolerance):
    a, _ = sample(outer, 2048)
    b, _ = sample(inner, 2048)
    widths = np.r_[distances(a, b), distances(b, a)]
    width = widths.mean()
    error = max(abs(widths - width))
    if width <= 0 or error > tolerance * width:
        return None
    result = {"kind": "closed", "width": number(width), "deviation": number(error)}
    center = (a.mean() + b.mean()) / 2
    radius = (abs(a - center).mean() + abs(b - center).mean()) / 2
    radial = max(
        max(abs(abs(z - center) - r)) for z, r in [(a, radius + width / 2), (b, radius - width / 2)]
    )
    if radial <= tolerance * width:
        result.update(
            kind="ring",
            center=point(center),
            radius=number(radius),
            deviation=number(max(radial, error)),
        )
    return result


def butt_arc(points, lines, width, tolerance):
    # Two straight end faces of a circular band point at the common
    # center. Allow short fillets between each end face and the curves.
    caps = [(a, b) for a, b in lines if abs(abs(b - a) - width) < 0.12 * width]
    if len(caps) < 2:
        return None
    actual, _ = sample(points, 4096)
    surface = abs(area(points))
    for (a, b), (c, d) in combinations(caps, 2):
        start, end = (a + b) / 2, (c + d) / 2
        u, v = (b - a) / abs(b - a), (d - c) / abs(d - c)
        cross = (u.conjugate() * v).imag
        if abs(cross) < 1e-6:  # semicircle
            center = (start + end) / 2
        else:
            center = a + u * ((c - a).conjugate() * v).imag / cross
        radius = (abs(start - center) + abs(end - center)) / 2
        if radius <= width / 2 or abs(abs(start - center) - radius) > 0.02 * width:
            continue
        # Area/perimeter gives a first estimate. Measure the radial separation
        # away from the ends to avoid bias from softened corners.
        radii = abs(actual - center)
        inner = radii[radii < radius - width / 4]
        outer = radii[radii > radius + width / 4]
        if not len(inner) or not len(outer):
            continue
        fitted = np.median(outer) - np.median(inner)
        if abs(fitted - width) > 0.1 * width:
            continue
        angles = np.angle([start - center, end - center])
        for first, last in [angles, angles[::-1]]:
            sweep = (last - first) % (2 * math.pi)
            if abs(fitted * radius * sweep - surface) > 0.05 * surface:
                continue
            t = np.linspace(first, first + sweep, 513)
            unit = np.exp(1j * t)
            band = center + np.r_[(radius + fitted / 2) * unit, (radius - fitted / 2) * unit[::-1]]
            outline, _ = sample(np.r_[band, band[0]], 4096)
            error = max(distances(outline, actual).max(), distances(actual, outline).max())
            if error <= tolerance * fitted:
                return {
                    "kind": "butt-arc",
                    "width": number(fitted),
                    "radius": number(radius),
                    "start": point(center + radius * unit[0]),
                    "end": point(center + radius * unit[-1]),
                    "large": bool(sweep > math.pi),
                    "sweep": True,
                    "deviation": number(error),
                }


def round_error(params, points):
    x, y, angle, half, r, *arc = params
    z = (points - complex(x, y)) * np.exp(-1j * angle)
    if arc:
        nearest = arc[0] * np.exp(1j * np.clip(np.angle(z), -half, half))
    else:
        nearest = np.clip(z.real, -half, half)
    return abs(z - nearest) - r


def open_stroke(points, lines, tolerance):
    z, perimeter = sample(points)
    surface = abs(area(points))
    if surface == 0:
        return None
    # Solve for width from area and perimeter with either cap style.
    if len(lines) >= 2 and perimeter**2 >= 16 * surface:
        width = 4 * surface / (perimeter + math.sqrt(perimeter**2 - 16 * surface))
        arc = butt_arc(points, lines, width, tolerance)
        if arc:
            return arc
    r = 2 * surface / (perimeter + math.sqrt(max(0, perimeter**2 - 4 * math.pi * surface)))
    length = perimeter / 2 - math.pi * r
    if length < 0.35 * r:
        return None
    # Use the long axis as the initial line direction or arc chord.
    axis = np.angle(np.mean((z - z.mean()) ** 2)) / 2
    # A line, then the four possible arc directions along the principal axes.
    trials = [(False, axis)] + [(True, axis + k * math.pi / 2) for k in range(4)]
    for is_arc, angle in trials:
        rotated = z * np.exp(-1j * angle)
        center = complex(
            (rotated.real.min() + rotated.real.max()) / 2, (rotated.imag.min() + rotated.imag.max()) / 2
        ) * np.exp(1j * angle)
        initial = [center.real, center.imag, angle, length / 2, r]
        if is_arc:
            height, chord = np.ptp(rotated.real) - 2 * r, np.ptp(rotated.imag) - 2 * r
            if min(height, chord) <= 0:
                continue
            radius = (chord**2 / 4 + height**2) / (2 * height) if height < chord / 2 else chord / 2
            if radius <= r or length > 2 * math.pi * radius:
                continue
            center += (height / 2 - radius) * np.exp(1j * angle)
            initial = [center.real, center.imag, angle, length / (2 * radius), r, radius]
        if max(abs(round_error(initial, z[::4]))) > 0.32 * r:
            continue
        fit = least_squares(round_error, initial, args=(z,), max_nfev=25).x
        x, y, theta, half, cap, *arc = fit
        error = max(abs(round_error(fit, np.r_[z, points])))
        if half <= 0 or cap <= 0 or error > tolerance * 2 * cap:
            continue
        result = {"kind": "round-line", "width": number(2 * cap), "deviation": number(error)}
        center = complex(x, y)
        if arc:
            if arc[0] <= cap or half >= math.pi:
                continue
            result.update(
                kind="round-arc", radius=number(arc[0]), large=bool(half > math.pi / 2), sweep=True
            )
            start, end = center + arc[0] * np.exp(1j * np.array([theta - half, theta + half]))
        else:
            offset = half * np.exp(1j * theta)
            start, end = center - offset, center + offset
        return dict(result, start=point(start), end=point(end))


def candidates(loops, rule, tolerance):
    areas = [area(p) for p, _ in loops]
    parents = [
        [j for j, (outer, _) in enumerate(loops) if abs(areas[j]) > abs(areas[i]) and contains(outer, p)]
        for i, (p, _) in enumerate(loops)
    ]
    children = [[] for _ in loops]
    for i, ancestors in enumerate(parents):
        if ancestors:
            children[min(ancestors, key=lambda j: abs(areas[j]))].append(i)

    def filled(indices):
        if rule == "evenodd":
            return len(indices) % 2 != 0
        return sum(np.sign(areas[i]) for i in indices) != 0

    for i, (points, lines) in enumerate(loops):
        if areas[i] == 0 or filled(parents[i]):
            continue
        if len(children[i]) == 1:
            j = children[i][0]
            if not filled(parents[j] + [j]):
                match = closed_stroke(points, loops[j][0], tolerance)
                if match:
                    yield dict(contours=[i, j], **match)
        elif not children[i]:
            match = open_stroke(points, lines, tolerance)
            if match:
                yield dict(contours=[i], **match)


def layered_borders(siblings):
    """Find a backing silhouette or a separate outline around a filled sibling."""
    for earlier, later in combinations(siblings, 2):
        i, order, color, old, _ = earlier
        j, new_order, paint, new, rule = later
        if color == paint or len(old) != 1:
            continue
        first = old[0][0]
        if len(new) == 1 and new_order == order + 1:
            # An opaque fill hides half of a stroke painted behind it.
            face = new[0][0]
            if not contains(first, face):
                continue
            outer, inner = first, None
            kind, path, fill = "border-behind", i, j
        elif len(new) == 2:
            # Details can intervene, so the border must retain its own paint order.
            face = first
            outer, inner = sorted((p for p, _ in new), key=lambda p: -abs(area(p)))
            if rule != "evenodd" and area(outer) * area(inner) >= 0:
                continue
            if not contains(outer, face) or not contains(face, inner):
                continue
            kind, path, fill = "border-above", j, i
        else:
            continue
        fit = border_fit(face, outer, inner)
        if fit:
            yield dict(kind=kind, path=path, fillPath=fill, intervening=new_order - order - 1, **fit)


def border_fit(face, outer, inner=None):
    # Measure from each border to the proposed centerline. Measuring
    # from a sharp corner back to its inset would include the diagonal.
    center, _ = sample(face, 2048)
    gaps = distances(sample(outer, 2048)[0], center)
    if inner is not None:
        gaps = np.r_[gaps, distances(sample(inner, 2048)[0], center)]
    # Allow mitered corners. Report the worst gap so a corner outlier
    # cannot look like an exact fit.
    half = np.median(gaps)
    errors = abs(gaps - half)
    p95 = np.percentile(errors, 95)
    if half > 0 and p95 < 0.1 * half and errors.max() < 0.6 * half:
        return {
            "width": number(2 * half),
            "deviation": number(errors.max()),
            "p95Deviation": number(p95),
        }


def border_stacks(siblings, matches):
    """Link consecutive backings and remeasure every stroke on the innermost fill."""
    paths = {i: (color, loops[0][0]) for i, _, color, loops, _ in siblings if len(loops) == 1}
    behind = {m["path"]: m for m in matches if m["kind"] == "border-behind"}
    for start in behind.keys() - {m["fillPath"] for m in behind.values()}:
        indices = []
        base = start
        while base in behind:
            indices.append(base)
            base = behind[base]["fillPath"]
        if len(indices) < 2:
            continue
        fill, face = paths[base]
        strokes = []
        for index in indices:
            paint, outer = paths[index]
            fit = border_fit(face, outer)
            if not fit:
                break
            strokes.append(dict(path=index, paint=paint, **fit))
        else:
            behind[start]["stack"] = {"fillPath": base, "fill": fill, "strokes": strokes}


def audit(svg, *, tolerance=TOLERANCE, circles=False):
    siblings = {}

    def visit(node, inherited, parent=None, order=0):
        name = node.tag.split("}")[-1]
        if name in ("defs", "clipPath", "mask", "symbol", "pattern", "marker"):
            return
        style = {**inherited, **node.attrib}
        for pair in node.get("style", "").split(";"):
            key, sep, value = pair.partition(":")
            if sep:
                style[key.strip()] = value.strip()
        if style.get("display") == "none" or style.get("opacity") == "0":
            return
        if name == "path" and style.get("visibility") != "hidden":
            yield node, style, parent, order
        if len(node):
            inherited_keys = ("fill", "fill-opacity", "fill-rule", "stroke", "stroke-dasharray", "visibility")
            child_style = {key: style[key] for key in inherited_keys if key in style}
            for position, child in enumerate(node):
                yield from visit(child, child_style, node, position)

    for index, (node, style, parent, order) in enumerate(visit(ET.fromstring(svg), {})):
        filled = style.get("fill") != "none" and style.get("fill-opacity") != "0"
        stroked = style.get("stroke", "none") != "none"
        d = node.get("d", "")
        if circles and stroked:
            # Changing a path's start point moves dashes. Closing a gap
            # also changes the caps of an open stroke.
            if style.get("stroke-dasharray", "none") != "none" or not d.rstrip().endswith(("Z", "z")):
                continue
        elif not filled or stroked:
            continue
        pen = Contours()
        parse_path(d, pen)
        if circles:
            if match := circle_fit(pen.loops, tolerance):
                yield dict(path=index, **match)
            continue
        rule = style.get("fill-rule", "nonzero")
        for result in candidates(pen.loops, rule, tolerance):
            yield dict(path=index, **result)
        fill = style.get("fill", "black")
        if (
            not fill.startswith("url(")
            and style.get("opacity", "1") == "1"
            and style.get("fill-opacity", "1") == "1"
            and not any(style.get(key) for key in ("clip-path", "filter", "mask"))
        ):
            group = siblings.setdefault((parent, style.get("transform")), [])
            group.append((index, order, fill, pen.loops, rule))
    for group in siblings.values():
        matches = list(layered_borders(group))
        border_stacks(group, matches)
        yield from matches


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", help="platform ID")
    parser.add_argument("--variant", choices=["flat", "glass", "both"], default="flat")
    parser.add_argument("--circles", action="store_true", help="look for single paths replaceable by a circle")
    parser.add_argument(
        "--max-deviation", type=float, default=TOLERANCE,
        help="maximum error relative to stroke width or --circles radius (default 0.02, excludes layered borders)",
    )
    parser.add_argument("--json", action="store_true", help="include fitted geometry")
    args = parser.parse_args()
    if not 0 <= args.max_deviation <= 1:
        parser.error("--max-deviation must be a fraction from 0 to 1")
    rows = []
    count = 0
    for path in sorted(ICONS.glob("*-square.svg")):
        flat = path.name.endswith("-flat-square.svg")
        variant = "flat" if flat else "glass"
        icon = path.name.removesuffix("-flat-square.svg" if flat else "-square.svg")
        if args.variant not in ("both", variant) or (args.only and args.only != icon):
            continue
        count += 1
        # Preserve the original JSON schema for single-style reports.
        source = {"icon": icon}
        if args.variant == "both":
            source["variant"] = variant
        for row in audit(path.read_text(), tolerance=args.max_deviation, circles=args.circles):
            rows.append({**source, **row})
    if not count:
        parser.error(
            "No matching exports. Check the ID and run pnpm --filter @podlink/icons build:static."
        )
    if args.json:
        print(json.dumps(rows, indent=2))
        return
    for row in rows:
        label = row["icon"] + (" " + row["variant"] if "variant" in row else "")
        if row["kind"] == "circle":
            x, y = row["center"]
            print(
                f"{label:20} path {row['path']:<3} circle ({x:g}, {y:g}) "
                f"radius {row['radius']:g} peak {row['deviation'] / row['radius']:.2%}"
            )
            continue
        location = (
            f"fill {row['fillPath']} (+{row['intervening']})"
            if "fillPath" in row
            else "contours " + ",".join(map(str, row["contours"]))
        )
        print(
            f"{label:20} path {row['path']:<3} {location:17} {row['kind']:14} "
            f"width {row['width']:<10g} peak {row['deviation'] / row['width']:.2%}"
        )
        if stack := row.get("stack"):
            strokes = ", ".join(f"{s['paint']} {s['width']:g}" for s in stack["strokes"])
            print(
                f"  shared fill {stack['fillPath']} ({stack['fill']}), strokes back to front: {strokes}"
            )
    style = "flat and glass" if args.variant == "both" else args.variant
    print(f"{len(rows)} candidates across {count} {style} exports")


if __name__ == "__main__":
    main()
