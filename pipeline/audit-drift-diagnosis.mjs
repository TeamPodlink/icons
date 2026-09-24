// Classify every scored facet-drift pair by WHAT the residual is, so the
// site's dev-only "drift: …" lenses can group the worklist by method:
//
//   material      the bundle has glass layers or a specular group — the material's
//                 measured cost (25–55 central, ledger "The material's
//                 cost"); the flat is not wrong, the metric includes the
//                 sheen. Method: score with material off, or accept.
//   artwork       ≥ 15% of crop pixels differ by > 40 — a moved, missing
//                 or different element. Method: re-source / redraw the
//                 flat from the bundle's artwork (icon-to-flat-svg, or a
//                 measured drawing).
//   colour        mean signed glass−flat ≥ 8/255 in some channel over the
//                 flat's GLYPH pixels (not plate, not edge) with < 15%
//                 structural difference — the same shapes in a different
//                 colour: a brand-colour declaration, an opacity the
//                 developer's stack does not have (moonfm's 85% blue reads
//                 −20.6 red, material off), a wrong-space transcription.
//                 Method: measure the master's colour on the glyph and
//                 declare it.
//   plate         mean signed glass−flat ≥ 3/255 in some channel — a
//                 plate colour or gradient mismatch. Method: refit the
//                 plate from the shipped raster (per-row medians) or
//                 fix a wrong-space colour declaration.
//   registration  fit-flat-glyph's similarity transform is ≥ 0.08 units
//                 of offset or ≥ 0.8% of scale — the same mark at the
//                 wrong place/size. Method: apply the measured transform
//                 (refine.mjs grid search).
//   geometry      ≥ 50% of the residual energy sits within 2 px of the
//                 flat's own edges, with none of the above — a different
//                 cut of the mark (stroke weight, arc radii). Method:
//                 measure the primitives (downcast/youtubemusic style).
//   filter        the flat carries an SVG filter and the bundle is built from
//                 it: ictool's blur/shadow kernel differs from Chrome's
//                 (dilated, wider sigma) — renderer disagreement. Method:
//                 bake the effect or accept.
//   shading       none of the above — diffuse interior residual: gloss,
//                 vignette, texture the flat does not carry. Method:
//                 usually accept; sometimes a gradient refit.
//   floor         central ≤ 5, nothing to do.
//
// Material-off second pass (2026-09-18, ledger "Material-off drift"): a
// pair filed under material is classified AGAIN on the audit's
// `materialOff` figures (audit-facet-drift.mjs --material-off: the flat
// against the bundle rendered with its material disabled) — the same
// gates, on sheets from <sheets>-off. If that figure is at the floor the
// material is the whole story and the entry stays `material` alone;
// otherwise the artwork-level causes follow it in `causes` (moonfm:
// material + artwork — its 85% blue against the developer's opaque
// stack) and the bundle joins those lenses too. `primary` stays
// material; `materialOff` on the entry carries the figure.
//
// Inputs (run these first, in this order):
//   node pipeline/audit-facet-drift.mjs --sheets --json <audit.json>
//   node pipeline/fit-flat-glyph.mjs > <fit.txt>
// Usage:
//   node pipeline/audit-drift-diagnosis.mjs --audit <audit.json> --fit <fit.txt>
//       [--sheets /tmp/facet-drift-work/sheets] [--write] [--json <out>]
// --json writes the classified entries (the snapshot's `bundles` shape) for
// a targeted patch of the snapshot when the audit ran with --only.
// --write refreshes apps/web/lib/drift-diagnosis.json (a committed snapshot,
// like facet-drift.json; build-data.mjs merges it into platforms.gen.json).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { root } from "./lib.mjs";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const auditPath = flag("--audit"), fitPath = flag("--fit");
const sheets = flag("--sheets") ?? "/tmp/facet-drift-work/sheets";
const sheetsOff = flag("--sheets-off") ?? sheets.replace(/\/?$/, "-off");
const write = args.includes("--write");
if (!auditPath || !existsSync(auditPath)) { console.error("need --audit <audit.json> (from audit-facet-drift.mjs --json)"); process.exit(2); }

