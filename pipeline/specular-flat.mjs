// Carry the Liquid Glass SPECULAR rim into a flat icon as plain paths.
// Measured 2026-12-07 (ledger "The specular rim in the flats"): with
// specular on, ictool lights a ~4 px (of 1024) band just inside every
// glass silhouette edge — white where the edge faces up or down, black
// where it faces left or right, weighted by the edge normal. That is the
// difference of the silhouette and a copy of itself shifted by the band
// width: S − S↓d is a crescent along the upward-facing edges whose width
// is d·|n_y|, S − S→d the same along the left-facing ones. Boolean path
// operations (CanvasKit PathOps) write those crescents as ordinary
// <path> elements — no filter, no mask, no stroke — painted white/black
// at the measured opacities on top of the glass group.
//
//   node pipeline/specular-flat.mjs apply --only <id> --layer "<css selector>" [--layer …]
//        [--file icon.svg] [--d 0.14] [--light 0.3] [--shade 0.16] [--no-shade]
//        [--backdrop "<paint>|plate|none"]   per --layer, same order: what lies beneath the
//                                            layer's side edges (default: the full-bleed plate)
//        [--parts both|light|shade]          per --layer, same order
//        [--hole "<css selector>"]   artwork painted over a cutout of the glass, within a --layer
//        [--shadow "<dy>,<sigma>,<opacity>[,<flood colour>]"]   (per --layer, same order; 1024-px units)
//     Each selector names ONE glass group of the flat (the element whose
//     painted silhouette is the glass layer group's). The rim is inserted
//     right after it (after its masked wrapper, when it has one) as
//     <g id="<id>-specular-<n>">, in the group's own coordinate system, so
//     the circle variant's safe-area wrapper scales it with the artwork.
//     --shadow adds the group's drop shadow the material-flat way (a
//     shadow-only <use> beneath the group; same filter chain) to a flat
//     that took the translucency-only pass; the group's children are
//     wrapped in <g id="<id>-material-<n>-layer"> for the <use> to name.
//     Re-running on a flat that already carries a specular group is refused.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { initCanvasKit } from "@open-pencil/core";
import { readPlatforms, root } from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const flags = (n) => args.map((a, i) => (a === n ? args[i + 1] : null)).filter(Boolean);
const only = flag("--only");
if (args[0] !== "apply" || !only) { console.error("usage: apply --only <id> --layer <selector> …"); process.exit(2); }
// The measured law (1024-px figures in the ledger): band 4.5 px = 0.14 of
// the 32-unit canvas; white .30 on up/down-facing edges, black .16 on
// left/right-facing ones.
const D = Number(flag("--d") ?? 0.125);
const E = Number(flag("--e") ?? D / 2);
const LIGHT = Number(flag("--light") ?? 0.28);
const DROP = Number(flag("--drop") ?? 58);
const SHADE = !args.includes("--no-shade");
const platform = readPlatforms().find((p) => p.id === only);
if (!platform) { console.error(`no platform ${only}`); process.exit(2); }
const file = flag("--out") ?? join(platform.dir, flag("--file") ?? "icon.svg");
const srcFile = join(platform.dir, flag("--file") ?? "icon.svg");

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
function silhouette(el, holes = [], base = el.parentNode) {
  let S = new ck.Path();
  const add = (p) => { const u = ck.Path.MakeFromOp(S, p, ck.PathOp.Union); if (!u) throw new Error("path union failed"); S.delete(); p.delete(); S = u; };
  const walk = (node, m, inh) => {
    const v = { ...inh };
    for (const k of ["fill", "fill-rule", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-miterlimit"]) if (node.hasAttribute(k)) v[k] = node.getAttribute(k);
    if (node.getAttribute("opacity") === "0" || node.getAttribute("display") === "none") return;
    const M = mul(m, parseTransform(node.getAttribute("transform")));
    if (holes.includes(node)) return;
    const dd = shapeD(node);
    if (dd == null) { for (const c of node.children) if (!["defs", "mask", "clipPath", "filter"].includes(c.localName)) walk(c, M, v); return; }
    if ((v.fill ?? "#000") !== "none") { const p = ck.Path.MakeFromSVGString(dd); p.setFillType(v["fill-rule"] === "evenodd" ? ck.FillType.EvenOdd : ck.FillType.Winding); add(xform(p, M)); p.delete(); }
    if (v.stroke && v.stroke !== "none") {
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
    const keep = S; S = new ck.Path(); const hs = []; holes = []; walk(h, m, { ...inh, fill: "#000" }); const H = S; S = keep;
    const r = ck.Path.MakeFromOp(S, H, ck.PathOp.Difference); S.delete(); H.delete(); S = r;
  }
  return S;
}
const shifted = (S, dx, dy) => xform(S, [1, 0, 0, 1, dx, dy]);
const minus = (S, dx, dy) => { const t = shifted(S, dx, dy); const r = ck.Path.MakeFromOp(S, t, ck.PathOp.Difference); t.delete(); return r; };
// PathOps hands its result back even-odd; the string form drops the fill
// type, so convert to nonzero winding before writing.
const fmt = (q) => { const p = q.getFillType() === ck.FillType.EvenOdd ? (q.makeAsWinding() ?? q) : q; return p.toSVGString().replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (n) => String(+Number(n).toFixed(3))); };

const layers = flags("--layer"); const shadows = flags("--shadow"); const backdrops = flags("--backdrop"); const parts = flags("--parts");
if (!layers.length) { console.error("need --layer"); process.exit(2); }
const targets = layers.map((sel) => { const els = [...svg.querySelectorAll(sel)]; if (els.length !== 1) { console.error(`selector must match exactly one element (${els.length}): ${sel}`); process.exit(2); } return els[0]; });
let defs = svg.querySelector("defs");

// ---- the shade's paint: the backdrop, darkened by the measured response.
// Per channel v (8-bit sRGB): v − DROP·w, clamped at 0, where w falls from 1
// to .25 as the channel stands 50…162 above the mean of the other two — a
// neutral or pale backdrop loses DROP on every channel (cream 250,235,224 →
// 191,174,159), a saturated one keeps most of its dominant channel (gaana
// 220,42,45 → 207,0,0). Fitted on 15 backdrops, ledger table.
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
function shadeRGB(v) {
  return v.map((x, k) => { const others = (v[(k + 1) % 3] + v[(k + 2) % 3]) / 2; const w = Math.min(1, Math.max(0.25, 1 - (x - others - 50) / 150)); return Math.max(0, Math.round(x - DROP * w)); });
}
const hex = (v) => "#" + v.map((x) => x.toString(16).padStart(2, "0")).join("");
const shadeColour = (c) => hex(shadeRGB(parseColour(c)));
const isFullBleed = (e) => (e.localName === "path" && /^M0[ ,]?0\s*h32\s*v32\s*H0\s*z$/i.test((e.getAttribute("d") ?? "").trim())) || (e.localName === "rect" && ["32", "100%"].includes(e.getAttribute("width")) && ["32", "100%"].includes(e.getAttribute("height")));
/** The fill the shade takes for a backdrop paint: a colour, or a clone of
 *  the plate's gradient with every stop linearised. null = the law leaves
 *  this backdrop as it is (white, black), so no shade is drawn. */
function shadePaint(paint, id) {
  const ref = /^url\(#(.+)\)$/.exec(paint.trim())?.[1];
  // pure white and pure black are left alone: over a white canvas the band
  // falls INSIDE the glass instead (measured: youtube; castbox on white)
  if (!ref) { const v = parseColour(paint); return v.every((x) => x === 255) || v.every((x) => x === 0) ? null : hex(shadeRGB(v)); }
  const g = svg.querySelector(`[id="${ref}"]`);
  if (!g || g.localName !== "linearGradient") throw new Error(`backdrop ${paint}: only a linearGradient plate is supported`);
  const c = g.cloneNode(true); c.setAttribute("id", `${id}-shade`);
  if (g.getAttribute("gradientUnits") !== "userSpaceOnUse") {
    // objectBoundingBox on the full-bleed plate = the 32-unit canvas
    c.setAttribute("gradientUnits", "userSpaceOnUse");
    for (const [k, def] of [["x1", 0], ["y1", 0], ["x2", 1], ["y2", 0]]) c.setAttribute(k, String(+(Number(g.getAttribute(k) ?? def) * 32).toFixed(4)));
  }
  for (const st of c.querySelectorAll("stop")) st.setAttribute("stop-color", shadeColour(st.getAttribute("stop-color") ?? "#000"));
  defs.appendChild(c);
  return `url(#${id}-shade)`;
}
const plate = [...svg.children].find(isFullBleed);
const op = (a, b, o) => { const r = ck.Path.MakeFromOp(a, b, ck.PathOp[o]); if (!r) throw new Error(`path ${o} failed`); return r; };
// The rim goes after the group's OUTERMOST masked ancestor (the material
// wrapper), or after the element itself when nothing above it is masked.
const anchorOf = (el) => { let a = el; for (let p = el; p && p !== svg; p = p.parentNode) if (p.hasAttribute("mask")) a = p; return a; };
const lastRim = new Map();
targets.forEach((el, k) => {
  const n = k + 1; const id = `${only}-specular-${n}`;
  const anchor = anchorOf(el);
  const S = silhouette(el, flags("--hole").flatMap((sel) => [...el.querySelectorAll(sel)]), anchor.parentNode);
  const sh = (dx, dy) => shifted(S, dx, dy);
  // LIGHT, inside: within D of an up- or down-facing edge, and not within E
  // of a side-facing one — (S ∩ S→E ∩ S←E) − (S↓D ∩ S↑D)
  const core = op(op(S, sh(E, 0), "Intersect"), sh(-E, 0), "Intersect");
  const light = op(core, op(sh(0, D), sh(0, -D), "Intersect"), "Difference");
  // SHADE, outside: within D of a left- or right-facing edge, and not within
  // E above or below the silhouette — (S→D ∪ S←D) − (S ∪ S↓E ∪ S↑E)
  const shade = op(op(sh(D, 0), sh(-D, 0), "Union"), op(op(S, sh(0, E), "Union"), sh(0, -E), "Union"), "Difference");
  const g = d.createElementNS(NS, "g"); g.setAttribute("id", id);
  const mk = (p, attrs) => { const e = d.createElementNS(NS, "path"); for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, v); e.setAttribute("d", fmt(p)); g.appendChild(e); };
  if (!defs) { defs = d.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
  const backdrop = backdrops[k] === "plate" ? plate?.getAttribute("fill") : backdrops[k] ?? plate?.getAttribute("fill");
  const part = parts[k] ?? "both";
  const paint = SHADE && part !== "light" && backdrop && backdrop !== "none" ? shadePaint(backdrop, id) : null;
  if (paint) mk(shade, { fill: paint });
  if (LIGHT > 0 && part !== "shade") mk(light, { fill: "#fff", "fill-opacity": String(LIGHT) });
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
    const blur = d.createElementNS(NS, "feGaussianBlur"); blur.setAttribute("in", "SourceAlpha"); blur.setAttribute("stdDeviation", (sigma / 32).toFixed(4)); blur.setAttribute("result", "b");
    const off = d.createElementNS(NS, "feOffset"); off.setAttribute("in", "b"); off.setAttribute("dy", (dy / 32).toFixed(4)); off.setAttribute("result", "o");
    const flood = d.createElementNS(NS, "feFlood"); flood.setAttribute("flood-color", colour ?? "#000"); flood.setAttribute("flood-opacity", String(+opacity)); flood.setAttribute("result", "c");
    const comp = d.createElementNS(NS, "feComposite"); comp.setAttribute("in", "c"); comp.setAttribute("in2", "o"); comp.setAttribute("operator", "in");
    f.append(blur, off, flood, comp); defs.appendChild(f);
    const use = d.createElementNS(NS, "use"); use.setAttribute("href", `#${layer.getAttribute("id")}`); use.setAttribute("filter", `url(#${fid})`);
    anchor.parentNode.insertBefore(use, anchor);
  }
  console.log(`${layers[k]} → ${id}: light ${fmt(light).length} B, shade ${paint ? `${fmt(shade).length} B ${paint}` : "none"}${shadows[k] ? `, shadow ${shadows[k]}` : ""}`);
});
const out = new dom.window.XMLSerializer().serializeToString(d);
writeFileSync(file, out.endsWith("\n") ? out : out + "\n");
console.log(`wrote ${file}`);
