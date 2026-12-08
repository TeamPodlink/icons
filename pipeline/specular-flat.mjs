// Carry the Liquid Glass SPECULAR rim into a flat icon as plain paths.
// Measured 2026-12-07 on ictool instruments (ledger, "The specular rim in
// the flats" and "The shader read against today's ictool"): with specular
// on, every glass layer gets two bands, each 4 px of 1024 (0.125 units) wide:
//   LIGHT, inside the silhouette, along the edges that face up or down;
//   SHADE, outside it, on whatever lies beneath the edges that face left or
//   right — a colour matrix on that backdrop, not a black.
// Both are booleans of the silhouette S with shifted copies of itself
// (CanvasKit PathOps, every result checked against bitmaps), written as
// ordinary <path> elements — no filter, no mask, no stroke — on top of the
// glass group, their path data refit by specular-flat/compact.mjs.
//
//   node pipeline/specular-flat.mjs apply --only <id> --layer "<css selector>" [--layer …]
//        [--file icon.svg] [--src <svg>] [--out <svg>] [--d 0.125] [--e <d/2>] [--light <opacity>] [--no-shade] [--raw]
//        [--backdrop "<paint>|plate|none"]   per --layer, same order: what lies beneath the
//                                            layer's side edges (default: the full-bleed plate)
//          Append "; <selector> => <paint>" for each region above the base paint, back to front.
//          Paint can also be linear(x1 y1 x2 y2, color, color, …) with evenly spaced stops
//          in the rim's coordinates. Use the composite colour where the backdrop is translucent.
//        [--parts both|light|shade]          per --layer, same order
//        [--occluded-by "<css selector>|none"]  per --layer, same order: clip both bands
//                                            where an opaque higher layer covers them
//        [--hole "<css selector>"]   artwork painted over a cutout of the glass, within a --layer
//        [--hole-shadow "<dy>,<sigma>,<opacity>,<flood colour>"]   the group's shadow where it falls INTO
//                                            the cutouts: an inner shadow on the --hole artwork (1024-px units)
//        [--inside-shade "<opacity>|none"]   per --layer, same order: the shade drawn INSIDE the side
//                                            edges, on the layer's own paint through the shade law — where
//                                            ictool puts it when the canvas takes none (a white fill, or no fill)
//        [--clip]                    honour clip-path on the layer's descendants when reading its silhouette
//        [--shadow "<dy>,<sigma>,<opacity>[,<flood colour>|,layer:<k>]"]   (per --layer, same order; 1024-px units)
//     Each selector names ONE glass group of the flat (the element whose
//     painted silhouette is the glass layer group's). The rim is inserted
//     right after it (after its masked wrapper, when it has one) as
//     <g id="<id>-specular-<n>">, in the group's own coordinate system.
//     The shade over a plate that carries the group's shadow is the law of
//     the plate as half-shadowed (a side edge sits on the blurred shadow's
//     half-level contour); --shadow tells the tool which shadow that is.
//     --shadow adds the group's drop shadow the material-flat way (a
//     shadow-only <use> beneath the group; same filter chain) to a flat
//     that took the translucency-only pass; the group's children are
//     wrapped in <g id="<id>-material-<n>-layer"> for the <use> to name.
//     "layer:<k>" in place of the flood colour is the bundle's layer-color
//     shadow for a layer of several colours (pandora): the blur is of the
//     layer's own paint, each channel times k, instead of one flood colour.
//     --hole-shadow: the glass has real holes where the flat paints white
//     artwork over the plate, and the bundle's shadow falls into them. Seen
//     from the artwork that fills a hole, that is an inner shadow, so the
//     --hole elements are wrapped (path data untouched) in a <g> carrying the
//     inner-shadow chain the Figma importer already reads (Queue's): flood →
//     out SourceAlpha → blur → offset → in SourceAlpha, merged over the source.
//     Everything this adds is marked for the flat variant (pipeline/README.md,
//     "Glass and flat variants: the markers"): the rim group and the shadow
//     <use> carry data-variant="glass", the hole wrapper data-flat-filter="".
//     Re-running on a flat that already carries a specular group is refused.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { initCanvasKit } from "@open-pencil/core";
import { readPlatforms, root } from "./lib.mjs";
import { compactPath } from "./specular-flat/compact.mjs";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const flags = (n) => args.map((a, i) => (a === n ? args[i + 1] : null)).filter(Boolean);
const only = flag("--only");
if (args[0] !== "apply" || !only) { console.error("usage: apply --only <id> --layer <selector> …"); process.exit(2); }
const D = Number(flag("--d") ?? 0.125);
// cross margin: both bands fade with the edge normal's angle and are gone
// about 60° off their axis — the band of S against S shifted by D, less
// whatever lies within E of an edge of the other kind
const E = Number(flag("--e") ?? D / 2);
// the white's opacity; unset = by the layer's paint (lightOpacity)
const LIGHT = flag("--light");
// how many 3×3-solid pixels (at 64 px per unit) a band may be off its bitmap check
const MAX_MISS = Number(flag("--max-miss") ?? 12);
// the shade is the law of the plate under this much of the group's shadow
const PRESHADOW = 0.5;
const SHADE = !args.includes("--no-shade");
const CLIP = args.includes("--clip");
const platform = readPlatforms().find((p) => p.id === only);
if (!platform) { console.error(`no platform ${only}`); process.exit(2); }
const file = flag("--out") ?? join(platform.dir, flag("--file") ?? "icon.svg");
const srcFile = flag("--src") ?? join(platform.dir, flag("--file") ?? "icon.svg");

