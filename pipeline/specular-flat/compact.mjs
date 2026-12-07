#!/usr/bin/env node
// Specular-rim path compactor.
//
// The rim paths come out of CanvasKit PathOps as long runs of absolute
// three-decimal quadratics. compactPath() refits each subpath with the fewest
// lines / circular arcs / quadratics / cubics (dynamic programming over the
// original segment joints, never across a corner) that stay within `tol`
// (two-sided max deviation on dense samples of the original) and within
// `bias` mean signed offset, then writes them with relative commands,
// shorthands and minimal numbers, verifying every piece again after
// rounding. Winding direction, subpath starts and closure are preserved; only
// near-zero-area slivers are dropped.
//
// The defaults (tol 0.001, bias 0.00005, 3 decimals) were chosen by rendering:
// the audit's central RMSE against the glass reference reacts to rim edges
// moving by a thousandth of a unit, and 2 decimals moves them too far.
//
//   node pipeline/specular-flat/compact.mjs <in.svg> [--out <out.svg>] [--tol <units>] [--bias <units>] [--prec <decimals>]
//
// Only the `d` of <path> elements that are direct children of a
// <g id="…-specular-<n>"> group is rewritten; every other byte is untouched.
// Without --out it is a dry run that prints byte counts.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const DEFAULT_TOL = 0.001;
export const DEFAULT_PREC = 3;
export const DEFAULT_BIAS = 0.00005; // max mean signed offset per fitted piece (units)
const CORNER_COS = Math.cos((10 * Math.PI) / 180); // tangent break > 10° is a corner
const SLIVER_AREA = 1e-5;
const STEP = 0.01; // sampling pitch (units) for the original and candidates

// ───────────────────────── parsing ─────────────────────────

const NUM_RE = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const ARGC = { M: 2, L: 2, H: 1, V: 1, Q: 4, T: 2, C: 6, S: 4, A: 7, Z: 0 };

// → [{ segs: [{ t: "L"|"Q"|"C", p: [x0,y0,…,x1,y1] }], closed }]
// Arcs are converted to cubics (≤ 45° pieces) so everything downstream sees L/Q/C.
export function parsePath(d) {
  const subs = [];
  let i = 0;
  const n = d.length;
  const isSep = (c) => c === " " || c === "," || c === "\n" || c === "\t" || c === "\r" || c === "\f";
  const skip = () => { while (i < n && isSep(d[i])) i++; };
  const num = () => {
    skip();
    NUM_RE.lastIndex = i;
    const m = NUM_RE.exec(d);
    if (!m) throw new Error(`path: number expected at ${i}: "${d.slice(i, i + 12)}"`);
    i = NUM_RE.lastIndex;
    return +m[0];
  };
  const flag = () => {
    skip();
    const c = d[i];
    if (c !== "0" && c !== "1") throw new Error(`path: flag expected at ${i}`);
    i++;
    return c === "1";
  };
  let x = 0, y = 0, sx = 0, sy = 0;
  let cur = null;
  let cmd = "";
  let lastQ = null, lastC = null; // reflection sources for T / S
  const ensure = () => {
    if (!cur) { cur = { segs: [], closed: false }; subs.push(cur); sx = x; sy = y; }
  };
  const push = (t, p) => { ensure(); cur.segs.push({ t, p }); };
  for (;;) {
    skip();
    if (i >= n) break;
    const ch = d[i];
    if (/[A-Za-z]/.test(ch)) {
      cmd = ch;
      i++;
      if (!(cmd.toUpperCase() in ARGC)) throw new Error(`path: unknown command ${cmd}`);
    } else if (!cmd) throw new Error(`path: command expected at ${i}`);
    else if (cmd === "z" || cmd === "Z") throw new Error(`path: stray number after z at ${i}`);
    const U = cmd.toUpperCase();
    const rel = cmd !== U;
    const ox = rel ? x : 0, oy = rel ? y : 0;
    let q = null, c = null;
    switch (U) {
      case "M": {
        x = ox + num(); y = oy + num();
        cur = { segs: [], closed: false }; subs.push(cur); sx = x; sy = y;
        cmd = rel ? "l" : "L";
        break;
      }
      case "L": { const nx = ox + num(), ny = oy + num(); push("L", [x, y, nx, ny]); x = nx; y = ny; break; }
      case "H": { const nx = ox + num(); push("L", [x, y, nx, y]); x = nx; break; }
      case "V": { const ny = (rel ? y : 0) + num(); push("L", [x, y, x, ny]); y = ny; break; }
      case "Q": case "T": {
        let cx, cy;
        if (U === "Q") { cx = ox + num(); cy = oy + num(); }
        else if (lastQ) { cx = 2 * x - lastQ[0]; cy = 2 * y - lastQ[1]; } else { cx = x; cy = y; }
        const nx = ox + num(), ny = oy + num();
        push("Q", [x, y, cx, cy, nx, ny]); q = [cx, cy]; x = nx; y = ny;
        break;
      }
      case "C": case "S": {
        let c1x, c1y;
        if (U === "C") { c1x = ox + num(); c1y = oy + num(); }
        else if (lastC) { c1x = 2 * x - lastC[0]; c1y = 2 * y - lastC[1]; } else { c1x = x; c1y = y; }
        const c2x = ox + num(), c2y = oy + num(), nx = ox + num(), ny = oy + num();
        push("C", [x, y, c1x, c1y, c2x, c2y, nx, ny]); c = [c2x, c2y]; x = nx; y = ny;
        break;
      }
      case "A": {
        const rx = num(), ry = num(), rot = num(), la = flag(), sw = flag();
        const nx = ox + num(), ny = oy + num();
        for (const p of arcToCubics(x, y, rx, ry, rot, la, sw, nx, ny)) push("C", p);
        x = nx; y = ny;
        break;
      }
      case "Z": {
        if (cur) cur.closed = true;
        cur = null; x = sx; y = sy;
        break;
      }
    }
    lastQ = q; lastC = c;
  }
  return subs.filter((s) => s.segs.length || s.closed);
}

