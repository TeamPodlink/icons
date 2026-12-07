// node --test pipeline/specular-flat/compact.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { compactPath, compactPathInfo, compactSvg, samplePath, hausdorff, pathArea, DEFAULT_TOL } from "./compact.mjs";

const TOL = DEFAULT_TOL;
const SLACK = 0.00075; // half a 3-decimal grid step, diagonal
const r3 = (v) => +v.toFixed(3);

// A circle of radius r as n absolute quads (PathOps style), clockwise on screen when cw.
function quadCircle(cx, cy, r, n, cw = true) {
  const h = Math.PI / n, k = r / Math.cos(h), s = cw ? 1 : -1;
  let d = `M${r3(cx + r)} ${r3(cy)}`;
  for (let i = 0; i < n; i++) {
    const a = s * (2 * i + 1) * h, b = s * (2 * i + 2) * h;
    d += `Q${r3(cx + k * Math.cos(a))} ${r3(cy + k * Math.sin(a))} ${r3(cx + r * Math.cos(b))} ${r3(cy + r * Math.sin(b))}`;
  }
  return d + "Z";
}
// Thin vertical bar with round caps (a rim band), caps as quads.
function roundedBar(x, y0, y1, w, n = 6) {
  const r = w / 2, cx = x + r, h = Math.PI / 2 / n, k = r / Math.cos(h);
  let d = `M${r3(x + w)} ${r3(y0)}L${r3(x + w)} ${r3(y1)}`;
  for (let i = 0; i < 2 * n; i += 2) { // bottom cap: angle 0 → π (down then left)
    const a = (i + 1) * h, b = (i + 2) * h;
    d += `Q${r3(cx + k * Math.cos(a))} ${r3(y1 + k * Math.sin(a))} ${r3(cx + r * Math.cos(b))} ${r3(y1 + r * Math.sin(b))}`;
  }
  d += `L${r3(x)} ${r3(y0)}`;
  for (let i = 0; i < 2 * n; i += 2) { // top cap: π → 2π
    const a = Math.PI + (i + 1) * h, b = Math.PI + (i + 2) * h;
    d += `Q${r3(cx + k * Math.cos(a))} ${r3(y0 + k * Math.sin(a))} ${r3(cx + r * Math.cos(b))} ${r3(y0 + r * Math.sin(b))}`;
  }
  return d + "Z";
}
const dev = (a, b) => { const A = samplePath(a), B = samplePath(b); assert.equal(A.length, B.length, "subpath count"); return Math.max(...A.map((s, i) => hausdorff(s, B[i]))); };

test("a circle given as 16 quads collapses to arcs within tol", () => {
  const d = quadCircle(16, 16, 2.5, 16);
  const out = compactPath(d);
  assert.match(out, /^M18\.5 16a/);
  assert.doesNotMatch(out, /[qQcCtTsS]/, out);
  assert.ok((out.match(/a/g) ?? []).length <= 2, out);
  assert.ok(out.length < d.length / 5, `${d.length} → ${out.length}`);
  assert.ok(dev(d, out) <= TOL + SLACK, `dev ${dev(d, out)}`);
  assert.ok(Math.abs(pathArea(out) / pathArea(d) - 1) < 1e-3);
});

test("a rounded-bar band round-trips within tol", () => {
  const d = roundedBar(10, 8, 20, 0.08);
  const info = compactPathInfo(d);
  assert.equal(info.dropped, 0);
  assert.ok(info.windingOK);
  assert.ok(info.d.length < d.length / 2, `${d.length} → ${info.d.length}: ${info.d}`);
  assert.ok(dev(d, info.d) <= TOL + SLACK, `dev ${dev(d, info.d)}`);
  assert.ok(Math.abs(pathArea(info.d) / pathArea(d) - 1) < 0.01, "band area kept");
  assert.match(info.d, /z$/);
});

test("winding direction is preserved", () => {
  for (const cw of [true, false]) {
    const d = quadCircle(8, 9, 1.2, 12, cw);
    const out = compactPath(d);
    assert.equal(Math.sign(pathArea(out)), Math.sign(pathArea(d)), `${cw ? "cw" : "ccw"}: ${out}`);
  }
  const hole = quadCircle(16, 16, 3, 16, true) + quadCircle(16, 16, 2.9, 16, false);
  const out = compactPath(hole);
  const signs = samplePath(out).map((s) => { let A = 0; for (let k = 0; k + 3 < s.length; k += 2) A += s[k] * s[k + 3] - s[k + 2] * s[k + 1]; return Math.sign(A); });
  assert.deepEqual(signs, [1, -1], "a ring's outer and inner contours keep opposite windings");
});

test("compacting twice is stable and stays near the original", () => {
  for (const d of [quadCircle(16, 16, 2.5, 16), roundedBar(10, 8, 20, 0.08), quadCircle(5, 6, 0.7, 9) + roundedBar(20, 3, 9, 0.12)]) {
    const once = compactPath(d), twice = compactPath(once);
    assert.ok(twice.length <= once.length * 1.05, `${once} → ${twice}`);
    assert.ok(dev(d, twice) <= 2 * TOL + SLACK, `dev ${dev(d, twice)}`);
    assert.ok(dev(once, twice) <= TOL + SLACK, `dev ${dev(once, twice)}`);
  }
});

test("relative, shorthand and arc-flag syntax parses back", () => {
  const d = "m1 1h2v2h-2zM5 5q1 0 1 1t1 1c0 1 1 1 1 0s1-1 1 0a1 1 0 01-2 0z";
  const out = compactPath(d);
  assert.ok(dev(d, out) <= TOL + SLACK, out);
});

test("only specular-group path data is rewritten", () => {
  const rim = quadCircle(16, 16, 2.5, 16);
  const svg = `<svg viewBox="0 0 32 32"><path id="x" d="${rim}"/><g id="a-specular-1"><path fill="#fff" fill-opacity=".28" d="${rim}"/><g><path d="${rim}"/></g></g><g id="a-specular-2"><path d="${rim}"/></g></svg>`;
  const r = compactSvg(svg);
  assert.equal(r.paths, 2);
  const parts = r.svg.split(compactPath(rim));
  assert.equal(parts.length, 3);
  assert.equal(r.svg.split(rim).length, 3, "the non-rim and nested paths keep their bytes");
  assert.equal(r.svg.replaceAll(compactPath(rim), rim), svg);
});