const { JSDOM } = await import("jsdom").catch(() => import(join(root, "packages/icons/node_modules/jsdom/lib/api.js")));
const ck = await initCanvasKit();
const src = readFileSync(srcFile, "utf8");
if (src.includes(`${only}-specular-`)) { console.error(`${srcFile} already carries the specular rim`); process.exit(1); }
const dom = new JSDOM(src, { contentType: "image/svg+xml" });
const d = dom.window.document; const svg = d.documentElement; const NS = "http://www.w3.org/2000/svg";

const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
function parseTransform(t) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, fn, raw] of (t ?? "").matchAll(/(matrix|translate|scale|rotate)\(([^)]*)\)/g)) {
    const n = raw.trim().split(/[\s,]+/).map(Number);
    if (fn === "matrix") m = mul(m, n);
    else if (fn === "translate") m = mul(m, [1, 0, 0, 1, n[0], n[1] ?? 0]);
    else if (fn === "scale") m = mul(m, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    else { const r = (n[0] * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); const R = [c, s, -s, c, 0, 0]; m = n.length > 1 ? mul(mul(mul(m, [1, 0, 0, 1, n[1], n[2]]), R), [1, 0, 0, 1, -n[1], -n[2]]) : mul(m, R); }
  }
  return m;
}
/** A copy of `path` under the affine [a b c d e f] (this CanvasKit build's
 *  paths are immutable: rebuilt from the command list; conic weights kept). */