// SVG F.6.5/F.6.6 endpoint → centre conversion (with radius correction), split
// into ≤ 45° cubic pieces (max radial error ≈ 4e-6·r).
export function arcToCubics(x0, y0, rx, ry, rotDeg, large, sweep, x1, y1) {
  if (x0 === x1 && y0 === y1) return [];
  rx = Math.abs(rx); ry = Math.abs(ry);
  if (!rx || !ry) return [[x0, y0, x0, y0, x1, y1, x1, y1]];
  const phi = (rotDeg * Math.PI) / 180, cp = Math.cos(phi), sp = Math.sin(phi);
  const dx = (x0 - x1) / 2, dy = (y0 - y1) / 2;
  const x1p = cp * dx + sp * dy, y1p = -sp * dx + cp * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { const s = Math.sqrt(lam); rx *= s; ry *= s; }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p;
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) co = -co;
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = cp * cxp - sp * cyp + (x0 + x1) / 2, cy = sp * cxp + cp * cyp + (y0 + y1) / 2;
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  else if (sweep && dt < 0) dt += 2 * Math.PI;
  const k = Math.max(1, Math.ceil(Math.abs(dt) / (Math.PI / 4) - 1e-9));
  const h = dt / k, a = (4 / 3) * Math.tan(h / 4);
  const pt = (t) => { const ex = rx * Math.cos(t), ey = ry * Math.sin(t); return [cp * ex - sp * ey + cx, sp * ex + cp * ey + cy]; };
  const dr = (t) => { const ex = -rx * Math.sin(t), ey = ry * Math.cos(t); return [cp * ex - sp * ey, sp * ex + cp * ey]; };
  const out = [];
  let [px, py] = [x0, y0];
  for (let s = 0; s < k; s++) {
    const ta = t1 + s * h, tb = ta + h;
    const [ax, ay] = dr(ta), [bx, by] = dr(tb);
    const [ex, ey] = s === k - 1 ? [x1, y1] : pt(tb);
    out.push([px, py, px + a * ax, py + a * ay, ex - a * bx, ey - a * by, ex, ey]);
    px = ex; py = ey;
  }
  return out;
}

// ───────────────────────── geometry ─────────────────────────

function evalSeg(s, t, out = [0, 0]) {
  const p = s.p, u = 1 - t;
  if (s.t === "L") { out[0] = u * p[0] + t * p[2]; out[1] = u * p[1] + t * p[3]; }
  else if (s.t === "Q") { const a = u * u, b = 2 * u * t, c = t * t; out[0] = a * p[0] + b * p[2] + c * p[4]; out[1] = a * p[1] + b * p[3] + c * p[5]; }
  else { const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t; out[0] = a * p[0] + b * p[2] + c * p[4] + e * p[6]; out[1] = a * p[1] + b * p[3] + c * p[5] + e * p[7]; }
  return out;
}
const segEnd = (s) => [s.p[s.p.length - 2], s.p[s.p.length - 1]];
const polyLen = (p) => { let L = 0; for (let k = 2; k < p.length; k += 2) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); return L; };
function unit(x, y) { const l = Math.hypot(x, y); return l < 1e-12 ? null : [x / l, y / l]; }
// Unit tangent leaving the start (end = false) or arriving at the end (end = true).
function tangent(s, end) {
  const p = s.p, m = p.length;
  if (!end) { for (let k = 2; k < m; k += 2) { const u = unit(p[k] - p[0], p[k + 1] - p[1]); if (u) return u; } }
  else { for (let k = m - 4; k >= 0; k -= 2) { const u = unit(p[m - 2] - p[k], p[m - 1] - p[k + 1]); if (u) return u; } }
  return [1, 0];
}
const ASTEP = Math.PI / 48; // max turning per sample (tiny radii need it)
// Total turning of the control polygon (≥ the curve's).
function turning(p) {
  let T = 0;
  for (let k = 4; k < p.length; k += 2) {
    const ax = p[k - 2] - p[k - 4], ay = p[k - 1] - p[k - 3], bx = p[k] - p[k - 2], by = p[k + 1] - p[k - 1];
    if ((ax || ay) && (bx || by)) T += Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
  }
  return T;
}
// Samples of a segment at ~STEP pitch and ≤ ASTEP turning: t ∈ [0, 1) (end excluded).
function sampleSeg(s, into) {
  const nS = s.t === "L" ? 1 : Math.max(4, Math.ceil(polyLen(s.p) / STEP), Math.ceil(turning(s.p) / ASTEP));
  const o = [0, 0];
  for (let k = 0; k < nS; k++) { evalSeg(s, k / nS, o); into.push(o[0], o[1]); }
}
const sampleSegs = (segs) => { const a = []; for (const s of segs) sampleSeg(s, a); const e = segEnd(segs[segs.length - 1]); a.push(e[0], e[1]); return a; };