const FLOOR = 5, ARTWORK = 0.15, COLOUR = 8, PLATE = 3, PLATE_RMSE = 5, REG_T = 0.08, REG_S = 0.008, EDGE = 0.5;
const SIZE = 256, OFF = 51, W = SIZE - 2 * OFF;

const audit = JSON.parse(readFileSync(auditPath, "utf8"));
const fits = {};
if (fitPath && existsSync(fitPath))
  for (const m of readFileSync(fitPath, "utf8").matchAll(/^\s+(\S+)\s+translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/gm))
    fits[m[1]] = { tx: +m[2], ty: +m[3], s: +m[4] };

/** From the audit sheet (flat | glass | 4x|diff|): the share of the crop's
 *  residual energy within 2 px of the flat's own colour edges, and the
 *  signed glass−flat mean restricted to the flat's PLATE pixels. Plate =
 *  the palette of the flat's inset ring (6–10% in, the fit-flat-glyph
 *  method), a pixel counting as plate when within 24/255 of the nearest
 *  palette colour; everything else is glyph. pocketcasts (2026-09-18):
 *  overall −3.7/−4.1/−4.1 was −10 on the white glyph (material) and +1 on
 *  the plate — a plate verdict must be read off plate pixels. */
async function sheetSignals(slug, dir = sheets) {
  const p = join(dir, `${slug}.png`);
  if (!existsSync(p)) return null;
  const { data, info } = await sharp(p).raw().toBuffer({ resolveWithObject: true });
  const C = info.channels, RW = info.width;
  const px = (panel, x, y, c) => data[(y * RW + panel * SIZE + x) * C + c];
  const edge = new Uint8Array(SIZE * SIZE);
  for (let y = 1; y < SIZE - 1; y++)
    for (let x = 1; x < SIZE - 1; x++) {
      let g = 0;
      for (let c = 0; c < 3; c++)
        g = Math.max(g, Math.abs(px(0, x + 1, y, c) - px(0, x - 1, y, c)) + Math.abs(px(0, x, y + 1, c) - px(0, x, y - 1, c)));
      if (g > 48) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) edge[(y + dy) * SIZE + x + dx] = 1;
    }
  // plate palette from the flat panel's inset ring
  // A plate colour is one the ring shows on at least THREE of its four
  // sides (2026-09-24): a full-bleed plate, gradient or not, reaches every
  // side (a vertical ramp's every colour is on the left and right runs),
  // where artwork that bleeds off the canvas — podcastparrot's bird runs
  // off the left and bottom — touches at most two, and used to enter the
  // palette, so the bird's own pixels were read as plate (plateRmse 8.43
  // on a plate that measures 1.1 away from the bird).
  const cand = [];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const d = Math.min(x, SIZE - 1 - x, y, SIZE - 1 - y) / SIZE;
      if (d < 0.06 || d > 0.10) continue;
      const side = x / SIZE < 0.1 ? 0 : x / SIZE > 0.9 ? 1 : y / SIZE < 0.1 ? 2 : 3;
      const c = [px(0, x, y, 0), px(0, x, y, 1), px(0, x, y, 2)];
      const hit = cand.find((q) => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) + Math.abs(q[2] - c[2]) <= 12);
      if (hit) hit.sides.add(side); else cand.push(Object.assign(c, { sides: new Set([side]) }));
    }
  const palette = cand.filter((q) => q.sides.size >= 3);
  const isPlate = (x, y) => palette.some((q) => Math.abs(q[0] - px(0, x, y, 0)) <= 24 && Math.abs(q[1] - px(0, x, y, 1)) <= 24 && Math.abs(q[2] - px(0, x, y, 2)) <= 24);
  let onEdge = 0, total = 0, plateN = 0, cropN = 0, plateSq = 0, glyphN = 0; const plateSum = [0, 0, 0], glyphSum = [0, 0, 0];
  for (let y = OFF; y < OFF + W; y++)
    for (let x = OFF; x < OFF + W; x++) {
      let e = 0;
      for (let c = 0; c < 3; c++) { const d = px(2, x, y, c) / 4; e += d * d; }
      total += e;
      if (edge[y * SIZE + x]) onEdge += e;
      cropN++;
      if (edge[y * SIZE + x]) continue;
      if (isPlate(x, y)) { plateN++; for (let c = 0; c < 3; c++) { const d = px(1, x, y, c) - px(0, x, y, c); plateSum[c] += d; plateSq += d * d; } }
      else { glyphN++; for (let c = 0; c < 3; c++) glyphSum[c] += px(1, x, y, c) - px(0, x, y, c); }
    }
  return {
    edgeShare: total ? onEdge / total : 0,
    plateShare: cropN ? plateN / cropN : 0,
    plateSigned: plateN ? plateSum.map((v) => v / plateN) : null,
    plateRmse: plateN ? Math.sqrt(plateSq / (3 * plateN)) : null,
    glyphSigned: glyphN ? glyphSum.map((v) => v / glyphN) : null,
  };
}

