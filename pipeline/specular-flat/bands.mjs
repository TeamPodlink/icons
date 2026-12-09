// Specular rim band builder + bitmap verification, shared by
// pipeline/specular-flat.mjs and pipeline/scene/derive.ts.
//
// PathOps is not reliable on a shape against its own shifted copy (the
// horizontal edges of S and S->e coincide): on gaana it filled a whole foot of
// the glyph with light — invisible at .28 white, a white block at 1. So every
// band is CHECKED against the same boolean done on bitmaps of S (the shifts
// are whole pixels at CHECK px per unit), algebraically equal formulations are
// tried in turn, and a band none of them gets right is refused.

export const CHECK = 64;

export const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

export function parseTransform(t) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, fn, raw] of (t ?? "").matchAll(/(matrix|translate|scale|rotate)\(([^)]*)\)/g)) {
    const n = raw.trim().split(/[\s,]+/).map(Number);
    if (fn === "matrix") m = mul(m, n);
    else if (fn === "translate") m = mul(m, [1, 0, 0, 1, n[0], n[1] ?? 0]);
    else if (fn === "scale") m = mul(m, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    else {
      const r = (n[0] * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
      const R = [c, s, -s, c, 0, 0];
      m = n.length > 1
        ? mul(mul(mul(m, [1, 0, 0, 1, n[1], n[2]]), R), [1, 0, 0, 1, -n[1], -n[2]])
        : mul(m, R);
    }
  }
  return m;
}

/** A copy of `path` under the affine [a b c d e f] (this CanvasKit build's
 *  paths are immutable: rebuilt from the command list; conic weights kept). */
export function xform(ck, path, m) {
  const c = Array.from(path.toCmds());
  const out = [];
  for (let i = 0; i < c.length;) {
    const verb = c[i++];
    out.push(verb);
    const pts = [2, 2, 4, 4, 6, 0][verb];
    for (let k = 0; k < pts; k += 2) {
      const x = c[i++], y = c[i++];
      out.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
    }
    if (verb === 3) out.push(c[i++]);
  }
  const p = ck.Path.MakeFromCmds(out);
  p.setFillType(path.getFillType());
  return p;
}

export const shifted = (ck, S, dx, dy) => xform(ck, S, [1, 0, 0, 1, dx, dy]);

export const pathOp = (ck, a, b, o) => {
  const r = ck.Path.MakeFromOp(a, b, ck.PathOp[o]);
  if (!r) throw new Error(`path ${o} failed`);
  return r;
};

export function contours(path) {
  const c = Array.from(path.toCmds()), out = [], N = 16;
  let cur = null, x = 0, y = 0;
  for (let i = 0; i < c.length;) {
    const verb = c[i++];
    if (verb === 0) { cur = [[x = c[i++], y = c[i++]]]; out.push(cur); }
    else if (verb === 1) cur.push([x = c[i++], y = c[i++]]);
    else if (verb === 2 || verb === 3) {
      const cx = c[i++], cy = c[i++], x1 = c[i++], y1 = c[i++], w = verb === 3 ? c[i++] : 1;
      for (let k = 1; k <= N; k++) {
        const t = k / N, a = (1 - t) ** 2, b = 2 * w * t * (1 - t), e = t * t, q = a + b + e;
        cur.push([(a * x + b * cx + e * x1) / q, (a * y + b * cy + e * y1) / q]);
      }
      x = x1; y = y1;
    } else if (verb === 4) {
      const ax = c[i++], ay = c[i++], bx = c[i++], by = c[i++], x1 = c[i++], y1 = c[i++];
      for (let k = 1; k <= N; k++) {
        const t = k / N, u = 1 - t;
        cur.push([
          u * u * u * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1,
          u * u * u * y + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1,
        ]);
      }
      x = x1; y = y1;
    } else if (cur) [x, y] = cur[0];
  }
  return out;
}

/** Binary coverage of `path` at pixel centres, CHECK px per unit, over `box` (px). */
export function bitmap(ck, path, { x0, y0, w, h }) {
  const rows = Array.from({ length: h }, () => []);
  for (const pts of contours(path)) for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const x1 = a[0] * CHECK - x0, y1 = a[1] * CHECK - y0, x2 = b[0] * CHECK - x0, y2 = b[1] * CHECK - y0;
    if (y1 === y2) continue;
    const lo = Math.min(y1, y2), hi = Math.max(y1, y2), dir = y2 > y1 ? 1 : -1;
    for (let r = Math.max(0, Math.ceil(lo - 0.5)); r <= Math.min(h - 1, Math.ceil(hi - 0.5) - 1); r++) {
      rows[r].push([x1 + ((r + 0.5 - y1) * (x2 - x1)) / (y2 - y1), dir]);
    }
  }
  const m = new Uint8Array(w * h), eo = path.getFillType() === ck.FillType.EvenOdd;
  rows.forEach((r, row) => {
    r.sort((p, q) => p[0] - q[0]);
    let wind = 0;
    for (let i = 0; i < r.length - 1; i++) {
      wind += r[i][1];
      if (eo ? i % 2 === 0 : wind !== 0) {
        const a = Math.max(0, Math.ceil(r[i][0] - 0.5)), b = Math.min(w, Math.ceil(r[i + 1][0] - 0.5));
        if (b > a) m.fill(1, row * w + a, row * w + b);
      }
    }
  });
  return m;
}