function d2seg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
  let t = l2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = ax + t * vx - px, dy = ay + t * vy - py;
  return dx * dx + dy * dy;
}
// Does every point of `pts` lie within sqrt(tol2) of polyline `poly`? Scans
// outward from the proportional position, stopping at the first close segment.
function within(pts, poly, tol2) {
  const N = pts.length / 2, M = poly.length / 2 - 1;
  if (M < 1) { for (let k = 0; k < pts.length; k += 2) if ((pts[k] - poly[0]) ** 2 + (pts[k + 1] - poly[1]) ** 2 > tol2) return false; return true; }
  for (let k = 0; k < N; k++) {
    const px = pts[2 * k], py = pts[2 * k + 1];
    const h = Math.min(M - 1, Math.round((k / Math.max(1, N - 1)) * (M - 1)));
    let ok = false;
    for (let r = 0; r <= M && !ok; r++) {
      const a = h + r, b = h - r - 1;
      if (a < M && d2seg(px, py, poly[2 * a], poly[2 * a + 1], poly[2 * a + 2], poly[2 * a + 3]) <= tol2) ok = true;
      else if (b >= 0 && d2seg(px, py, poly[2 * b], poly[2 * b + 1], poly[2 * b + 2], poly[2 * b + 3]) <= tol2) ok = true;
      if (a >= M && b < 0) break;
    }
    if (!ok) return false;
  }
  return true;
}
// Exact one-sided max distance (for reporting).
function maxDist(pts, poly) {
  let worst = 0;
  const M = poly.length / 2 - 1;
  for (let k = 0; k < pts.length; k += 2) {
    let best = Infinity;
    if (M < 1) best = (pts[k] - poly[0]) ** 2 + (pts[k + 1] - poly[1]) ** 2;
    for (let s = 0; s < M; s++) { const v = d2seg(pts[k], pts[k + 1], poly[2 * s], poly[2 * s + 1], poly[2 * s + 2], poly[2 * s + 3]); if (v < best) best = v; }
    if (best > worst) worst = best;
  }
  return Math.sqrt(worst);
}
// Mean signed offset between two curves sharing endpoints: |area of the
// polygon original(A→B) + candidate(B→A)| / original length. Max-deviation
// alone lets a fit sit consistently on one side of a 0.06-unit band, which
// shifts the band's coverage (and mean colour) by a few percent.
let BIAS = Infinity;
function biasOK(pts, cand, lim = BIAS) {
  if (!(lim < Infinity)) return true;
  return Math.abs(signedGap(pts, cand)) <= lim * polyLen(pts);
}
function signedGap(pts, cand) {
  let A = 0;
  const n = pts.length, m = cand.length;
  const X = (k) => (k < n ? pts[k] : cand[m - 2 - (k - n)]), Y = (k) => (k < n ? pts[k + 1] : cand[m - 1 - (k - n)]);
  const T = n + m;
  for (let k = 0; k < T; k += 2) { const j = (k + 2) % T; A += X(k) * Y(j) - X(j) * Y(k); }
  return A / 2;
}
export const hausdorff = (a, b) => Math.max(maxDist(a, b), maxDist(b, a));
// Dense samples of every subpath (closed ones end back at their start).
export function samplePath(d) {
  return parsePath(d).filter((s) => s.segs.length).map((s) => {
    const a = sampleSegs(s.segs);
    if (s.closed) a.push(a[0], a[1]);
    return a;
  });
}
export const pathArea = (d) => samplePath(d).reduce((A, s) => A + signedArea(s), 0);
function signedArea(pts) { let A = 0; const n = pts.length; for (let k = 0; k < n; k += 2) { const j = (k + 2) % n; A += pts[k] * pts[j + 1] - pts[j] * pts[k + 1]; } return A / 2; }

// ───────────────────────── fitting ─────────────────────────

// Prepared subpath: nodes P[0..n], tangents, dense samples with node indices.
function prepare(sub, prec) {
  let segs = sub.segs.filter((s) => {
    let ext = 0;
    for (let k = 2; k < s.p.length; k += 2) ext = Math.max(ext, Math.hypot(s.p[k] - s.p[0], s.p[k + 1] - s.p[1]));
    return ext > 1e-4;
  });
  if (!segs.length) return null;
  // Re-chain (dropped degenerate segments leave sub-1e-4 gaps).
  segs = segs.map((s, k) => {
    if (!k) return s;
    const [ex, ey] = segEnd(segs[k - 1]);
    const p = s.p.slice(); p[0] = ex; p[1] = ey;
    return { t: s.t, p };
  });
  const x0 = segs[0].p[0], y0 = segs[0].p[1];
  if (sub.closed) {
    const [ex, ey] = segEnd(segs[segs.length - 1]);
    if (Math.hypot(ex - x0, ey - y0) > 1e-4) segs.push({ t: "L", p: [ex, ey, x0, y0] });
    else { const l = segs[segs.length - 1]; l.p = l.p.slice(); l.p[l.p.length - 2] = x0; l.p[l.p.length - 1] = y0; }
  }
  const n = segs.length;
  // Nodes sit on the output grid, so every fit is judged with the endpoints
  // that will actually be written (matters when re-compacting arcs, whose
  // internal joints are off-grid).
  const sc = 10 ** prec, snap = (x, y) => [Math.round(x * sc) / sc, Math.round(y * sc) / sc];
  const P = [], tin = [], tout = [], idx = [], S = [];
  for (let k = 0; k < n; k++) {
    P.push(snap(segs[k].p[0], segs[k].p[1]));
    idx.push(S.length / 2);
    sampleSeg(segs[k], S);
    tout.push(tangent(segs[k], false));
    tin.push(k ? tangent(segs[k - 1], true) : sub.closed ? tangent(segs[n - 1], true) : null);
  }
  P.push(snap(...segEnd(segs[n - 1])));
  idx.push(S.length / 2);
  S.push(P[n][0], P[n][1]);
  tin.push(tangent(segs[n - 1], true));
  const corner = P.map((_, k) => k === 0 || k === n || tin[k][0] * tout[k][0] + tin[k][1] * tout[k][1] < CORNER_COS);
  return { segs, n, P, tin, tout, idx, S, corner, closed: sub.closed };
}

const span = (sp, i, j) => sp.S.slice(2 * sp.idx[i], 2 * sp.idx[j] + 2);

function fitLine(pts, A, B, tol2) {
  for (let k = 2; k < pts.length - 2; k += 2) if (d2seg(pts[k], pts[k + 1], A[0], A[1], B[0], B[1]) > tol2) return null;
  if (!biasOK(pts, [A[0], A[1], B[0], B[1]])) return null;
  return { t: "L", p: [A[0], A[1], B[0], B[1]] };
}

