"""SVG path commands and affine transforms used by the recipe tools."""

import math
import re

import numpy as np


NUM = r"[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?"

def arc_to_cubics(cur, rx, ry, rot, laf, swf, end):
    # SVG endpoint arc -> center parameterization -> cubic segments
    x1, y1 = cur; x2, y2 = end
    if rx == 0 or ry == 0 or (x1 == x2 and y1 == y2):
        return [(cur, cur, end, end)]
    phi = math.radians(rot)
    cp, sp = math.cos(phi), math.sin(phi)
    dx, dy = (x1-x2)/2, (y1-y2)/2
    x1p = cp*dx + sp*dy; y1p = -sp*dx + cp*dy
    rx, ry = abs(rx), abs(ry)
    lam = x1p*x1p/(rx*rx) + y1p*y1p/(ry*ry)
    if lam > 1:
        s = math.sqrt(lam); rx *= s; ry *= s
    num = rx*rx*ry*ry - rx*rx*y1p*y1p - ry*ry*x1p*x1p
    den = rx*rx*y1p*y1p + ry*ry*x1p*x1p
    co = math.sqrt(max(num, 0)/max(den, 1e-12))
    if laf == swf: co = -co
    cxp = co*rx*y1p/ry; cyp = -co*ry*x1p/rx
    cx = cp*cxp - sp*cyp + (x1+x2)/2
    cy = sp*cxp + cp*cyp + (y1+y2)/2
    def ang(ux, uy, vx, vy):
        d = math.hypot(ux, uy)*math.hypot(vx, vy)
        c = max(-1, min(1, (ux*vx + uy*vy)/max(d, 1e-12)))
        s2 = 1 if ux*vy - uy*vx >= 0 else -1
        return s2*math.acos(c)
    th1 = ang(1, 0, (x1p-cxp)/rx, (y1p-cyp)/ry)
    dth = ang((x1p-cxp)/rx, (y1p-cyp)/ry, (-x1p-cxp)/rx, (-y1p-cyp)/ry)
    if not swf and dth > 0: dth -= 2*math.pi
    if swf and dth < 0: dth += 2*math.pi
    nseg = max(1, int(math.ceil(abs(dth)/(math.pi/2))))
    out = []
    for i in range(nseg):
        t0 = th1 + dth*i/nseg; t1 = th1 + dth*(i+1)/nseg
        dt = t1 - t0
        alpha = math.sin(dt)*(math.sqrt(4 + 3*math.tan(dt/2)**2) - 1)/3
        def pt(t):
            return (cx + rx*math.cos(t)*cp - ry*math.sin(t)*sp,
                    cy + rx*math.cos(t)*sp + ry*math.sin(t)*cp)
        def dpt(t):
            return (-rx*math.sin(t)*cp - ry*math.cos(t)*sp,
                    -rx*math.sin(t)*sp + ry*math.cos(t)*cp)
        p0 = pt(t0); p3 = pt(t1); d0 = dpt(t0); d1 = dpt(t1)
        out.append((p0, (p0[0]+alpha*d0[0], p0[1]+alpha*d0[1]),
                    (p3[0]-alpha*d1[0], p3[1]-alpha*d1[1]), p3))
    return out