/** The two bands of S, each from the first formulation the bitmaps confirm. */
export function buildBands(
  ck,
  S,
  { name, d: D = 0.125, e: E = D / 2, maxMiss: MAX_MISS = 12, occluder = null, leaves = null } = {},
) {
  const px = (u) => Math.round(u * CHECK);
  const op = (a, b, o) => pathOp(ck, a, b, o);
  const b = S.getBounds(), pad = px(D) + 4;
  const box = { x0: Math.floor(b[0] * CHECK) - pad, y0: Math.floor(b[1] * CHECK) - pad };
  box.w = Math.ceil(b[2] * CHECK) + pad - box.x0;
  box.h = Math.ceil(b[3] * CHECK) + pad - box.y0;
  const { w, h } = box, Sm = bitmap(ck, S, box);
  const mv = (dx, dy) => {
    const o = new Uint8Array(w * h);
    for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y++)
      for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x++)
        o[y * w + x] = Sm[(y - dy) * w + x - dx];
    return o;
  };
  const zip = (f, ...ms) => {
    const o = new Uint8Array(w * h);
    for (let i = 0; i < o.length; i++) o[i] = f(...ms.map((m) => m[i])) ? 1 : 0;
    return o;
  };
  const coreM = (e) => zip((s, l, r) => s && l && r, Sm, mv(px(e), 0), mv(-px(e), 0));
  const want = {
    light: zip((c, dn, up) => c && !(dn && up), coreM(E), mv(0, px(D)), mv(0, -px(D))),
    shade: zip((r, l, s, dn, up) => (r || l) && !(s || dn || up), mv(px(D), 0), mv(-px(D), 0), Sm, mv(0, px(E)), mv(0, -px(E))),
  };
  // pixels where the path and the bitmap boolean disagree across a whole 3x3
  // block: sampling noise along an outline never is, a wrong region always is
  const miss = (path, m) => {
    const g = bitmap(ck, path, box);
    let n = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let all = true;
      for (let v = -1; all && v <= 1; v++)
        for (let u = -1; u <= 1; u++)
          if (g[(y + v) * w + x + u] === m[(y + v) * w + x + u]) { all = false; break; }
      if (all) n++;
    }
    return n;
  };
  const sh = (dx, dy) => shifted(ck, S, dx, dy);
  const all = (f, ...ps) => ps.reduce((a, b) => op(a, b, f));
  // first candidate the bitmaps confirm; the least wrong one within MAX_MISS otherwise
  const pick = (what, m, cands) => {
    let best = null;
    for (const f of cands) {
      let p;
      try { p = f(); } catch { continue; }
      const n = miss(p, m);
      if (!best || n < best.n) best = { p, n };
      if (n === 0) break;
    }
    if (!best || best.n > MAX_MISS) {
      throw new Error(`${name}: the ${what} is wrong in every formulation (${best?.n ?? "no"} px at ${CHECK}/unit disagree with the bitmap check) — not written`);
    }
    if (best.n) console.log(`${name}: ${what} accepted ${best.n} px (at ${CHECK}/unit) off the bitmap check`);
    return best.p;
  };
  // one edge's light: (S - S shifted dy) & S->e & S<-e
  const edge = (dy, e) => [
    () => op(all("Intersect", S, sh(e, 0), sh(-e, 0)), sh(0, dy), "Difference"),
    () => op(op(S, sh(0, dy), "Difference"), op(sh(e, 0), sh(-e, 0), "Intersect"), "Intersect"),
    () => all("Intersect", op(S, sh(0, dy), "Difference"), sh(e, 0), sh(-e, 0)),
    () => op(op(S, op(sh(e, 0), sh(-e, 0), "Intersect"), "Intersect"), sh(0, dy), "Difference"),
    () => op(S, all("Union", sh(0, dy), op(S, sh(e, 0), "Difference"), op(S, sh(-e, 0), "Difference")), "Difference"),
  ];
  const core = coreM(E);
  const top = pick("light under the top edges", zip((c, s) => c && !s, core, mv(0, px(D))), edge(D, E));
  const bottom = pick("light over the bottom edges", zip((c, s) => c && !s, core, mv(0, -px(D))), edge(-D, E));
  const covered = occluder ? bitmap(ck, occluder, box) : null;
  // Clip the finished bands so a covered edge cannot create a rim along the overlap.
  const visible = (what, m, cands) => covered
    ? pick(what, zip((band, cover) => band && !cover, m, covered), cands.map((f) => () => op(f(), occluder, "Difference")))
    : pick(what, m, cands);
  let inside = null;
  if (leaves) {
    const coreV = zip((s, dn, up) => s && dn && up, Sm, mv(0, px(E)), mv(0, -px(E)));
    const side = (dx) => [
      () => op(all("Intersect", S, sh(0, E), sh(0, -E)), sh(dx, 0), "Difference"),
      () => op(op(S, sh(dx, 0), "Difference"), op(sh(0, E), sh(0, -E), "Intersect"), "Intersect"),
      () => all("Intersect", op(S, sh(dx, 0), "Difference"), sh(0, E), sh(0, -E)),
      () => op(S, all("Union", sh(dx, 0), op(S, sh(0, E), "Difference"), op(S, sh(0, -E), "Difference")), "Difference"),
    ];
    const left = pick("shade inside the left edges", zip((c, s) => c && !s, coreV, mv(px(D), 0)), side(D));
    const right = pick("shade inside the right edges", zip((c, s) => c && !s, coreV, mv(-px(D), 0)), side(-D));
    const wantIn = zip((c, r, l) => c && !(r && l), coreV, mv(px(D), 0), mv(-px(D), 0));
    const band = visible("inside shade band", wantIn, [() => op(left, right, "Union"), () => op(right, left, "Union")]);
    const bandM = covered ? zip((b, c) => b && !c, wantIn, covered) : wantIn;
    const onePaint = leaves.every((l) => l.paint === leaves[0].paint);
    inside = onePaint ? [{ path: band, paint: leaves[0].paint }] : leaves.map((l, i) => {
      const later = leaves.slice(i + 1).map((q) => q.path);
      const shown = () => later.reduce((a, b) => op(a, b, "Difference"), l.path);
      const shownM = later.reduce((a, q) => zip((x, y) => x && !y, a, bitmap(ck, q, box)), bitmap(ck, l.path, box));
      const m = zip((b, v) => b && v, bandM, shownM);
      if (!m.some(Boolean)) return null;
      return {
        path: pick(`inside shade on ${l.paint}`, m, [
          () => op(band, shown(), "Intersect"),
          () => op(shown(), band, "Intersect"),
          () => later.reduce((a, b) => op(a, b, "Difference"), op(band, l.path, "Intersect")),
        ]),
        paint: l.paint,
      };
    }).filter(Boolean);
  }
  return {
    inside,
    light: visible("light band", want.light, [() => op(top, bottom, "Union"), () => op(bottom, top, "Union")]),
    shade: visible("shade band", want.shade, [
      () => op(op(sh(D, 0), sh(-D, 0), "Union"), all("Union", S, sh(0, E), sh(0, -E)), "Difference"),
      () => op(op(sh(D, 0), sh(-D, 0), "Union"), all("Union", sh(0, E), sh(0, -E), S), "Difference"),
      () => all("Difference", op(op(sh(D, 0), S, "Difference"), op(sh(-D, 0), S, "Difference"), "Union"), sh(0, E), sh(0, -E)),
    ]),
  };
}