// Circular arc through A and B with its centre on the chord bisector: least
// squares on the radial residual, then slid to zero net area. A one-sided
// check (original → arc) suffices: the arc is monotone in angle, so a
// continuous original that stays within tol of it also covers it.
function fitArc(pts, A, B, tol, prec = DEFAULT_PREC) {
  const N = pts.length / 2;
  if (N < 3) return null;
  const hx = (B[0] - A[0]) / 2, hy = (B[1] - A[1]) / 2, h = Math.hypot(hx, hy);
  if (h < 1e-5) return null;
  const mx = A[0] + hx, my = A[1] + hy, nx = -hy / h, ny = hx / h;
  const mid = N >> 1, Mx = pts[2 * mid], My = pts[2 * mid + 1];
  const den = 2 * ((mx - Mx) * nx + (my - My) * ny);
  if (Math.abs(den) < 1e-12) return null;
  let t = (h * h - ((mx - Mx) ** 2 + (my - My) ** 2)) / den;
  for (let it = 0; it < 8; it++) {
    const cx = mx + t * nx, cy = my + t * ny, r = Math.hypot(h, t);
    let g = 0, H = 0;
    for (let k = 2; k < pts.length - 2; k += 2) {
      const dx = pts[k] - cx, dy = pts[k + 1] - cy, dd = Math.hypot(dx, dy) || 1e-12;
      const f = dd - r, df = -(dx * nx + dy * ny) / dd - t / r;
      g += f * df; H += df * df;
    }
    if (H < 1e-18) break;
    const step = g / H;
    t -= step;
    if (Math.abs(step) < 1e-10) break;
  }
  const TAU = 2 * Math.PI, nrm = (a) => ((a % TAU) + TAU) % TAU;
  const geo = (t) => {
    const cx = mx + t * nx, cy = my + t * ny, r = Math.hypot(h, t);
    const aA = Math.atan2(A[1] - cy, A[0] - cx), aB = Math.atan2(B[1] - cy, B[0] - cx), aM = Math.atan2(My - cy, Mx - cx);
    const dB = nrm(aB - aA), dM = nrm(aM - aA), sweep = dM < dB;
    return { cx, cy, r, aA, sweep, delta: sweep ? dB : TAU - dB };
  };
  const arcPts = (g) => {
    const M = Math.max(2, Math.ceil((g.delta * g.r) / STEP), Math.ceil(g.delta / ASTEP)), c = [];
    for (let k = 0; k <= M; k++) { const a = g.aA + ((g.sweep ? 1 : -1) * (g.delta * k)) / M; c.push(g.cx + g.r * Math.cos(a), g.cy + g.r * Math.sin(a)); }
    c[0] = A[0]; c[1] = A[1]; c[2 * M] = B[0]; c[2 * M + 1] = B[1];
    return c;
  };
  if (!(Math.hypot(h, t) < 100)) return null;
  // Slide the centre so the arc encloses the same area as the original (no
  // net band thickening/thinning); least squares alone leaves a bias.
  if (BIAS < Infinity) {
    // the secant can run off to a flat arc of unbounded radius: stop there
    const f = (tt) => (Math.hypot(h, tt) < 100 ? signedGap(pts, arcPts(geo(tt))) : NaN);
    let t0 = t, f0 = f(t0), t1 = t + 1e-3 * (h + Math.abs(t)), f1 = f(t1);
    for (let it = 0; it < 8 && Number.isFinite(f1) && Math.abs(f1) > 1e-9 && f1 !== f0; it++) { const t2 = t1 - (f1 * (t1 - t0)) / (f1 - f0); t0 = t1; f0 = f1; t1 = t2; f1 = f(t1); }
    if (Number.isFinite(t1) && Number.isFinite(f1) && Math.abs(f1) < Math.abs(f(t))) t = t1;
  }
  // Judge the arc as it will be written: radius rounded to prec+1 decimals
  // (near a semicircle the area-matching radius can be unrepresentable).
  {
    const g = 10 ** (prec + 1), rq = Math.max(Math.round(Math.hypot(h, t) * g) / g, h);
    t = Math.sign(t || 1) * Math.sqrt(Math.max(0, rq * rq - h * h));
  }
  const g = geo(t);
  const { cx, cy, r, aA, sweep, delta } = g;
  if (!(r < 100) || delta > TAU - 0.2) return null;
  for (let k = 0; k < pts.length; k += 2) {
    const px = pts[k], py = pts[k + 1];
    const a = Math.atan2(py - cy, px - cx), da = sweep ? nrm(a - aA) : nrm(aA - a);
    let e;
    if (da <= delta) e = Math.abs(Math.hypot(px - cx, py - cy) - r);
    else e = Math.sqrt(Math.min((px - A[0]) ** 2 + (py - A[1]) ** 2, (px - B[0]) ** 2 + (py - B[1]) ** 2));
    if (e > tol) return null;
  }
  if (BIAS < Infinity && !biasOK(pts, arcPts(g))) return null;
  return { t: "A", r, large: delta > Math.PI, sweep, A, B };
}

// Two-sided check of a candidate Bézier against original samples.
function bezierOK(seg, pts, tol2, bias = BIAS) {
  const cand = sampleSegs([seg]);
  return within(pts, cand, tol2) && within(cand, pts, tol2) && biasOK(pts, cand, bias);
}

function fitQuad(pts, A, B, t0, t1, tol2) {
  // A + s·t0 = B − u·t1
  const det = t0[0] * -t1[1] + t1[0] * t0[1];
  if (Math.abs(det) < 1e-9) return null;
  const bx = B[0] - A[0], by = B[1] - A[1];
  const s = (bx * -t1[1] + t1[0] * by) / det, u = (t0[0] * by - t0[1] * bx) / det;
  if (!(s > 0 && u > 0)) return null;
  const seg = { t: "Q", p: [A[0], A[1], A[0] + s * t0[0], A[1] + s * t0[1], B[0], B[1]] };
  return bezierOK(seg, pts, tol2) ? seg : null;
}