function xform(path, m) {
  const c = Array.from(path.toCmds()); const out = [];
  for (let i = 0; i < c.length;) {
    const verb = c[i++]; out.push(verb);
    const pts = [2, 2, 4, 4, 6, 0][verb];
    for (let k = 0; k < pts; k += 2) { const x = c[i++], y = c[i++]; out.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]); }
    if (verb === 3) out.push(c[i++]);
  }
  const p = ck.Path.MakeFromCmds(out); p.setFillType(path.getFillType()); return p;
}
const num = (el, a, f = 0) => Number(el.getAttribute(a) ?? f);
function shapeD(el) {
  switch (el.localName) {
    case "path": return el.getAttribute("d");
    case "rect": { const x = num(el, "x"), y = num(el, "y"), w = num(el, "width"), h = num(el, "height"); if (num(el, "rx") || num(el, "ry")) throw new Error("rounded <rect> not supported"); return `M${x} ${y}h${w}v${h}h${-w}z`; }
    case "circle": case "ellipse": { const cx = num(el, "cx"), cy = num(el, "cy"), rx = num(el, el.localName === "circle" ? "r" : "rx"), ry = num(el, el.localName === "circle" ? "r" : "ry"); return `M${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}Z`; }
    case "polygon": return `M${el.getAttribute("points").trim().split(/[\s,]+/).join(" ")}Z`;
    default: return null;
  }
}
/** Union of everything `el` paints, in the coordinate system of `el`'s parent. */
function silhouette(el, holes = [], base = el.parentNode, paints = [], leaves = null) {
  let S = new ck.Path();
  const add = (p) => { const u = ck.Path.MakeFromOp(S, p, ck.PathOp.Union); if (!u) throw new Error("path union failed"); S.delete(); p.delete(); S = u; };
  const walk = (node, m, inh) => {
    const v = { ...inh };
    for (const k of ["fill", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit"]) if (node.hasAttribute(k)) v[k] = node.getAttribute(k);
    if (node.getAttribute("opacity") === "0" || node.getAttribute("display") === "none") return;
    const M = mul(m, parseTransform(node.getAttribute("transform")));
    if (holes.includes(node)) return;
    const dd = shapeD(node);
    // --clip: a clipped subtree paints only inside its clipPath (pandora's
    // waves run far past the P that clips them). Opt-in: an intersection
    // that changes nothing still rewrites the path PathOps hands back.
    const clipRef = CLIP && dd == null ? /^url\(#(.+)\)$/.exec(node.getAttribute("clip-path") ?? "")?.[1] : null;
    if (clipRef) {
      const cp = svg.querySelector(`[id="${clipRef}"]`);
      if (!cp || cp.localName !== "clipPath" || cp.getAttribute("clipPathUnits") === "objectBoundingBox") throw new Error(`clip-path #${clipRef}: only a userSpaceOnUse clipPath is supported`);
      const keep = S; S = new ck.Path();
      for (const c of cp.children) { const cd = shapeD(c); if (cd == null) throw new Error(`clip-path #${clipRef}: unsupported child <${c.localName}>`); const p = ck.Path.MakeFromSVGString(cd); p.setFillType((c.getAttribute("clip-rule") ?? cp.getAttribute("clip-rule")) === "evenodd" ? ck.FillType.EvenOdd : ck.FillType.Winding); add(xform(p, mul(M, parseTransform(c.getAttribute("transform"))))); p.delete(); }
      const C = S; S = new ck.Path();
      for (const c of node.children) if (!["defs", "mask", "clipPath", "filter"].includes(c.localName)) walk(c, M, v);
      const sub = ck.Path.MakeFromOp(S, C, ck.PathOp.Intersect); if (!sub) throw new Error("clip intersection failed");
      S.delete(); C.delete(); S = keep; add(sub); return;
    }
    if (dd == null) { for (const c of node.children) if (!["defs", "mask", "clipPath", "filter"].includes(c.localName)) walk(c, M, v); return; }
    if ((v.fill ?? "#000") !== "none") { paints.push(v.fill ?? "#000"); const p = ck.Path.MakeFromSVGString(dd); p.setFillType(v["fill-rule"] === "evenodd" ? ck.FillType.EvenOdd : ck.FillType.Winding); leaves?.push({ path: xform(p, M), paint: v.fill ?? "#000", m: M }); add(xform(p, M)); p.delete(); }
    if (v.stroke && v.stroke !== "none") {
      paints.push(v.stroke);
      const p = ck.Path.MakeFromSVGString(dd);
      const s = p.makeStroked({ width: Number(v["stroke-width"] ?? 1), miter_limit: Number(v["stroke-miterlimit"] ?? 4), precision: 4,
        cap: ({ butt: ck.StrokeCap.Butt, round: ck.StrokeCap.Round, square: ck.StrokeCap.Square })[v["stroke-linecap"] ?? "butt"],
        join: ({ miter: ck.StrokeJoin.Miter, round: ck.StrokeJoin.Round, bevel: ck.StrokeJoin.Bevel })[v["stroke-linejoin"] ?? "miter"] });
      add(xform(s, M)); s.delete(); p.delete();
    }
  };
  // inherited paint from the ancestors (the root's fill="none", a wrapper's fill)
  const inh = {}; const chain = []; for (let a = el.parentNode; a && a.nodeType === 1; a = a.parentNode) chain.unshift(a);
  for (const a of chain) for (const k of ["fill", "fill-rule", "stroke", "stroke-width"]) if (a.hasAttribute(k)) inh[k] = a.getAttribute(k);
  let m0 = [1, 0, 0, 1, 0, 0]; { const up = []; for (let a = el.parentNode; a && a !== base; a = a.parentNode) up.unshift(a); for (const a of up) m0 = mul(m0, parseTransform(a.getAttribute("transform"))); }
  walk(el, m0, inh);
  // a --hole element is artwork the flat paints OVER the glass where the
  // bundle's layer has a cutout (youtube's white play mark): subtract it
  for (const h of holes) {
    let m = [1, 0, 0, 1, 0, 0]; const up = []; for (let a = h.parentNode; a && a !== base; a = a.parentNode) up.unshift(a);
    for (const a of up) m = mul(m, parseTransform(a.getAttribute("transform")));
    const keep = S, n = paints.length, nl = leaves?.length; S = new ck.Path(); holes = []; walk(h, m, { ...inh, fill: "#000" }); paints.length = n; if (leaves) leaves.length = nl; const H = S; S = keep;
    const r = ck.Path.MakeFromOp(S, H, ck.PathOp.Difference); S.delete(); H.delete(); S = r;
  }
  return S;
}
const shifted = (S, dx, dy) => xform(S, [1, 0, 0, 1, dx, dy]);
// PathOps hands its result back even-odd and the string form drops the fill
// type: the path is written as it is, with fill-rule="evenodd" (mk). Converting
// to nonzero winding (makeAsWinding) can fail on these thin bands, and its
// fallback filled their holes — invisible at .28 white, not at 1.
// PathOps writes long runs of absolute quadratics; compactPath refits them
// (arcs, cubics, relative commands) within a thousandth of a unit. --raw
// writes PathOps' own data at three decimals, to measure what the refit costs.
const fmt = (q) => (args.includes("--raw") ? q.toSVGString().replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (n) => String(+Number(n).toFixed(3))) : compactPath(q.toSVGString()));

const layers = flags("--layer"); const shadows = flags("--shadow"); const backdrops = flags("--backdrop"); const parts = flags("--parts");
const occluders = flags("--occluded-by"); const insides = flags("--inside-shade");
const HOLE_SHADOW = flag("--hole-shadow");
if (!layers.length) { console.error("need --layer"); process.exit(2); }
function selectOne(sel) {
  const els = svg.querySelectorAll(sel);
  if (els.length !== 1) { console.error(`selector must match exactly one element (${els.length}): ${sel}`); process.exit(2); }
  return els[0];
}
const targets = layers.map(selectOne);
const backdropSpecs = targets.map((_, i) => {
  const [base = "plate", ...specs] = (backdrops[i] ?? "").split(";").map((part) => part.trim());
  const regions = specs.map((spec) => {
    const [selector, paint, extra] = spec.split("=>").map((part) => part.trim());
    if (!selector || !paint || extra !== undefined) throw new Error(`expected a backdrop region "selector => paint": ${spec}`);
    return { selector, element: selectOne(selector), paint };
  });
  return { base: base || "plate", regions };
});
let defs = svg.querySelector("defs");

// ---- the shade law, measured on ictool instruments (ledger, "The shader
// read against today's ictool"): ONE colour matrix applied in sRGB-coded
// space to the backdrop, v' = a·v − b·Y(v) + c with Y the Rec.709 luma of the
// coded values, clipped in Display P3 (ictool's output space) before the
// P3→sRGB conversion every shipped raster takes: a 1.225, b 0.357, c −34.8 —
// 37 canvas colours, rms 0.39/255. Black stays black by the clip. A canvas of
// luma ≥ 254 takes NO shade: a switch in the tool on the canvas fill,
// bracketed between 253.3 and 254.6.
const LUMA = [0.2126, 0.7152, 0.0722];
const SHADE_LAW = { a: 1.225, b: 0.357, c: -34.8 }, LIGHT_LAW = { a: 1.271, b: 0.273, c: 51.2 }, WHITE = 254;
const SRGB_TO_P3 = [[0.8224621, 0.177538, 0], [0.0331941, 0.9668058, 0], [0.0170827, 0.0723974, 0.9105199]];
const P3_TO_SRGB = [[1.2249401, -0.2249404, 0], [-0.0420569, 1.0420571, 0], [-0.0196376, -0.0786361, 1.0982735]];
const dec = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const NAMED = { white: "#ffffff", black: "#000000" };
function parseColour(c) {
  c = NAMED[c.trim().toLowerCase()] ?? c.trim();
  let m;
  if ((m = /^#([0-9a-f]{3})$/i.exec(c))) c = "#" + [...m[1]].map((h) => h + h).join("");
  if ((m = /^#([0-9a-f]{6})$/i.exec(c))) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  if ((m = /^rgb\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*\)$/i.exec(c))) return [1, 2, 3].map((i) => +m[i]);
  if ((m = /^color\(display-p3\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/i.exec(c))) { const l = [1, 2, 3].map((i) => dec(+m[i])); return P3_TO_SRGB.map((r) => Math.round(255 * enc(Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2]))))); }
  throw new Error(`backdrop colour not understood: ${c}`);
}
const luma = (v) => LUMA[0] * v[0] + LUMA[1] * v[1] + LUMA[2] * v[2];
const sdec = (v) => Math.sign(v) * dec(Math.abs(v)), senc = (v) => Math.sign(v) * enc(Math.abs(v));
const m3 = (M, v) => M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const clip01 = (x) => Math.min(1, Math.max(0, x));
/** A colour matrix law on 8-bit sRGB, with the out-of-range result clipped where ictool clips it (P3). */
function law({ a, b, c }, v) {
  const y = luma(v);
  const p3 = m3(SRGB_TO_P3, v.map((x) => sdec((a * x - b * y + c) / 255))).map((x) => clip01(senc(x)));
  return m3(P3_TO_SRGB, p3.map(dec)).map((x) => Math.round(255 * clip01(enc(clip01(x)))));
}
const shadeRGB = (v) => law(SHADE_LAW, v);
const hex = (v) => "#" + v.map((x) => x.toString(16).padStart(2, "0")).join("");
const isFullBleed = (e) => (e.localName === "path" && /^M0[ ,]?0\s*h32\s*v32\s*H0\s*z$/i.test((e.getAttribute("d") ?? "").trim())) || (e.localName === "rect" && ["32", "100%"].includes(e.getAttribute("width")) && ["32", "100%"].includes(e.getAttribute("height")));
/** The fill the shade takes for a backdrop paint: a colour, or a clone of
 *  the plate's gradient with every stop through the law. null = this backdrop
 *  stays as it is (white, black), so no shade is drawn. */
function shadePaint(paint, id, shadow = null, inside = null) {
  // the band is the backdrop AS SHADOWED, filtered: a side edge sits on the
  // half-level contour of the group's blurred shadow
  const pre = (v) => (shadow ? v.map((x, k) => x + PRESHADOW * shadow.a * (shadow.c[k] - x)) : v);
  const ref = /^url\(#(.+)\)$/.exec(paint.trim())?.[1];
  // a white canvas takes no shade (the darkening falls inside the glass
  // instead: youtube; castbox on white); black is left black by the clip
  // inside the glass (--inside-shade) the paint is the layer's own and the
  // white switch does not apply: a white layer greys (castbox's bars on white)
  if (!ref && inside) { const v = parseColour(paint), w = shadeRGB(v); return w.every((x, k) => x === v[k]) ? null : hex(w); }
  if (!ref) { const v0 = parseColour(paint); if (luma(v0) >= WHITE) return null; const v = pre(v0), w = shadeRGB(v); return luma(v) >= WHITE || w.every((x, k) => x === v[k]) ? null : hex(w); }
  const g = svg.querySelector(`[id="${ref}"]`);
  if (!g || g.localName !== "linearGradient") throw new Error(`backdrop ${paint}: only a linearGradient plate is supported`);
  const c = g.cloneNode(true); c.setAttribute("id", `${id}-${inside ?? "shade"}`);
  if (inside && g.getAttribute("gradientUnits") !== "userSpaceOnUse") throw new Error(`--inside-shade: ${paint} must be a userSpaceOnUse gradient`);
  if (g.getAttribute("gradientUnits") !== "userSpaceOnUse") {
    // objectBoundingBox on the full-bleed plate = the 32-unit canvas
    c.setAttribute("gradientUnits", "userSpaceOnUse");
    for (const [k, def] of [["x1", 0], ["y1", 0], ["x2", 1], ["y2", 0]]) c.setAttribute(k, String(+(Number(g.getAttribute(k) ?? def) * 32).toFixed(4)));
  }
  for (const st of c.querySelectorAll("stop")) st.setAttribute("stop-color", hex(shadeRGB(pre(parseColour(st.getAttribute("stop-color") ?? "#000")))));
  defs.appendChild(c);
  return `url(#${id}-${inside ?? "shade"})`;
}
function backdropShadePaint(paint, id, shadow) {
  const ramp = /^linear\(([^,]+),(.+)\)$/.exec(paint);
  if (!ramp) return shadePaint(paint, id, shadow);
  const coordinates = ramp[1].trim().split(/\s+/).map(Number);
  const colors = ramp[2].split(/,(?![^()]*\))/).map((color) => color.trim());
  if (coordinates.length !== 4 || !coordinates.every(Number.isFinite) || colors.length < 2) {
    throw new Error(`invalid backdrop gradient: ${paint}`);
  }
  const g = d.createElementNS(NS, "linearGradient");
  g.setAttribute("id", `${id}-shade`);
  g.setAttribute("gradientUnits", "userSpaceOnUse");
  ["x1", "y1", "x2", "y2"].forEach((key, i) => g.setAttribute(key, String(coordinates[i])));
  for (const [i, color] of colors.entries()) {
    parseColour(color);
    const stop = d.createElementNS(NS, "stop");
    stop.setAttribute("offset", String(+(i / (colors.length - 1)).toFixed(6)));
    stop.setAttribute("stop-color", shadePaint(color, id, shadow) ?? color);
    g.appendChild(stop);
  }
  defs.appendChild(g);
  return `url(#${id}-shade)`;
}
/** Every colour a paint can show: itself, or its gradient's stops. null = not readable. */
function paintColours(paint) {
  const ref = /^url\(#(.+)\)$/.exec(paint.trim())?.[1];
  try {
    if (!ref) return [parseColour(paint)];
    const g = svg.querySelector(`[id="${ref}"]`); const stops = g ? [...g.querySelectorAll("stop")] : [];
    return stops.length ? stops.map((st) => parseColour(st.getAttribute("stop-color") ?? "#000")) : null;
  } catch { return null; }
}
/** The white's opacity over a layer painted `paints`. The light is a second
 *  matrix of the same form on the layer's own colour (band mean: a 1.271,
 *  b 0.273, c +51.2 — 23 layer colours, rms 1.25). Where that takes every
 *  colour of the layer to white, the band IS white: a white or near-white
 *  glyph, however translucent (its fade mask stays above .8, never further
 *  from white than the +51 the light adds) — measured on the white-glyph
 *  bundles. Any other layer keeps the 2026-12-07 four-pair fit, .28: neither
 *  the law's own opacity for the layer's colour nor the law-mapped paint
 *  scored better (ledger). */
function lightOpacity(paints) {
  if (LIGHT != null) return Number(LIGHT);
  const cols = paints.map(paintColours);
  return cols.length && cols.every((c) => c?.every((v) => luma(law(LIGHT_LAW, v)) >= WHITE)) ? 1 : 0.28;
}
const plate = [...svg.children].find(isFullBleed);
const op = (a, b, o) => { const r = ck.Path.MakeFromOp(a, b, ck.PathOp[o]); if (!r) throw new Error(`path ${o} failed`); return r; };

// ---- PathOps is not reliable on a shape against its own shifted copy (the
// horizontal edges of S and S→e coincide): on gaana it filled a whole foot of
// the glyph with light — invisible at .28 white, a white block at 1. So every
// band is CHECKED against the same boolean done on bitmaps of S (the shifts
// are whole pixels at CHECK px per unit), algebraically equal formulations are
// tried in turn, and a band none of them gets right is refused.
const CHECK = 64, px = (u) => Math.round(u * CHECK);
function contours(path) {
  const c = Array.from(path.toCmds()), out = [], N = 16; let cur = null, x = 0, y = 0;
  for (let i = 0; i < c.length;) {
    const verb = c[i++];
    if (verb === 0) { cur = [[x = c[i++], y = c[i++]]]; out.push(cur); }
    else if (verb === 1) cur.push([x = c[i++], y = c[i++]]);
    else if (verb === 2 || verb === 3) {
      const cx = c[i++], cy = c[i++], x1 = c[i++], y1 = c[i++], w = verb === 3 ? c[i++] : 1;
      for (let k = 1; k <= N; k++) { const t = k / N, a = (1 - t) ** 2, b = 2 * w * t * (1 - t), e = t * t, q = a + b + e; cur.push([(a * x + b * cx + e * x1) / q, (a * y + b * cy + e * y1) / q]); }
      x = x1; y = y1;
    } else if (verb === 4) {
      const ax = c[i++], ay = c[i++], bx = c[i++], by = c[i++], x1 = c[i++], y1 = c[i++];
      for (let k = 1; k <= N; k++) { const t = k / N, u = 1 - t; cur.push([u * u * u * x + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x1, u * u * u * y + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y1]); }
      x = x1; y = y1;
    } else if (cur) [x, y] = cur[0];
  }
  return out;
}
/** Binary coverage of `path` at pixel centres, CHECK px per unit, over `box` (px). */
function bitmap(path, { x0, y0, w, h }) {
  const rows = Array.from({ length: h }, () => []);
  for (const pts of contours(path)) for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const x1 = a[0] * CHECK - x0, y1 = a[1] * CHECK - y0, x2 = b[0] * CHECK - x0, y2 = b[1] * CHECK - y0;
    if (y1 === y2) continue;
    const lo = Math.min(y1, y2), hi = Math.max(y1, y2), dir = y2 > y1 ? 1 : -1;
    for (let r = Math.max(0, Math.ceil(lo - 0.5)); r <= Math.min(h - 1, Math.ceil(hi - 0.5) - 1); r++) rows[r].push([x1 + ((r + 0.5 - y1) * (x2 - x1)) / (y2 - y1), dir]);
  }
  const m = new Uint8Array(w * h), eo = path.getFillType() === ck.FillType.EvenOdd;
  rows.forEach((r, row) => {
    r.sort((p, q) => p[0] - q[0]); let wind = 0;
    for (let i = 0; i < r.length - 1; i++) {
      wind += r[i][1];
      if (eo ? i % 2 === 0 : wind !== 0) { const a = Math.max(0, Math.ceil(r[i][0] - 0.5)), b = Math.min(w, Math.ceil(r[i + 1][0] - 0.5)); if (b > a) m.fill(1, row * w + a, row * w + b); }
    }
  });
  return m;
}
/** Divide the shade by the visible backdrop regions, from front to back. */
function shadeRegions(band, basePaint, regions, base) {
  const [left, top, right, bottom] = band.getBounds();
  const x0 = Math.floor(left * CHECK) - 1, y0 = Math.floor(top * CHECK) - 1;
  const box = { x0, y0, w: Math.ceil(right * CHECK) - x0 + 1, h: Math.ceil(bottom * CHECK) - y0 + 1 };
  let remainder = band;
  const pieces = [];
  for (const { selector, element, paint } of regions.toReversed()) {
    const region = silhouette(element, [], base);
    const within = op(remainder, region, "Intersect");
    if (within.isEmpty()) continue;
    const outside = op(remainder, region, "Difference");
    const expected = bitmap(remainder, box), cover = bitmap(region, box);
    const inPixels = bitmap(within, box), outPixels = bitmap(outside, box);
    const partition = expected.map((v, i) => v !== (inPixels[i] | outPixels[i]) ||
      (cover[i] ? outPixels[i] : inPixels[i]) || (inPixels[i] && outPixels[i]));
    for (let y = 1; y < box.h - 1; y++) for (let x = 1; x < box.w - 1; x++) {
      const i = y * box.w + x;
      if (partition[i] && [-box.w, 0, box.w].every((row) => [-1, 0, 1].every((col) => partition[i + row + col]))) {
        throw new Error(`backdrop region ${selector} disagrees with the bitmap check`);
      }
    }
    pieces.unshift({ path: within, paint });
    remainder = outside;
  }
  return [{ path: remainder, paint: basePaint }, ...pieces];
}
/** The two bands of S, each from the first formulation the bitmaps confirm. */
function bands(S, name, occluder, leaves = null) {
  const b = S.getBounds(), pad = px(D) + 4;
  const box = { x0: Math.floor(b[0] * CHECK) - pad, y0: Math.floor(b[1] * CHECK) - pad }; box.w = Math.ceil(b[2] * CHECK) + pad - box.x0; box.h = Math.ceil(b[3] * CHECK) + pad - box.y0;
  const { w, h } = box, Sm = bitmap(S, box);
  const mv = (dx, dy) => { const o = new Uint8Array(w * h); for (let y = Math.max(0, dy); y < Math.min(h, h + dy); y++) for (let x = Math.max(0, dx); x < Math.min(w, w + dx); x++) o[y * w + x] = Sm[(y - dy) * w + x - dx]; return o; };
  const zip = (f, ...ms) => { const o = new Uint8Array(w * h); for (let i = 0; i < o.length; i++) o[i] = f(...ms.map((m) => m[i])) ? 1 : 0; return o; };
  const coreM = (e) => zip((s, l, r) => s && l && r, Sm, mv(px(e), 0), mv(-px(e), 0));
  const want = {
    light: zip((c, dn, up) => c && !(dn && up), coreM(E), mv(0, px(D)), mv(0, -px(D))),
    shade: zip((r, l, s, dn, up) => (r || l) && !(s || dn || up), mv(px(D), 0), mv(-px(D), 0), Sm, mv(0, px(E)), mv(0, -px(E))),
  };
  // pixels where the path and the bitmap boolean disagree across a whole 3×3
  // block: sampling noise along an outline never is, a wrong region always is
  const miss = (path, m) => { const g = bitmap(path, box); let n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let all = true; for (let v = -1; all && v <= 1; v++) for (let u = -1; u <= 1; u++) if (g[(y + v) * w + x + u] === m[(y + v) * w + x + u]) { all = false; break; } if (all) n++; } return n; };
  const sh = (dx, dy) => shifted(S, dx, dy), all = (f, ...ps) => ps.reduce((a, b) => op(a, b, f));
  // first candidate the bitmaps confirm; the least wrong one within MAX_MISS otherwise
  const pick = (what, m, cands) => {
    let best = null;
    for (const f of cands) {
      let p; try { p = f(); } catch { continue; }
      const n = miss(p, m);
      if (!best || n < best.n) best = { p, n };
      if (n === 0) break;
    }
    if (!best || best.n > MAX_MISS) throw new Error(`${name}: the ${what} is wrong in every formulation (${best?.n ?? "no"} px at ${CHECK}/unit disagree with the bitmap check) — not written`);
    if (best.n) console.log(`${name}: ${what} accepted ${best.n} px (at ${CHECK}/unit) off the bitmap check`);
    return best.p;
  };
  // one edge's light: (S − S shifted dy) ∩ S→e ∩ S←e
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
  const covered = occluder ? bitmap(occluder, box) : null;
  // Clip the finished bands so a covered edge cannot create a rim along the overlap.
  const visible = (what, m, cands) => covered
    ? pick(what, zip((band, cover) => band && !cover, m, covered), cands.map((f) => () => op(f(), occluder, "Difference")))
    : pick(what, m, cands);
  // INSIDE SHADE (--inside-shade): the light's formula with the axes
  // swapped — within D inside a left- or right-facing edge, not within E of
  // an up- or down-facing one — cut per painted element, each piece to take
  // that element's own paint through the shade law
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
    // one piece per paint: the band within what that element shows (itself, less everything painted after it)
    const onePaint = leaves.every((l) => l.paint === leaves[0].paint);
    inside = onePaint ? [{ path: band, paint: leaves[0].paint }] : leaves.map((l, i) => {
      const later = leaves.slice(i + 1).map((q) => q.path);
      const shown = () => later.reduce((a, b) => op(a, b, "Difference"), l.path);
      const shownM = later.reduce((a, q) => zip((x, y) => x && !y, a, bitmap(q, box)), bitmap(l.path, box));
      const m = zip((b, v) => b && v, bandM, shownM);
      if (!m.some(Boolean)) return null;
      return { path: pick(`inside shade on ${l.paint}`, m, [() => op(band, shown(), "Intersect"), () => op(shown(), band, "Intersect"), () => later.reduce((a, b) => op(a, b, "Difference"), op(band, l.path, "Intersect"))]), paint: l.paint };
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
// The rim goes after the group's OUTERMOST masked ancestor (the material
// wrapper), or after the element itself when nothing above it is masked.
const anchorOf = (el) => { let a = el; for (let p = el; p && p !== svg; p = p.parentNode) if (p.hasAttribute("mask")) a = p; return a; };
const lastRim = new Map();
targets.forEach((el, k) => {
  const n = k + 1; const id = `${only}-specular-${n}`;
  const anchor = anchorOf(el);
  const paints = [];
  const holeEls = flags("--hole").flatMap((sel) => [...el.querySelectorAll(sel)]);
  const insideA = insides[k] && insides[k] !== "none" ? Number(insides[k]) : 0;
  const leaves = insideA > 0 ? [] : null;
  const S = silhouette(el, holeEls, anchor.parentNode, paints, leaves);
  if (leaves?.some((l) => l.m.some((x, i) => Math.abs(x - [1, 0, 0, 1, 0, 0][i]) > 1e-9) && /^url\(/.test(l.paint))) throw new Error(`${layers[k]}: --inside-shade needs gradient-painted elements in the rim's own coordinate system`);
  const cover = occluders[k] && occluders[k] !== "none" ? selectOne(occluders[k]) : null;
  if (cover && (cover === anchor.parentNode || !anchor.parentNode.contains(cover))) {
    throw new Error(`${layers[k]}: occluder must share the rim's parent or be nested within it`);
  }
  const occluder = cover ? silhouette(cover, [], anchor.parentNode) : null;
  const lightA = lightOpacity(paints);
  // LIGHT, inside: within D below an up-facing edge or above a down-facing
  // one, and not within E of a side-facing one — (S ∩ S→E ∩ S←E) − (S↓D ∩ S↑D)
  // SHADE, outside: within D of a left- or right-facing edge, and not within
  // E above or below the silhouette — (S→D ∪ S←D) − (S ∪ S↓E ∪ S↑E)
  const { light, shade, inside } = bands(S, layers[k], occluder, leaves);
  const g = d.createElementNS(NS, "g"); g.setAttribute("id", id); g.setAttribute("data-variant", "glass");
  const mk = (p, attrs) => { const e = d.createElementNS(NS, "path"); for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v); if (p.getFillType() === ck.FillType.EvenOdd) e.setAttribute("fill-rule", "evenodd"); e.setAttribute("d", fmt(p)); g.appendChild(e); };
  if (!defs) { defs = d.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
  const { base: basePaint, regions } = backdropSpecs[k];
  const backdrop = basePaint === "plate" ? plate?.getAttribute("fill") : basePaint;
  const part = parts[k] ?? "both";
  const tint = shadows[k] ? /^layer:([\d.]+)$/.exec(shadows[k].split(",")[3] ?? "")?.[1] : null;
  // a layer-colour shadow has no one colour to pre-shadow a plate with: it is for the canvases that take no shade
  if (tint && (regions.length || (backdrop && backdrop !== "none" && shadePaint(backdrop, `${id}-probe`) !== null))) throw new Error("--shadow layer:<k>: only over a backdrop that takes no shade (white, or --backdrop none)");
  const shadowOf = shadows[k] && !tint ? ((q) => ({ a: +q[2], c: parseColour(q[3] ?? "#000") }))(shadows[k].split(",")) : null;
  const shadeFills = [];
  if (SHADE && part !== "light") {
    for (const { selector, element } of regions) {
      if (element === anchor.parentNode || !anchor.parentNode.contains(element)) {
        throw new Error(`backdrop region ${selector} must share the rim's parent or be nested within it`);
      }
    }
    const pieces = regions.length ? shadeRegions(shade, backdrop, regions, anchor.parentNode) : [{ path: shade, paint: backdrop }];
    for (const [i, { path, paint }] of pieces.entries()) {
      if (!paint || paint === "none" || (regions.length && path.isEmpty())) continue;
      const fill = backdropShadePaint(paint, i ? `${id}-region-${i}` : id, shadowOf);
      if (fill) { mk(path, { fill }); shadeFills.push(`${fmt(path).length} B ${fill}`); }
    }
  }
  let insideN = 0;
  for (const piece of inside ?? []) {
    const q = shadePaint(piece.paint, id, null, `inside${inside.length > 1 ? `-${insideN + 1}` : ""}`);
    if (q) { mk(piece.path, { fill: q, "fill-opacity": String(insideA) }); insideN++; }
  }
  if (lightA > 0 && part !== "shade") mk(light, { fill: "#fff", ...(lightA < 1 ? { "fill-opacity": String(lightA) } : {}) });
  if (!g.firstChild) { console.log(`${layers[k]}: nothing to draw`); return; }
  // several layers of one group: rims in --layer order, after the wrapper
  const after = lastRim.get(anchor) ?? anchor; after.parentNode.insertBefore(g, after.nextSibling); lastRim.set(anchor, g);
  if (shadows[k]) {
    const [dy, sigma, opacity, colour] = shadows[k].split(",");
    // the <use> must name the UNMASKED artwork: wrap a masked group's children
    let layer = el;
    if (el.hasAttribute("mask")) { layer = d.createElementNS(NS, "g"); layer.setAttribute("id", `${only}-material-${n}-layer`); while (el.firstChild) layer.appendChild(el.firstChild); el.appendChild(layer); }
    else if (!el.hasAttribute("id")) el.setAttribute("id", `${only}-material-${n}-layer`);
    if (!defs) { defs = d.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
    const fid = `${only}-material-${n}-shadow`;
    const f = d.createElementNS(NS, "filter"); f.setAttribute("id", fid); f.setAttribute("filterUnits", "userSpaceOnUse"); f.setAttribute("x", "-8"); f.setAttribute("y", "-8"); f.setAttribute("width", "48"); f.setAttribute("height", "48");
    const blur = d.createElementNS(NS, "feGaussianBlur"); blur.setAttribute("in", tint ? "SourceGraphic" : "SourceAlpha"); blur.setAttribute("stdDeviation", (sigma / 32).toFixed(4)); blur.setAttribute("result", "b");
    const off = d.createElementNS(NS, "feOffset"); off.setAttribute("in", "b"); off.setAttribute("dy", (dy / 32).toFixed(4)); off.setAttribute("result", "o");
    if (tint) {
      // the blurred layer itself, darkened: RGB × k, alpha × opacity (sRGB, as the flats are painted)
      f.setAttribute("color-interpolation-filters", "sRGB");
      const cm = d.createElementNS(NS, "feColorMatrix"); cm.setAttribute("in", "o"); cm.setAttribute("type", "matrix"); cm.setAttribute("values", `${+tint} 0 0 0 0 0 ${+tint} 0 0 0 0 0 ${+tint} 0 0 0 0 0 ${+opacity} 0`);
      f.append(blur, off, cm);
    } else {
      const flood = d.createElementNS(NS, "feFlood"); flood.setAttribute("flood-color", colour ?? "#000"); flood.setAttribute("flood-opacity", String(+opacity)); flood.setAttribute("result", "c");
      const comp = d.createElementNS(NS, "feComposite"); comp.setAttribute("in", "c"); comp.setAttribute("in2", "o"); comp.setAttribute("operator", "in");
      f.append(blur, off, flood, comp);
    }
    defs.appendChild(f);
    const use = d.createElementNS(NS, "use"); use.setAttribute("href", `#${layer.getAttribute("id")}`); use.setAttribute("filter", `url(#${fid})`); use.setAttribute("data-variant", "glass");
    anchor.parentNode.insertBefore(use, anchor);
  }
  if (HOLE_SHADOW && holeEls.length) {
    // the shadow that falls into the glass's cutouts, as an inner shadow of the artwork painted there
    const [dy, sigma, opacity, colour] = HOLE_SHADOW.split(",");
    const parent = holeEls[0].parentNode, sibs = [...parent.children], i0 = sibs.indexOf(holeEls[0]);
    if (holeEls.some((h, i) => sibs[i0 + i] !== h)) throw new Error("--hole-shadow: the --hole elements must be adjacent siblings");
    let m = [1, 0, 0, 1, 0, 0]; { const up = []; for (let a = parent; a && a !== svg; a = a.parentNode) up.unshift(a); for (const a of up) m = mul(m, parseTransform(a.getAttribute("transform"))); }
    if (Math.abs(m[1]) > 1e-9 || Math.abs(m[2]) > 1e-9 || Math.abs(m[0] - m[3]) > 1e-9) throw new Error("--hole-shadow: the cutout artwork must sit under a uniform scale");
    const sc = m[0], fid = `${only}-material-${n}-hole-shadow`;
    const f = d.createElementNS(NS, "filter"); f.setAttribute("id", fid); f.setAttribute("filterUnits", "userSpaceOnUse"); f.setAttribute("color-interpolation-filters", "sRGB");
    for (const [a, v] of [["x", (-8 - m[4]) / sc], ["y", (-8 - m[5]) / sc], ["width", 48 / sc], ["height", 48 / sc]]) f.setAttribute(a, String(+v.toFixed(4)));
    const mkf = (name, attrs) => { const e = d.createElementNS(NS, name); for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v); f.appendChild(e); return e; };
    mkf("feFlood", { "flood-color": colour ?? "#000", "flood-opacity": String(+opacity), result: "f" });
    mkf("feComposite", { in: "f", in2: "SourceAlpha", operator: "out", result: "inv" });
    mkf("feGaussianBlur", { in: "inv", stdDeviation: (sigma / 32 / sc).toFixed(4), result: "b" });
    mkf("feOffset", { in: "b", dy: (dy / 32 / sc).toFixed(4), result: "o" });
    mkf("feComposite", { in: "o", in2: "SourceAlpha", operator: "in", result: "s" });
    const merge = mkf("feMerge", {}); for (const src of ["SourceGraphic", "s"]) { const e = d.createElementNS(NS, "feMergeNode"); e.setAttribute("in", src); merge.appendChild(e); }
    if (!defs) { defs = d.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
    defs.appendChild(f);
    const wrap = d.createElementNS(NS, "g"); wrap.setAttribute("id", `${only}-material-${n}-hole`); wrap.setAttribute("filter", `url(#${fid})`); wrap.setAttribute("data-flat-filter", "");
    parent.insertBefore(wrap, holeEls[0]); for (const h of holeEls) wrap.appendChild(h);
  }
  console.log(`${layers[k]} → ${id}: ${insideN ? `inside shade ×${insideN} @${insideA}, ` : ""}${HOLE_SHADOW && holeEls.length ? `hole shadow ${HOLE_SHADOW}, ` : ""}light ${lightA > 0 && part !== "shade" ? `${fmt(light).length} B @${lightA}` : "none"}, shade ${shadeFills.join(", ") || "none"}${shadows[k] ? `, shadow ${shadows[k]}` : ""}`);
});
const out = new dom.window.XMLSerializer().serializeToString(d);
writeFileSync(file, out.endsWith("\n") ? out : out + "\n");
console.log(`wrote ${file}`);