const out = {};
for (const r of audit.rows) {
  const glassLayers = +(String(r.glass).split("/")[0]) || 0;
  const fit = fits[r.slug] ?? null;
  const sig = await sheetSignals(r.slug);
  const es = sig ? sig.edgeShare : null;
  const flatSvgPath = join(root, "platforms", r.slug.replace(/-.*$/, ""), "icon.svg");
  const flatSvg = existsSync(flatSvgPath) ? readFileSync(flatSvgPath, "utf8") : "";
  // a filter that is the material's shadow (material-flat.mjs) is not renderer disagreement
  const hasFilter = /<filter\b(?![^>]*-(?:material|baked)-)/.test(flatSvg);
  const signals = {
    central: +r.central.toFixed(2),
    glassLayers,
    specular: /\+s/.test(String(r.glass)),
    struct: +r.struct.toFixed(3),
    signed: r.signed.map((v) => +v.toFixed(1)),
    lumaShare: +r.lumaShare.toFixed(2),
    edgeShare: es === null ? null : +es.toFixed(2),
    plateShare: sig ? +sig.plateShare.toFixed(2) : null,
    plateSigned: sig && sig.plateSigned ? sig.plateSigned.map((v) => +v.toFixed(1)) : null,
    plateRmse: sig && sig.plateRmse !== null ? +sig.plateRmse.toFixed(2) : null,
    glyphSigned: sig && sig.glyphSigned ? sig.glyphSigned.map((v) => +v.toFixed(1)) : null,
    filter: hasFilter,
    fit,
  };
  /** The artwork-level gates, on one set of figures (`m`: struct/signed of
   *  a scored pair) and one sheet's signals (`sg`). Material never enters
   *  here: it is decided before, and the material-off pass feeds this the
   *  material-free pair. */
  const classify = (m, sg) => {
    const c = [];
    if (m.struct >= ARTWORK) c.push("artwork");
    // colour: the glyph pixels agree in shape but not in colour (see the header)
    else if (sg && sg.glyphSigned && Math.max(...sg.glyphSigned.map(Math.abs)) >= COLOUR) c.push("colour");
    // plate: judged on the flat's plate pixels, not the whole crop (see sheetSignals)
    const plateMean = sg && sg.plateSigned ? Math.max(...sg.plateSigned.map(Math.abs)) : Math.max(...m.signed.map(Math.abs));
    const plateRmse = (sg && sg.plateRmse) ?? 0;
    if (plateMean >= PLATE || plateRmse >= PLATE_RMSE) c.push("plate");
    // filter: the flat uses an SVG filter (blur/shadow) and ictool renders filters with its own
    // kernel — antennapod's shadow is dilated 16 px with a wider sigma (ledger "The canvas lerp
    // and the stop law") — so the residual is renderer disagreement, not artwork
    if (hasFilter && /^flat-svg/.test(String(r.source))) c.push("filter");
    if (fit && (Math.abs(fit.tx) >= REG_T || Math.abs(fit.ty) >= REG_T || Math.abs(fit.s - 1) >= REG_S)) c.push("registration");
    const e = sg ? sg.edgeShare : null;
    if (!c.length && e !== null && e >= EDGE) c.push("geometry");
    if (!c.length) c.push("shading");
    return c;
  };
  const causes = [];
  let materialOffEntry = null;
  if (r.central > FLOOR) {
    // Material confounds every other signal (the sheen shifts the means and
    // scatters > 40 pixels), so a glass pair is filed under material first.
    // Material is glass layers OR specular on the group: pocketcasts' bundle
    // has no glass layer but specular + translucency 0.5 lift its white
    // glyph by 10/255 (measured 2026-09-18, ledger "pocketcasts: the
    // plate's 4/255") — the plate gate would have filed it as plate.
    // …and the material must MEASURE: a pair whose material-off figure
    // equals its central figure has no material in its residual, whatever
    // the bundle declares (podcastparrot 9.12 → 9.12, 2026-09-24: specular
    // on a non-glass PNG layer does nothing, and the residual is the
    // painterly raster's shading). Such a pair is classified on its own
    // figures like a material-free one.
    const mo = r.materialOff;
    const materialWorth = mo ? r.central - mo.central : null;
    const material = (glassLayers > 0 || signals.specular) && !(materialWorth !== null && materialWorth < 0.05);
    if (material) {
      causes.push("material");
      // Second pass on the material-off pair, when the audit ran with
      // --material-off: what is left once the sheen is out of the picture.
      const mo = r.materialOff;
      if (mo) {
        const sgo = await sheetSignals(r.slug, sheetsOff);
        materialOffEntry = {
          central: +mo.central.toFixed(2), struct: +mo.struct.toFixed(3),
          signed: mo.signed.map((v) => +v.toFixed(1)),
          plateSigned: sgo && sgo.plateSigned ? sgo.plateSigned.map((v) => +v.toFixed(1)) : null,
          plateRmse: sgo && sgo.plateRmse !== null ? +sgo.plateRmse.toFixed(2) : null,
          glyphSigned: sgo && sgo.glyphSigned ? sgo.glyphSigned.map((v) => +v.toFixed(1)) : null,
          edgeShare: sgo ? +sgo.edgeShare.toFixed(2) : null,
        };
        if (mo.central > FLOOR) causes.push(...classify(mo, sgo));
      }
    } else causes.push(...classify(r, sig));
  }
  out[r.slug] = { primary: causes[0] ?? "floor", causes, ...signals, materialOff: materialOffEntry };
}
const order = ["material", "artwork", "colour", "plate", "registration", "filter", "geometry", "shading", "floor"];
for (const k of order) {
  const list = Object.entries(out).filter(([, v]) => v.primary === k).sort((a, b) => b[1].central - a[1].central);
  if (list.length) console.log(`${k.padEnd(13)} ${String(list.length).padStart(2)}  ${list.map(([s, v]) => `${s} ${v.central}${v.causes.length > 1 ? " (+" + v.causes.slice(1).join(",") + ")" : ""}`).join(", ")}`);
}
const jsonOut = flag("--json");
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 2) + "\n");
if (write) {
  const snap = { generated: new Date().toISOString().slice(0, 10), thresholds: { FLOOR, ARTWORK, COLOUR, PLATE, PLATE_RMSE, REG_T, REG_S, EDGE }, bundles: out };
  writeFileSync(join(root, "apps/web/lib/drift-diagnosis.json"), JSON.stringify(snap, null, 2) + "\n");
  console.log("wrote apps/web/lib/drift-diagnosis.json");
}