// Schneider least-squares cubic with fixed unit end tangents t0 (out of A) and
// t1 (into B), chord-length parameters refined by Newton steps.
function fitCubic(pts, A, B, t0, t1, tol2) {
  const N = pts.length / 2;
  const u = new Float64Array(N);
  for (let k = 1; k < N; k++) u[k] = u[k - 1] + Math.hypot(pts[2 * k] - pts[2 * k - 2], pts[2 * k + 1] - pts[2 * k - 1]);
  const L = u[N - 1];
  if (L < 1e-9) return null;
  for (let k = 0; k < N; k++) u[k] /= L;
  const chord = Math.hypot(B[0] - A[0], B[1] - A[1]);
  let seg = null;
  for (let iter = 0; iter < 4; iter++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let k = 0; k < N; k++) {
      const t = u[k], v = 1 - t, b0 = v * v * v, b1 = 3 * v * v * t, b2 = 3 * v * t * t, b3 = t * t * t;
      const a1x = t0[0] * b1, a1y = t0[1] * b1, a2x = -t1[0] * b2, a2y = -t1[1] * b2;
      c00 += a1x * a1x + a1y * a1y; c01 += a1x * a2x + a1y * a2y; c11 += a2x * a2x + a2y * a2y;
      const rx = pts[2 * k] - (A[0] * (b0 + b1) + B[0] * (b2 + b3)), ry = pts[2 * k + 1] - (A[1] * (b0 + b1) + B[1] * (b2 + b3));
      x0 += a1x * rx + a1y * ry; x1 += a2x * rx + a2y * ry;
    }
    const det = c00 * c11 - c01 * c01;
    let al1 = det ? (x0 * c11 - x1 * c01) / det : 0, al2 = det ? (c00 * x1 - c01 * x0) / det : 0;
    const eps = 1e-6 * chord;
    if (!(al1 > eps && al2 > eps) || al1 > 3 * L || al2 > 3 * L) al1 = al2 = chord / 3;
    seg = { t: "C", p: [A[0], A[1], A[0] + al1 * t0[0], A[1] + al1 * t0[1], B[0] - al2 * t1[0], B[1] - al2 * t1[1], B[0], B[1]] };
    if (iter === 3) break;
    // Newton reparameterisation
    const p = seg.p;
    for (let k = 1; k < N - 1; k++) {
      const t = u[k], v = 1 - t;
      const bx = v * v * v * p[0] + 3 * v * v * t * p[2] + 3 * v * t * t * p[4] + t * t * t * p[6];
      const by = v * v * v * p[1] + 3 * v * v * t * p[3] + 3 * v * t * t * p[5] + t * t * t * p[7];
      const d1x = 3 * (v * v * (p[2] - p[0]) + 2 * v * t * (p[4] - p[2]) + t * t * (p[6] - p[4]));
      const d1y = 3 * (v * v * (p[3] - p[1]) + 2 * v * t * (p[5] - p[3]) + t * t * (p[7] - p[5]));
      const d2x = 6 * (v * (p[4] - 2 * p[2] + p[0]) + t * (p[6] - 2 * p[4] + p[2]));
      const d2y = 6 * (v * (p[5] - 2 * p[3] + p[1]) + t * (p[7] - 2 * p[5] + p[3]));
      const ex = bx - pts[2 * k], ey = by - pts[2 * k + 1];
      const den = d1x * d1x + d1y * d1y + ex * d2x + ey * d2y;
      if (Math.abs(den) > 1e-12) u[k] = Math.min(1, Math.max(0, t - (ex * d1x + ey * d1y) / den));
    }
  }
  return bezierOK(seg, pts, tol2) ? seg : null;
}

// ───────────────────────── encoding ─────────────────────────

// Integer grid value v (units·10^prec) → minimal decimal string.
function fmtQ(v, prec) {
  if (v === 0) return "0";
  const neg = v < 0;
  let s = String(Math.abs(v));
  if (prec > 0) {
    s = s.padStart(prec + 1, "0");
    let ip = s.slice(0, s.length - prec), fp = s.slice(s.length - prec).replace(/0+$/, "");
    if (ip === "0") ip = "";
    s = fp ? `${ip}.${fp}` : ip;
  }
  return (neg ? "-" : "") + s;
}

// Token stream writer: tokens are ["cmd", letter] | ["num", str] | ["flag", "0"|"1"].
class Writer {
  constructor() { this.out = ""; this.prev = null; this.cmd = ""; }
  render(cmd, toks, state = this) {
    let s = "", prev = state.prev;
    if (cmd !== state.cmd || cmd === "z") { s += cmd === "z" ? "z" : cmd; prev = ["cmd"]; }
    for (const t of toks) {
      if (prev && prev[0] === "num") {
        if (t[0] === "flag") s += " ";
        else if (t[1][0] === "-") { /* sign separates */ }
        else if (t[1][0] === "." && /[.eE]/.test(prev[1])) { /* dot separates */ }
        else s += " ";
      }
      s += t[1];
      prev = t;
    }
    return { s, prev };
  }
  emit(cmd, toks) {
    const { s, prev } = this.render(cmd, toks);
    this.out += s;
    this.prev = prev;
    // After m/M further coordinate pairs are implicit l/L.
    this.cmd = cmd === "m" ? "l" : cmd === "M" ? "L" : cmd === "z" ? "" : cmd;
    if (cmd === "z") this.prev = ["cmd"];
  }
  cost(cmd, toks) { return this.render(cmd, toks).s.length; }
}