def parse_path(d, close_open=False):
    toks = re.findall(r"[MmLlHhVvCcSsQqTtAaZz]|" + NUM, d)
    i = 0; cubics = []; cur = (0.0, 0.0); start = cur
    last_c = None; last_q = None
    def num():
        nonlocal i
        v = float(toks[i]); i += 1; return v
    def flag():
        nonlocal i
        token = toks[i]
        if token[0] not in "01":
            raise ValueError(f"invalid SVG arc flag in {token}")
        if len(token) == 1:
            i += 1
        else:
            toks[i] = token[1:]
        return int(token[0])
    def more():
        return i < len(toks) and not re.match(r"[MmLlHhVvCcSsQqTtAaZz]", toks[i])
    def line_to(p):
        nonlocal cur
        if p != cur: cubics.append((cur, cur, p, p))
        cur = p
    while i < len(toks):
        cmd = toks[i]; i += 1
        rel = cmd.islower()
        C = cmd.upper()
        first = True
        while True:
            if C == "Z":
                if cur != start: line_to(start)
                cur = start; last_c = last_q = None
                break
            if not (first or more()): break
            first = False
            if C == "M":
                p = (num(), num())
                if rel: p = (cur[0]+p[0], cur[1]+p[1])
                if close_open:
                    line_to(start)
                cur = p; start = p; last_c = last_q = None
                C = "L"  # subsequent pairs are implicit lineto
                if not more(): break
                continue
            if C == "L":
                p = (num(), num())
                if rel: p = (cur[0]+p[0], cur[1]+p[1])
                line_to(p); last_c = last_q = None
            elif C == "H":
                x = num(); x = cur[0]+x if rel else x
                line_to((x, cur[1])); last_c = last_q = None
            elif C == "V":
                y = num(); y = cur[1]+y if rel else y
                line_to((cur[0], y)); last_c = last_q = None
            elif C == "C":
                c1 = (num(), num()); c2 = (num(), num()); p = (num(), num())
                if rel:
                    c1 = (cur[0]+c1[0], cur[1]+c1[1]); c2 = (cur[0]+c2[0], cur[1]+c2[1]); p = (cur[0]+p[0], cur[1]+p[1])
                cubics.append((cur, c1, c2, p)); last_c = c2; last_q = None; cur = p
            elif C == "S":
                c1 = (2*cur[0]-last_c[0], 2*cur[1]-last_c[1]) if last_c else cur
                c2 = (num(), num()); p = (num(), num())
                if rel:
                    c2 = (cur[0]+c2[0], cur[1]+c2[1]); p = (cur[0]+p[0], cur[1]+p[1])
                cubics.append((cur, c1, c2, p)); last_c = c2; last_q = None; cur = p
            elif C == "Q":
                q = (num(), num()); p = (num(), num())
                if rel:
                    q = (cur[0]+q[0], cur[1]+q[1]); p = (cur[0]+p[0], cur[1]+p[1])
                c1 = (cur[0]+2/3*(q[0]-cur[0]), cur[1]+2/3*(q[1]-cur[1]))
                c2 = (p[0]+2/3*(q[0]-p[0]), p[1]+2/3*(q[1]-p[1]))
                cubics.append((cur, c1, c2, p)); last_q = q; last_c = None; cur = p
            elif C == "T":
                q = (2*cur[0]-last_q[0], 2*cur[1]-last_q[1]) if last_q else cur
                p = (num(), num())
                if rel: p = (cur[0]+p[0], cur[1]+p[1])
                c1 = (cur[0]+2/3*(q[0]-cur[0]), cur[1]+2/3*(q[1]-cur[1]))
                c2 = (p[0]+2/3*(q[0]-p[0]), p[1]+2/3*(q[1]-p[1]))
                cubics.append((cur, c1, c2, p)); last_q = q; last_c = None; cur = p
            elif C == "A":
                rx = num(); ry = num(); rot = num(); laf = flag(); swf = flag()
                p = (num(), num())
                if rel: p = (cur[0]+p[0], cur[1]+p[1])
                cubics.extend(arc_to_cubics(cur, rx, ry, rot, laf, swf, p))
                cur = p; last_c = last_q = None
            else:
                raise ValueError(f"invalid SVG path command {cmd}")
    if close_open:
        line_to(start)
    return cubics

def parse_transform(t):
    M = np.eye(3)
    for name, args in re.findall(r"(\w+)\(([^)]*)\)", t or ""):
        v = [float(x) for x in re.findall(NUM, args)]
        if name == "matrix":
            A = np.array([[v[0], v[2], v[4]], [v[1], v[3], v[5]], [0, 0, 1]])
        elif name == "translate":
            A = np.eye(3); A[0, 2] = v[0]; A[1, 2] = v[1] if len(v) > 1 else 0
        elif name == "scale":
            A = np.eye(3); A[0, 0] = v[0]; A[1, 1] = v[1] if len(v) > 1 else v[0]
        elif name == "rotate":
            angle = math.radians(v[0])
            c, s = math.cos(angle), math.sin(angle)
            A = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
            if len(v) == 3:
                center = np.array(v[1:])
                A[:2, 2] = center - A[:2, :2] @ center
        elif name in ("skewX", "skewY"):
            A = np.eye(3)
            A[(0, 1) if name == "skewX" else (1, 0)] = math.tan(math.radians(v[0]))
        else:
            A = np.eye(3)
        M = M @ A
    return M