// ───────────────────────── driver ─────────────────────────

const estBytes = (prec) => (v) => fmtQ(Math.round(v * 10 ** prec), prec).length + 1;

function candidates(sp, i, j, tol, prec) {
  const pts = span(sp, i, j), A = sp.P[i], B = sp.P[j];
  const tol2 = tol * tol, est = estBytes(prec);
  const rel = (x, y) => est(x - A[0]) + est(y - A[1]);
  const out = [];
  const L = fitLine(pts, A, B, tol2);
  if (L) { out.push({ ...L, cost: 1 + rel(B[0], B[1]) - (Math.abs(B[0] - A[0]) < 0.5 / 10 ** prec || Math.abs(B[1] - A[1]) < 0.5 / 10 ** prec ? 2 : 0) }); return out; }
  const arc = fitArc(pts, A, B, tol, prec);
  if (arc) out.push({ ...arc, cost: 6 + 2 * est(arc.r) + rel(B[0], B[1]) });
  const t0 = sp.tout[i], t1 = sp.tin[j];
  const q = fitQuad(pts, A, B, t0, t1, tol2);
  if (q) out.push({ ...q, cost: 1 + rel(q.p[2], q.p[3]) + rel(B[0], B[1]) });
  if (!q) {
    const c = fitCubic(pts, A, B, t0, t1, tol2);
    if (c) out.push({ ...c, cost: 1 + rel(c.p[2], c.p[3]) + rel(c.p[4], c.p[5]) + rel(B[0], B[1]) });
  }
  return out;
}

function planSubpath(sp, tol, prec) {
  const { n } = sp;
  const best = new Array(n + 1).fill(Infinity), from = new Array(n + 1), pick = new Array(n + 1);
  best[0] = 0;
  const est = estBytes(prec);
  for (let i = 0; i < n; i++) {
    if (best[i] === Infinity) continue;
    let fails = 0;
    for (let j = i + 1; j <= n; j++) {
      if (j > i + 1 && sp.corner[j - 1]) break;
      let cands = candidates(sp, i, j, tol, prec);
      if (j === i + 1 && !cands.length) {
        // The original segment always qualifies.
        const s = sp.segs[i], p = s.p;
        let c = 1;
        for (let k = 2; k < p.length; k += 2) c += est(p[k] - p[0]) + est(p[k + 1] - p[1]);
        cands = [{ t: s.t, p, cost: c }];
      }
      if (!cands.length) { if (++fails >= 3) break; continue; }
      fails = 0;
      const c = cands.reduce((a, b) => (b.cost < a.cost ? b : a));
      if (best[i] + c.cost < best[j]) { best[j] = best[i] + c.cost; from[j] = i; pick[j] = c; }
    }
  }
  const pieces = [];
  for (let j = n; j > 0; j = from[j]) pieces.push({ i: from[j], j, ...pick[j] });
  return pieces.reverse();
}

// Encode one subpath's pieces into the writer. `cur` / `start` are integer
// grid positions; returns verification data.
function encodeSubpath(w, sp, pieces, tol, prec, state) {
  const sc = 10 ** prec, Q = (v) => Math.round(v * sc);
  const slack = 0.75 / sc;
  const lim2 = (tol + slack) ** 2;
  const start = [Q(sp.P[0][0]), Q(sp.P[0][1])];
  // moveto: absolute or relative to the previous subpath start
  {
    const abs = [["num", fmtQ(start[0], prec)], ["num", fmtQ(start[1], prec)]];
    if (!state.first) {
      const rel = [["num", fmtQ(start[0] - state.cur[0], prec)], ["num", fmtQ(start[1] - state.cur[1], prec)]];
      if (w.cost("m", rel) <= w.cost("M", abs)) w.emit("m", rel); else w.emit("M", abs);
    } else w.emit("M", abs);
    state.first = false;
  }
  let cur = start.slice();
  let lastQ = null, lastC = null; // previous control (grid ints) for t / s
  const real = (g) => [g[0] / sc, g[1] / sc];
  const biasLim = BIAS + 0.05 / sc;
  const ok = (seg, i, j) => bezierOK(seg, span(sp, i, j), lim2, biasLim);
  const emitBest = (opts) => {
    let bestO = null, bestC = Infinity;
    for (const [cmd, toks] of opts) { const c = w.cost(cmd, toks); if (c < bestC) { bestC = c; bestO = [cmd, toks]; } }
    w.emit(bestO[0], bestO[1]);
  };
  const pair = (g, rel) => [["num", fmtQ(rel ? g[0] - cur[0] : g[0], prec)], ["num", fmtQ(rel ? g[1] - cur[1] : g[1], prec)]];
  const emitOriginal = (i, j) => { for (let k = i; k < j; k++) emitSeg(sp.segs[k], k, k + 1, true); };
  // A piece that no longer verifies after quantisation: try a quantised
  // cubic over the same span, else split it in half, else the originals.
  const emitFallback = (i, j) => {
    state.fallbacks++;
    if (j - i === 1) return emitOriginal(i, j);
    const [ax, ay] = real(cur), E = [Q(sp.P[j][0]) / sc, Q(sp.P[j][1]) / sc];
    const c = fitCubic(span(sp, i, j), [ax, ay], E, sp.tout[i], sp.tin[j], tol * tol);
    if (c) {
      const qp = c.p.map((v, k) => (k < 2 || k > 5 ? v : Math.round(v * sc) / sc));
      if (ok({ t: "C", p: qp }, i, j)) return emitSeg({ t: "C", p: qp }, i, j, false);
    }
    const m = (i + j) >> 1;
    emitFallback(i, m); emitFallback(m, j);
  };
  function emitSeg(seg, i, j, forced) {
    const end = [Q(sp.P[j][0]), Q(sp.P[j][1])];
    const isLast = j === sp.n && sp.closed;
    if (seg.t === "L") {
      if (!(isLast && end[0] === start[0] && end[1] === start[1])) {
        const o = [["l", pair(end, true)], ["L", pair(end, false)]];
        if (end[1] === cur[1]) o.push(["h", [["num", fmtQ(end[0] - cur[0], prec)]]], ["H", [["num", fmtQ(end[0], prec)]]]);
        if (end[0] === cur[0]) o.push(["v", [["num", fmtQ(end[1] - cur[1], prec)]]], ["V", [["num", fmtQ(end[1], prec)]]]);
        emitBest(o);
      }
      lastQ = lastC = null;
    } else if (seg.t === "Q") {
      const c = [Q(seg.p[2]), Q(seg.p[3])];
      const o = [["q", [...pair(c, true), ...pair(end, true)]], ["Q", [...pair(c, false), ...pair(end, false)]]];
      if (lastQ && !forced) {
        const rc = [2 * cur[0] - lastQ[0], 2 * cur[1] - lastQ[1]];
        const [ax, ay] = real(cur), [rx, ry] = real(rc), [ex, ey] = real(end);
        if ((rc[0] === c[0] && rc[1] === c[1]) || ok({ t: "Q", p: [ax, ay, rx, ry, ex, ey] }, i, j)) {
          o.length = 0; o.push(["t", pair(end, true)], ["T", pair(end, false)]); c[0] = rc[0]; c[1] = rc[1];
        }
      }
      emitBest(o);
      lastQ = c; lastC = null;
    } else {
      const c1 = [Q(seg.p[2]), Q(seg.p[3])], c2 = [Q(seg.p[4]), Q(seg.p[5])];
      let o = [["c", [...pair(c1, true), ...pair(c2, true), ...pair(end, true)]], ["C", [...pair(c1, false), ...pair(c2, false), ...pair(end, false)]]];
      if (lastC && !forced) {
        const rc = [2 * cur[0] - lastC[0], 2 * cur[1] - lastC[1]];
        const [ax, ay] = real(cur), [r1x, r1y] = real(rc), [ex, ey] = real(end);
        // Keep c2's direction, re-solve its length given the reflected c1.
        const tryC2 = [real(c2)];
        const t1 = unit(ex - seg.p[4], ey - seg.p[5]);
        if (t1) {
          const pts = span(sp, i, j), N = pts.length / 2;
          let num = 0, den = 0;
          for (let k = 0; k < N; k++) {
            const t = k / (N - 1), v = 1 - t, b0 = v * v * v, b1 = 3 * v * v * t, b2 = 3 * v * t * t, b3 = t * t * t;
            const bx = ax * b0 + r1x * b1 + ex * (b2 + b3) - pts[2 * k], by = ay * b0 + r1y * b1 + ey * (b2 + b3) - pts[2 * k + 1];
            num += -(bx * -t1[0] * b2 + by * -t1[1] * b2); den += b2 * b2;
          }
          const al = den ? num / den : 0;
          if (al > 0) tryC2.push([Q(ex - al * t1[0]) / sc, Q(ey - al * t1[1]) / sc]);
        }
        for (const [qx, qy] of tryC2) {
          if (ok({ t: "C", p: [ax, ay, r1x, r1y, qx, qy, ex, ey] }, i, j)) {
            const g2 = [Math.round(qx * sc), Math.round(qy * sc)];
            o = [["s", [...pair(g2, true), ...pair(end, true)]], ["S", [...pair(g2, false), ...pair(end, false)]]];
            c2[0] = g2[0]; c2[1] = g2[1];
            break;
          }
        }
      }
      emitBest(o);
      lastC = c2; lastQ = null;
    }
    cur = end;
  }
  for (const pc of pieces) {
    const { i, j } = pc;
    const end = [Q(sp.P[j][0]), Q(sp.P[j][1])];
    const [ax, ay] = real(cur), [ex, ey] = real(end);
    if (pc.t === "A") {
      // Shortest radius string that still verifies.
      const pts = span(sp, i, j);
      const h = Math.hypot(ex - ax, ey - ay) / 2;
      const rs = [];
      for (let p = state.shortR ? 0 : prec; p <= prec + 1; p++) {
        const g = 10 ** p;
        for (const v of [Math.round(pc.r * g) / g, Math.floor(pc.r * g) / g, Math.ceil(pc.r * g) / g]) if (v >= h * (1 - 1e-9) && !rs.some((x) => x[0] === v)) rs.push([v, p]);
      }
      rs.sort((x, y) => String(x[0]).length - String(y[0]).length || Math.abs(x[0] - pc.r) - Math.abs(y[0] - pc.r));
      let done = false;
      for (const [r, rp] of rs) {
        const cubics = arcToCubics(ax, ay, r, r, 0, pc.large, pc.sweep, ex, ey).map((p) => ({ t: "C", p }));
        if (!cubics.length) continue;
        const cand = sampleSegs(cubics);
        if (within(pts, cand, lim2) && within(cand, pts, lim2) && biasOK(pts, cand, biasLim)) {
          const rp_ = Math.max(rp, 0), rq = Math.round(r * 10 ** rp_);
          const tk = (rel) => [["num", fmtQ(rq, rp_)], ["num", fmtQ(rq, rp_)], ["num", "0"], ["flag", pc.large ? "1" : "0"], ["flag", pc.sweep ? "1" : "0"], ...pair(end, rel)];
          emitBest([["a", tk(true)], ["A", tk(false)]]);
          cur = end; lastQ = lastC = null; done = true;
          break;
        }
      }
      if (!done) emitFallback(i, j);
      continue;
    }
    if (pc.t === "L") { emitSeg({ t: "L", p: [ax, ay, ex, ey] }, i, j, false); continue; }
    // Bézier: verify quantised controls; fall back to the original segments.
    const qp = pc.p.slice(); qp[0] = ax; qp[1] = ay; qp[qp.length - 2] = ex; qp[qp.length - 1] = ey;
    for (let k = 2; k < qp.length - 2; k++) qp[k] = Math.round(qp[k] * sc) / sc;
    const seg = { t: pc.t, p: qp };
    if (j - i > 1 && !ok(seg, i, j)) { emitFallback(i, j); continue; }
    emitSeg(seg, i, j, false);
  }
  if (sp.closed) w.emit("z", []);
  state.cur = sp.closed ? start : cur;
}

// Full result with statistics. `d` keeps every subpath except slivers.
//   tol   max two-sided deviation of a fitted piece from the original (units)
//   prec  decimals written (3: 2 decimals visibly shifts the rims)
//   bias  max mean signed offset of a piece (net area / length); keeps thin
//         bands from consistently thickening or thinning
//   shortRadius  allow arc radii rounded to fewer decimals when they verify
export function compactPathInfo(d, { tol = DEFAULT_TOL, prec = DEFAULT_PREC, bias = DEFAULT_BIAS, shortRadius = true } = {}) {
  BIAS = bias;
  const subs = parsePath(d);
  const w = new Writer();
  const state = { first: true, cur: [0, 0], shortR: shortRadius, fallbacks: 0 };
  let dropped = 0, kept = 0;
  const kept_ = [];
  for (const sub of subs) {
    const sp = prepare(sub, prec);
    if (!sp) { dropped++; continue; }
    if (sp.closed && Math.abs(signedArea(sp.S)) < SLIVER_AREA) { dropped++; continue; }
    const pieces = planSubpath(sp, tol, prec);
    encodeSubpath(w, sp, pieces, tol, prec, state);
    kept++;
    kept_.push(sp);
  }
  // Verify: re-parse our own output and compare sampled geometry subpath by subpath.
  const back = parsePath(w.out);
  let maxDev = 0, windingOK = back.length === kept_.length;
  for (let k = 0; k < Math.min(back.length, kept_.length); k++) {
    const a = kept_[k].S, b = sampleSegs(back[k].segs.length ? back[k].segs : [{ t: "L", p: [0, 0, 0, 0] }]);
    const bc = back[k].closed && b.length > 2 ? [...b, b[0], b[1]] : b;
    maxDev = Math.max(maxDev, hausdorff(a, bc));
    if (Math.sign(signedArea(a)) !== Math.sign(signedArea(b)) || back[k].closed !== kept_[k].closed) windingOK = false;
  }
  return { d: w.out, subpaths: subs.length, kept, dropped, maxDev, windingOK, fallbacks: state.fallbacks };
}

export function compactPath(d, opts = {}) {
  return compactPathInfo(d, opts).d;
}

// ───────────────────────── SVG surgery ─────────────────────────

// Rewrites the d of every <path> that is a direct child of a
// <g id="…-specular-<n>"> group. Returns { svg, rimBefore, rimAfter, paths, dropped, maxDev, windingOK }.
export function compactSvg(svg, opts = {}) {
  const G = /<g\b[^>]*?\sid="[^"]*-specular-\d+"[^>]*>/g;
  const TAG = /<(\/?)([A-Za-z][\w:.-]*)\b[^>]*?(\/?)>/g;
  const edits = [];
  const stats = { rimBefore: 0, rimAfter: 0, paths: 0, dropped: 0, fallbacks: 0, maxDev: 0, windingOK: true };
  let m;
  while ((m = G.exec(svg))) {
    TAG.lastIndex = m.index + m[0].length;
    let depth = 0, t;
    while ((t = TAG.exec(svg))) {
      const [all, close, name, self] = t;
      if (close) { if (depth === 0) break; depth--; continue; }
      if (depth === 0 && name === "path") {
        const a = /\sd="([^"]*)"/.exec(all);
        if (a) {
          const start = t.index + a.index + a[0].indexOf('"') + 1;
          const info = compactPathInfo(a[1], opts);
          stats.rimBefore += a[1].length; stats.rimAfter += info.d.length; stats.paths++;
          stats.dropped += info.dropped; stats.fallbacks += info.fallbacks; stats.maxDev = Math.max(stats.maxDev, info.maxDev);
          if (!info.windingOK) stats.windingOK = false;
          edits.push([start, start + a[1].length, info.d]);
        }
      }
      if (!self && !all.endsWith("/>")) depth++;
    }
  }
  let out = svg;
  for (const [s, e, r] of edits.sort((x, y) => y[0] - x[0])) out = out.slice(0, s) + r + out.slice(e);
  return { svg: out, ...stats };
}

// ───────────────────────── CLI ─────────────────────────

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const opt = (name) => { const k = args.indexOf(name); if (k < 0) return undefined; const v = args[k + 1]; args.splice(k, 2); return v; };
  const out = opt("--out"), tol = opt("--tol"), prec = opt("--prec"), bias = opt("--bias");
  const file = args[0];
  if (!file) { console.error("usage: compact.mjs <in.svg> [--out <out.svg>] [--tol <units>] [--bias <units>] [--prec <decimals>]"); process.exit(2); }
  const src = readFileSync(file, "utf8");
  const r = compactSvg(src, { tol: tol != null ? +tol : DEFAULT_TOL, prec: prec != null ? +prec : DEFAULT_PREC, bias: bias != null ? +bias : DEFAULT_BIAS });
  const b = Buffer.byteLength;
  console.log(`${file}: ${b(src)} → ${b(r.svg)} B (rim ${r.rimBefore} → ${r.rimAfter} B, ${r.paths} paths, ${r.dropped} sliver subpaths dropped, max dev ${r.maxDev.toFixed(4)}${r.windingOK ? "" : ", WINDING/CLOSURE MISMATCH"})`);
  if (out) writeFileSync(out, r.svg);
}
