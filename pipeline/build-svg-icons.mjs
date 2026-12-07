// Build minimal .icon bundles from platforms' flat icon.svg — for
// platforms with no Liquid Glass bundle yet — then (by default) attempt
// the dark-variant SPLIT on each: decompose a detectable full-canvas
// solid background into the bundle's canvas fill so the glyph rides a
// proper dark canvas in the Dark rendition. macOS + Icon Composer +
// Chrome.
//
// Build modes (per icon, recorded as the bundle's `source`):
//   flat-svg          whole SVG as one full-bleed neutral layer
//   flat-svg-browser  1024px raster from headless Chrome — used when
//                     ictool mangles the SVG (filters, foreignObject...)
//   flat-svg-split    background lifted into the canvas fill (a solid
//                     plate, or a vertical two-stop gradient plate);
//                     glyph layer alone (+ white-recolored dark glyph
//                     for monochrome-dark marks via
//                     opacity-specializations)
//
// Split rules (MEASURED by packages/engine/tools/probe-dark-tint*.py,
// Icon Composer 2.0 — see the pipeline/README.md ledger):
//   - ictool's Dark rendition always darkens the canvas (matching the
//     explicit gray:0.192->0.078 pin), but auto-tints a glyph with the
//     former background color ONLY when the layer is an SVG, has NO
//     opacity-specializations (even {value:1, dark:1} disables it),
//     every visible pixel is near-white (luminance >= ~0.85), and the
//     canvas DEFAULT fill has a channel above ~0.2. The tint samples
//     the default fill per-pixel along its gradient;
//     fill-specializations never gate it.
//   - So white glyphs must ship as a single bare SVG layer. Any twin
//     layer carrying opacity-specializations kills the tint — the old
//     "pin the glyph on dim backgrounds" twin was exactly the
//     white-on-gray dark-rendition bug.
//   - Monochrome-dark glyphs never auto-tint (they fail the near-white
//     gate); they get an explicit dark twin recolored to the background
//     color — the same convention iOS shows (dark canvas, glyph tinted
//     in the former background). Untintable backgrounds (max channel
//     <= 0.2) fall back to a white twin.
//   - Knockout designs (glyph punched out of an overlay above a white
//     base) are unsplittable: near-full glyph coverage detects them.
//   - A gradient plate (fill="url(#…)") is lifted only when it is a
//     vertical, full-height, two-stop, opaque, untransformed
//     linearGradient: ictool IGNORES the canvas fill's orientation and
//     always paints top->bottom (fill-orientation law, re-measured
//     2026-09-14), so any other geometry would render wrongly and is
//     refused with a reason instead. The auto-tint then samples the
//     plate's own two stops per-pixel — MEASURED on rss: dark arcs
//     read (226,108,45)/(249,156,58). Stacked plates: the topmost
//     opaque one shows, so it wins and the ones beneath are dropped.
//
// The quality gate (MEASURED 2026-09-13 — see the pipeline/README.md
// ledger entry "The P3 reference-raster trap"):
//   - The REFERENCE raster is rendered by headless Chrome, never by
//     sharp/librsvg. librsvg paints `color(display-p3 …)` as fully
//     TRANSPARENT, so a P3 icon's reference came back with the
//     background missing (icatcher: opaque coverage 0.29 where the
//     artwork declares a full-bleed square) and the gate scored the
//     honest SVG bundle at RMSE 75.66 — silently diverting it to
//     flat-svg-browser and costing it its dark rendition. Chrome is
//     already this script's fallback rasterizer and its declared
//     ground truth; using it for the reference too means the gate
//     compares ictool against the very render the fallback would ship.
//   - The comparison is done in sRGB. ictool renders P3-CODED pixels
//     (icatcher's canvas: 42,86,167 = the declared display-p3 numbers
//     verbatim); Chrome screenshots are sRGB-coded and untagged (the
//     same blue: 21,87,173). Comparing those raw is apples-to-oranges
//     and scored 8.82 — still over the default threshold 8. Converting
//     the ictool side P3->sRGB with the delivery path's own
//     withIccProfile("srgb") scores 2.95. `--force-color-profile=
//     display-p3` does NOT make Chrome emit P3 pixels (measured:
//     byte-identical output), so sRGB — the delivery space — is the
//     only apples-to-apples frame.
//   - assertReferenceSane() ABORTS the whole run if the reference
//     raster is implausible (an all-but-empty raster, or missing the
//     full-bleed background the SVG declares). A quality gate may
//     divert a genuinely-bad SVG; a blind rasterizer must not. This
//     error is fatal, never a fall-through to the raster path.
//   - droppedFilterCheck() is a DETERMINISTIC divert that does not go
//     through the RMSE at all. ictool's SVG filter support is partial
//     and primitive-dependent (MEASURED 2026-09-13 — see the ledger
//     entry "ictool's partial SVG filter support"): it honours
//     feGaussianBlur / feOffset / feFlood+feBlend — on <path> elements
//     only (dropped on <g>), with primitive lengths read in ROOT viewBox
//     units regardless of ancestor transforms; measured 2026-09-14, see
//     the ledger's "antennapod: rebuilt from github.com/AntennaPod/
//     branding" — and both implicit
//     and named primitive chains, but it renders tunestr's committed
//     drop-shadow filter as a NO-OP — its render is bit-identical
//     (RMSE 0.000) with and without the `filter="url(#…)"` reference,
//     where Chrome's moves 13.93. A dropped filter is silent: a
//     subtle one (a soft shadow, a slight inner glow) would score
//     under the threshold and ship as `flat-svg` with the artwork's
//     effect simply missing. So when the artwork references a filter,
//     the script renders ictool BOTH ways: identical output + a
//     Chrome reference that does move = ictool dropped it = raster.
//     The check is silent on icons whose filters ictool actually
//     renders, so it costs no dark renditions it needn't.
//
// Usage:
//   node pipeline/build-svg-icons.mjs [--all] [--only <id>]
//     [--threshold 8] [--force-raster <id,...>] [--browser <id,...>]
//     [--no-split] [--split-existing]
//   --all             include inactive platforms
//   --threshold       central-RMSE ceiling (default 8) above which the
//                     SVG layer is rejected for a Chrome raster. It is
//                     NOT a workaround for a bad reference render — a
//                     raised threshold used to be the only way to keep
//                     a P3 icon's SVG bundle, and that workaround was
//                     load-bearing and invisible. Fixed at the root;
//                     leave this alone.
//   --browser         skip the SVG layer for these ids, go straight to
//                     a Chrome raster
//   --no-split        build single-layer bundles only
//   --split-existing  also (re-)attempt the split on bundles already
//                     built as flat-svg or flat-svg-split (not just
//                     ones built this run)
//
// Review sheets for visual QA:
//   /tmp/svg-icons-review.png      light renders of built bundles
//   /tmp/dark-variants-review.png  light|dark pairs of split bundles

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { readPlatforms } from "./lib.mjs";

// Standalone Icon Composer, else the copy bundled inside Xcode.
const ICTOOL = [
  "/Applications/Icon Composer.app/Contents/Executables/ictool",
  "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool",
].find(existsSync);
if (!ICTOOL) throw new Error("Install Icon Composer or Xcode to render icon bundles");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const CANVAS = 1024;
const DARK_GRADIENT = {
  "linear-gradient": ["gray:0.19200,1.00000", "gray:0.07800,1.00000"],
  orientation: { start: { x: 0.5, y: 0 }, stop: { x: 0.5, y: 1 } },
};

const args = process.argv.slice(2);
const flag = (name) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : null;
const includeInactive = args.includes("--all");
const only = flag("--only");
const THRESHOLD = Number(flag("--threshold") ?? 8);
const forceRaster = new Set((flag("--force-raster") ?? "").split(",").filter(Boolean));
const forceBrowser = new Set((flag("--browser") ?? "").split(",").filter(Boolean));
const doSplit = !args.includes("--no-split");
const splitExisting = args.includes("--split-existing");

const work = "/tmp/svg-icons-work";
mkdirSync(work, { recursive: true });

// ------------------------------------------------------------ helpers

function bundleName(name) {
  return name.replace(/[^A-Za-z0-9]/g, "") + ".icon";
}

function viewBoxSize(svg) {
  const m = svg.match(/viewBox=["']\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
  if (!m) throw new Error("no viewBox");
  const w = Number(m[1]);
  if (Number(m[2]) !== w) throw new Error(`non-square viewBox ${m[1]}x${m[2]}`);
  return w;
}

function ictoolRender(bundle, out, size, rendition = "Default") {
  execFileSync(ICTOOL, [
    bundle, "--export-image", "--output-file", out, "--platform", "macOS",
    "--rendition", rendition, "--width", String(size), "--height",
    String(size), "--scale", "1",
  ]);
}

// A rasterizer that silently misread the source — not an icon that
// merely scored badly. Fatal: it escapes the per-platform catch so the
// run stops instead of quietly shipping a raster.
class RasterizerError extends Error {}

// Browser-grade SVG rasterization via headless Chrome. Handles what
// neither ictool nor librsvg can: foreignObject (Figma conic-gradient
// exports), color(display-p3 ...) fills, invalid-but-browser-tolerated
// markup like stop-color="none". This is the ONLY SVG rasterizer in
// this script — sharp/librsvg is a comparison tool, never a renderer
// (see the header's quality-gate note).
function chromeRasterize(svgText, outPng, size) {
  const dir = join(work, `chrome-${Math.floor(Math.random() * 1e9)}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "icon.svg"), svgText);
  writeFileSync(
    join(dir, "wrap.html"),
    `<!doctype html><html><head><style>html,body{margin:0;padding:0}img{width:${size}px;height:${size}px;display:block}</style></head><body><img src="icon.svg"></body></html>`
  );
  rmSync(outPng, { force: true });
  execFileSync(CHROME, [
    "--headless=new", "--disable-gpu", `--screenshot=${outPng}`,
    `--window-size=${size},${size}`, "--default-background-color=00000000",
    join(dir, "wrap.html"),
  ], { stdio: "ignore" });
  rmSync(dir, { recursive: true, force: true });
  if (!existsSync(outPng))
    throw new RasterizerError(
      `headless Chrome wrote no screenshot to ${outPng}.\n` +
        `  likely cause: ${CHROME} is missing or refused to start.\n` +
        `  fix: install Google Chrome, or run the rasterizing steps on ` +
        `the maintainer Mac.`
    );
}

/**
 * Loud guard on the reference raster. A quality gate is only meaningful
 * if the reference is a faithful render; a rasterizer that silently
 * dropped paint would fail every honest SVG bundle and divert it to a
 * raster with no dark rendition (the P3 trap — see header). Throws
 * RasterizerError, which is fatal.
 */
async function assertReferenceSane(refPng, svg, id) {
  const { data } = await sharp(refPng)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const n = data.length / 4;
  let visible = 0, opaque = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 25) visible++;
    if (data[i] > 250) opaque++;
  }
  const cov = { visible: visible / n, opaque: opaque / n };
  const why =
    `  likely cause: the rasterizer did not understand this artwork — ` +
    `most often a color syntax it silently drops (librsvg paints ` +
    `color(display-p3 …) fully transparent), a missing external ` +
    `resource, or malformed markup Chrome refused to parse.\n` +
    `  fix: render ${join("platforms", id, "icon.svg")} by hand ` +
    `(chromeRasterize) and look at it. NEVER paper over this by ` +
    `raising --threshold: the raster path skips the dark-variant ` +
    `split, so a mis-gated icon ships without a Dark rendition.`;
  if (cov.visible < 0.05)
    throw new RasterizerError(
      `${id}: reference raster is empty (visible coverage ` +
        `${cov.visible.toFixed(4)} of the canvas).\n${why}`
    );
  const fullBleed = new RegExp(
    `d="${FULL}"|<rect[^>]*\\bwidth="(?:32|100%)"[^>]*\\bheight="(?:32|100%)"`
  ).test(svg);
  if (fullBleed && cov.opaque < 0.95)
    throw new RasterizerError(
      `${id}: icon.svg declares a full-bleed background but the ` +
        `reference raster is only ${(cov.opaque * 100).toFixed(1)}% ` +
        `opaque.\n${why}`
    );
  return cov;
}

function writeSingleLayerBundle(dir, layerFile, scale) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "Assets"), { recursive: true });
  const layer = {
    "image-name": layerFile,
    name: layerFile.replace(/\.[^.]+$/, ""),
    glass: false,
  };
  if (scale && Math.abs(scale - 1) > 1e-6)
    layer.position = { scale, "translation-in-points": [0, 0] };
  writeFileSync(
    join(dir, "icon.json"),
    JSON.stringify(
      {
        groups: [
          {
            hidden: false, "blend-mode": "normal", specular: false,
            translucency: { enabled: false, value: 0 },
            layers: [layer],
          },
        ],
        "supported-platforms": { squares: "shared" },
      },
      null, 2
    ) + "\n"
  );
}

/**
 * RMSE over the central 60% square (inside the squircle mask) at 256px,
 * between an ictool render and a Chrome reference raster.
 *
 * COLOR SPACE: the two sides live in different ones. ictool emits
 * P3-coded pixels (sRGB-gamut content expressed in P3 coordinates — see
 * "Color management" in pipeline/README.md); Chrome screenshots are
 * sRGB-coded and untagged. So the ictool side goes through the delivery
 * path's own P3->sRGB conversion first, and both are compared in sRGB.
 * Measured on icatcher: 8.82 raw vs 2.95 converted — the raw number
 * alone would have failed the default threshold of 8.
 */
async function centralRmse(ictoolPng, chromeRefPng) {
  const size = 256;
  const off = Math.round(size * 0.2);
  const w = size - 2 * off;
  const region = { left: off, top: off, width: w, height: w };
  const crop = (p, toSrgb) => {
    let s = sharp(p).resize(size, size);
    // Lossless for this content; see build-assets.mjs's toSrgb.
    if (toSrgb) s = s.withIccProfile("srgb", { attach: false });
    return s.extract(region).removeAlpha().raw().toBuffer();
  };
  const [a, b] = await Promise.all([
    crop(ictoolPng, true),
    crop(chromeRefPng, false),
  ]);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / a.length);
}

/** Every `filter="url(#…)"` / `style="filter:url(#…)"` reference. */
const FILTER_REF = /\sfilter="url\(#[^)]*\)"|filter:\s*url\(#[^)]*\)\s*;?/g;

/** Whole-frame RGBA RMSE at 256px, no color conversion — both sides
 *  come from the same rasterizer, so they share a coding space. */
async function frameRmse(pngA, pngB) {
  const raw = (p) =>
    sharp(p).resize(256, 256).ensureAlpha().raw().toBuffer();
  const [a, b] = await Promise.all([raw(pngA), raw(pngB)]);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / a.length);
}

/**
 * Deterministic detector for an SVG filter that ictool silently DROPS.
 *
 * MEASURED 2026-09-13: ictool's filter support is partial and
 * primitive-dependent, so neither "filters are fine" nor "filters are
 * fatal" is true (see the header). The only reliable test is to render
 * the artwork twice and ask ictool itself: strip the filter references
 * and re-render. If ictool's output does not budge while Chrome's does,
 * ictool never applied the filter — the SVG layer cannot reproduce the
 * artwork no matter what the RMSE says, because a subtle enough effect
 * scores under the threshold and ships missing.
 *
 * Returns a reason string when the filter is dropped, else null
 * (no filters, a filter ictool honours, or a filter that is a visual
 * no-op in both rasterizers and so cannot be silently lost).
 */
async function droppedFilterCheck(id, svg, scale) {
  const refs = svg.match(FILTER_REF);
  if (!refs) return null;
  const stripped = svg.replace(FILTER_REF, "");

  const renderIctool = (text, tag) => {
    const dir = join(work, `${id}-filter-${tag}.icon`);
    writeSingleLayerBundle(dir, "icon.svg", scale);
    writeFileSync(join(dir, "Assets/icon.svg"), text);
    const png = join(work, `${id}-filter-${tag}.png`);
    ictoolRender(dir, png, 256);
    rmSync(dir, { recursive: true, force: true });
    return png;
  };
  const ictOn = renderIctool(svg, "on");
  const ictOff = renderIctool(stripped, "off");
  const refOn = join(work, `${id}-filter-ref-on.png`);
  const refOff = join(work, `${id}-filter-ref-off.png`);
  chromeRasterize(svg, refOn, 256);
  chromeRasterize(stripped, refOff, 256);

  const [ictDelta, chromeDelta] = await Promise.all([
    frameRmse(ictOn, ictOff),
    frameRmse(refOn, refOff),
  ]);
  // ictool unmoved (< 0.5) while the browser clearly moved (>= 1.0)
  // is the dropped-filter signature. A filter both rasterizers ignore
  // is decorative dead weight, not a silent loss.
  if (ictDelta < 0.5 && chromeDelta >= 1)
    return (
      `ictool DROPS this artwork's filter — its render is unchanged ` +
      `(RMSE ${ictDelta.toFixed(3)}) with the ${refs.length} ` +
      `filter reference(s) stripped, while Chrome's moves ` +
      `${chromeDelta.toFixed(2)}`
    );
  return null;
}

// ----------------------------------------------------- split machinery

function parseColor(s) {
  let m = s.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const [r, g, b] = [0, 2, 4].map((i) =>
      (parseInt(m[1].slice(i, i + 2), 16) / 255).toFixed(5)
    );
    return `srgb:${r},${g},${b},1.00000`;
  }
  m = s.match(/^#([0-9a-f]{3})$/i);
  if (m) {
    const [r, g, b] = [...m[1]].map((c) =>
      (parseInt(c + c, 16) / 255).toFixed(5)
    );
    return `srgb:${r},${g},${b},1.00000`;
  }
  m = s.match(/^color\(display-p3\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/);
  if (m)
    return `display-p3:${(+m[1]).toFixed(5)},${(+m[2]).toFixed(5)},${(+m[3]).toFixed(5)},1.00000`;
  if (s === "white") return "srgb:1.00000,1.00000,1.00000,1.00000";
  if (s === "black") return "srgb:0.00000,0.00000,0.00000,1.00000";
  return null;
}

const FULL = String.raw`[Mm]0[ ,]0\s*h\s*32\s*v\s*32\s*[Hh]0\s*[zZ]`;

function svgAttrs(s) {
  const attrs = {};
  for (const m of s.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[m[1]] = m[2];
  return attrs;
}

/** SVG length -> fraction of `scale` (percentages are of 100). */
function fraction(v, dflt, scale) {
  if (v == null) return dflt;
  const m = String(v).trim().match(/^([+-]?[\d.]+)(%?)$/);
  if (!m) return NaN;
  return m[2] ? +m[1] / 100 : +m[1] / scale;
}

/**
 * Resolve a plate's `fill="url(#id)"` to canvas stops. Returns
 * { stops: [top, bottom] } or { reason } — never a guess.
 *
 * Only a VERTICAL, full-height, two-stop, fully opaque, untransformed
 * <linearGradient> qualifies. That is not a temporary narrowing: ictool
 * IGNORES the canvas fill's `orientation` and always paints a
 * linear-gradient top-to-bottom over the full canvas (the
 * fill-orientation law — MEASURED, see the pipeline/README.md ledger;
 * re-measured 2026-09-14: diagonal, horizontal and vertical
 * orientations render byte-for-byte alike). A horizontal or diagonal
 * plate lifted into the canvas would render as the wrong gradient, so
 * it is refused here and stays a full-bleed layer.
 */
function resolveGradientFill(svg, id) {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const lin = svg.match(
    new RegExp(`<linearGradient\\b([^>]*\\bid="${esc}"[^>]*)>([\\s\\S]*?)</linearGradient>`)
  );
  if (!lin) {
    if (new RegExp(`<radialGradient\\b[^>]*\\bid="${esc}"`).test(svg))
      return { reason: `radial gradient #${id}` };
    return { reason: `no <linearGradient id="${id}"> def` };
  }
  const attrs = svgAttrs(lin[1]);
  if (attrs.gradientTransform)
    return { reason: `gradient #${id} has a gradientTransform` };
  if (attrs.href || attrs["xlink:href"])
    return { reason: `gradient #${id} inherits via href` };
  const stops = [...lin[2].matchAll(/<stop\b([^>]*?)\/?>/g)].map((m) =>
    svgAttrs(m[1])
  );
  if (stops.length !== 2)
    return { reason: `gradient #${id} has ${stops.length} stops (need 2)` };
  const colors = [];
  for (const [i, s] of stops.entries()) {
    const off = fraction(s.offset, 0, 1);
    if (Math.abs(off - i) > 1e-6)
      return { reason: `gradient #${id} stop ${i} at offset ${s.offset} (need ${i})` };
    const op = fraction(s["stop-opacity"], 1, 1);
    if (Math.abs(op - 1) > 1e-6)
      return { reason: `gradient #${id} stop ${i} has stop-opacity ${s["stop-opacity"]}` };
    const c = parseColor(s["stop-color"] ?? "");
    if (!c)
      return { reason: `gradient #${id} stop ${i} color "${s["stop-color"]}" unparsed` };
    colors.push(c);
  }
  // Geometry in canvas fractions. objectBoundingBox (the SVG default)
  // is relative to the plate, which for a full-bleed plate IS the
  // canvas; userSpaceOnUse is in viewBox units.
  const scale = attrs.gradientUnits === "userSpaceOnUse" ? viewBoxSize(svg) : 1;
  const x1 = fraction(attrs.x1, 0, scale), y1 = fraction(attrs.y1, 0, scale);
  const x2 = fraction(attrs.x2, 1, scale), y2 = fraction(attrs.y2, 0, scale);
  const near = (a, b) => Math.abs(a - b) < 1e-3;
  const geom = `x1=${attrs.x1 ?? "0"} y1=${attrs.y1 ?? "0"} x2=${attrs.x2 ?? "100%"} y2=${attrs.y2 ?? "0"}`;
  if (![x1, y1, x2, y2].every(Number.isFinite))
    return { reason: `gradient #${id} geometry unparsed (${geom})` };
  if (!near(x1, x2))
    return {
      reason:
        `gradient #${id} is not vertical (${geom}); ictool ignores ` +
        `orientation, so only a top->bottom plate can be a canvas fill`,
    };
  if (near(y1, 0) && near(y2, 1)) return { stops: insetStops(colors) };
  if (near(y1, 1) && near(y2, 0)) return { stops: insetStops([colors[1], colors[0]]) };
  return { reason: `gradient #${id} is not full-height (${geom})` };
}

/**
 * The canvas-inset law (MEASURED 2026-09-17, pipeline/README.md): ictool
 * paints a two-stop canvas linear-gradient linearly between rows 105 and
 * 919 of 1024 (t = 0.1025 → 0.8975), clamped to the end stops outside.
 * A full-height SVG plate lifted with its end colours verbatim therefore
 * renders ~10% "slower" than the flat at each end (rssradio's plate read
 * ±7/255 top and bottom). Resampling the plate's own line at those two
 * rows makes the canvas reproduce the flat's full-height ramp across the
 * central 80% exactly; only the outer 10% bands (outside the audit's
 * crop) clamp. Same colour space as the SVG's lerp (encoded).
 */
const INSET_T0 = 105 / 1024, INSET_T1 = 919 / 1024;
function insetStops([top, bottom]) {
  const parse = (c) => { const m = c.match(/^([a-z0-9-]+):([\d.]+),([\d.]+),([\d.]+),([\d.]+)$/); return m && { space: m[1], v: [+m[2], +m[3], +m[4]], a: +m[5] }; };
  const A = parse(top), B = parse(bottom);
  if (!A || !B || A.space !== B.space) return [top, bottom]; // mixed spaces: leave verbatim
  const at = (t) => `${A.space}:${A.v.map((v, i) => (v + (B.v[i] - v) * t).toFixed(5)).join(",")},${A.a.toFixed(5)}`;
  return [at(INSET_T0), at(INSET_T1)];
}

/** Drop a <linearGradient> def no longer referenced by the glyph. */
function dropUnusedGradientDef(svg, id) {
  if (svg.includes(`url(#${id})`)) return svg;
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return svg
    .replace(
      new RegExp(`<linearGradient\\b[^>]*\\bid="${esc}"[^>]*>[\\s\\S]*?</linearGradient>`),
      ""
    )
    .replace(/<defs>\s*<\/defs>/, "");
}

// Detect + strip a leading full-canvas background. Two patterns:
//   A: <path fill="C" d="M0 0h32v32H0z"/> (repeated paints all belong
//      to the background stack; the TOPMOST opaque plate is the one
//      that shows, so the LAST removed wins and anything fully covered
//      beneath it is discarded). C may be a solid color or a
//      url(#…) vertical two-stop linearGradient (resolveGradientFill).
//   B: podcastindex-style defs path with fill, painted by a <use> at
//      the head of the clip group (never touch the clipPath's <use>)
// Returns { stops: [top, bottom], glyphSvg }, { reason } when a
// gradient plate was found but cannot be lifted honestly, or null.
function splitBackground(svg) {
  let stops = null;
  let out = svg;
  for (let i = 0; i < 3; i++) {
    const re = new RegExp(
      `<(?:path|rect)\\s+fill="([^"]+)"(?:\\s+fill-opacity="1")?\\s+d="${FULL}"\\s*/>`
    );
    const m = out.match(re);
    if (!m) break;
    const c = parseColor(m[1]);
    const u = c ? null : m[1].match(/^url\(#([^)]+)\)$/);
    if (c) stops = [c, c];
    else if (u) {
      const g = resolveGradientFill(svg, u[1]);
      if (g.reason) return { reason: g.reason };
      stops = g.stops;
    } else break;
    out = out.replace(m[0], "");
    if (u) out = dropUnusedGradientDef(out, u[1]);
  }
  if (stops) return { stops, glyphSvg: out };
  const m = svg.match(
    new RegExp(
      `<path id="([^"]+)" fill="([^"]+)"[^>]*d="${FULL}"[^>]*/>[\\s\\S]*?<use href="#\\1"\\s*/>`
    )
  );
  if (m) {
    const c = parseColor(m[2]);
    if (c) {
      const painted = svg.replace(
        new RegExp(`(<g clip-path="[^"]*">)\\s*<use href="#${m[1]}"\\s*/>`),
        "$1"
      );
      if (painted !== svg) return { stops: [c, c], glyphSvg: painted };
    }
  }
  return null;
}

/** Mean of two ic colors in the same space (for a gradient's twin tint). */
function meanColor(a, b) {
  const pa = a.match(/^([a-z0-9-]+):([\d.]+),([\d.]+),([\d.]+)/);
  const pb = b.match(/^([a-z0-9-]+):([\d.]+),([\d.]+),([\d.]+)/);
  if (!pa || !pb || pa[1] !== pb[1]) return a;
  const mid = [2, 3, 4].map((i) => ((+pa[i] + +pb[i]) / 2).toFixed(5));
  return `${pa[1]}:${mid.join(",")},1.00000`;
}

/** Coverage-weighted mean luminance + saturation of visible pixels. */
async function glyphStats(png) {
  const { data } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let n = 0, luma = 0, sat = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 25) {
      n++;
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      luma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const mx = Math.max(r, g, b);
      sat += mx === 0 ? 0 : (mx - Math.min(r, g, b)) / mx;
    }
  }
  return {
    luma: n ? luma / n : 255,
    sat: n ? sat / n : 0,
    coverage: n / (data.length / 4),
  };
}

/**
 * Recolor dark fills for the dark-appearance glyph twin. `css` is the
 * former background color (Apple's dark-icon tint convention), or
 * white when the background is untintable.
 */
function retintDark(svg, css) {
  return svg
    .replace(/fill="#([0-4][0-9a-f]{2}|[0-4][0-9a-f]{5})"/gi, `fill="${css}"`)
    .replace(/fill="(black|#000|#000000)"/gi, `fill="${css}"`)
    .replace(/stroke="(black|#000|#000000)"/gi, `stroke="${css}"`);
}

/** ic color ("srgb:r,g,b,a" / "display-p3:...") -> CSS color. */
function cssColor(icColor) {
  const m = icColor.match(/^([a-z0-9-]+):([\d.]+),([\d.]+),([\d.]+)/);
  if (!m) return null;
  const [r, g, b] = [+m[2], +m[3], +m[4]];
  if (m[1] === "display-p3") return `color(display-p3 ${r} ${g} ${b})`;
  const h = (v) => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/**
 * Attempt the background/glyph split on a platform's bundle.
 * Returns "split" | a skip-reason string.
 */
async function trySplit(id, dir, meta) {
  const b = meta.liquidGlass.bundles[0];
  const svg = readFileSync(join(dir, "icon.svg"), "utf8");
  const split = splitBackground(svg);
  if (!split) return "no-detectable-bg";
  if (split.reason) return `unsplittable-gradient-plate: ${split.reason}`;

  const glyphPng = join(work, `${id}-glyph.png`);
  chromeRasterize(split.glyphSvg, glyphPng, 256);
  const { luma, sat, coverage } = await glyphStats(glyphPng);
  if (coverage > 0.65) return "knockout-or-leftover-bg";
  const needsWhiteGlyph = luma < 110 && sat < 0.18 && coverage > 0.01;

  const bdir = join(dir, b.file);
  rmSync(bdir, { recursive: true, force: true });
  mkdirSync(join(bdir, "Assets"), { recursive: true });
  writeFileSync(join(bdir, "Assets/icon.svg"), split.glyphSvg);
  // White glyphs MUST stay a single bare SVG layer: ictool's dark
  // derivation tints them with the canvas default fill, and any twin
  // layer / opacity-specialization disables that tint (measured law —
  // see header). Dark monochrome glyphs never auto-tint, so they get
  // an explicit dark twin recolored to the former background color
  // (white if the background is untintable: max channel <= 0.2). A
  // gradient plate's twin is tinted with the mean of its two stops —
  // a flat recolor has one color to give, and the mean is the honest
  // summary of a linear ramp.
  const [top, bottom] = split.stops;
  const twinBase = top === bottom ? top : meanColor(top, bottom);
  const cm = twinBase.match(/^[a-z0-9-]+:([\d.]+),([\d.]+),([\d.]+)/);
  const bgMax = cm ? Math.max(+cm[1], +cm[2], +cm[3]) : 1;
  // Dark twin, in the format's own terms (measured 2026-09-17, ledger
  // "Two Icon Composer forms"): a MONOCHROME glyph gets a layer
  // `fill-specializations` dark solid — the format repaints the whole
  // silhouette, no second file, and an explicit dark fill beats the
  // near-white auto-tint with no opacity guard needed; a MIXED-tone glyph
  // keeps a retinted icon-dark.svg, swapped in by
  // `image-name-specializations` on the same layer, with the {1, dark 1}
  // tint guard Icon Composer writes (a near-white dark asset would
  // otherwise be auto-tinted — measured on curiocaster/goodpods).
  const layers = [];
  const base = {
    "image-name": "icon.svg", name: "icon", glass: false,
    position: { scale: 32, "translation-in-points": [0, 0] },
  };
  if (needsWhiteGlyph) {
    const twinColor = bgMax > 0.2 ? cssColor(twinBase) : "#ffffff";
    // What matters is whether the DARK twin is one paint (a two-tone
    // light glyph whose dark twin comes out all white — podstation — is
    // still one repaint), so count paints in retintDark's output.
    const twinSvg = retintDark(split.glyphSvg, twinColor);
    const norm = (v) => {
      const m = v.trim().toLowerCase().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
      if (!m) return v.trim().toLowerCase();
      const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
      return "#" + h;
    };
    const paints = new Set(
      [...twinSvg.matchAll(/(?:fill|stroke|stop-color)="([^"]+)"/g)]
        .map((m) => norm(m[1]))
        .filter((v) => v !== "none" && !v.startsWith("url("))
    );
    const monochrome = paints.size === 1 && !/<(?:linear|radial)Gradient/.test(twinSvg);
    if (monochrome) {
      const [paint] = paints;
      const twinFill =
        paint === norm(twinColor) && bgMax > 0.2
          ? twinBase
          : "srgb:" + [1, 3, 5].map((i) => (parseInt(paint.slice(i, i + 2), 16) / 255).toFixed(5)).join(",") + ",1.00000";
      layers.push({
        ...base,
        "fill-specializations": [{ appearance: "dark", value: { solid: twinFill } }],
      });
    } else {
      writeFileSync(join(bdir, "Assets/icon-dark.svg"), twinSvg);
      const { "image-name": light, ...rest } = base;
      layers.push({
        "image-name-specializations": [
          { value: light }, { appearance: "dark", value: "icon-dark.svg" },
        ],
        ...rest,
        "opacity-specializations": [{ value: 1 }, { appearance: "dark", value: 1 }],
      });
    }
  } else layers.push(base);
  // A solid plate is a two-equal-stop gradient; a gradient plate ships
  // its own two stops. Either way the orientation is the only one
  // ictool honors (top->bottom; fill-orientation law).
  const canvas = {
    "linear-gradient": [top, bottom],
    orientation: { start: { x: 0.5, y: 0 }, stop: { x: 0.5, y: 1 } },
  };
  writeFileSync(
    join(bdir, "icon.json"),
    JSON.stringify(
      {
        fill: {
          ...canvas,
          "fill-specializations": [
            { value: canvas },
            { appearance: "dark", value: DARK_GRADIENT },
          ],
        },
        groups: [
          {
            hidden: false, "blend-mode": "normal", specular: false,
            translucency: { enabled: false, value: 0 },
            layers,
          },
        ],
        "supported-platforms": { squares: "shared" },
      },
      null, 2
    ) + "\n"
  );
  ictoolRender(bdir, join(work, `${id}-light.png`), 256, "Default");
  ictoolRender(bdir, join(work, `${id}-dark.png`), 256, "Dark");
  b.source = "flat-svg-split";
  writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
  return "split";
}

// -------------------------------------------------------------- build

const buildTargets = readPlatforms().filter(({ id, dir, meta }) => {
  if (only && id !== only) return false;
  if ((meta.liquidGlass?.bundles ?? []).length > 0) return false;
  if (!includeInactive && meta.active === false) return false;
  return existsSync(join(dir, "icon.svg"));
});

console.log(`${buildTargets.length} platforms to build\n`);
const results = [];

for (const { id, dir, meta } of buildTargets) {
  const svgPath = join(dir, "icon.svg");
  const svg = readFileSync(svgPath, "utf8");
  const bname = bundleName(meta.name);
  const bdir = join(dir, bname);
  let source = "flat-svg";
  let rmse = null;
  let dropped = null;

  try {
    if (!forceRaster.has(id) && !forceBrowser.has(id)) {
      const vb = viewBoxSize(svg);
      writeSingleLayerBundle(bdir, "icon.svg", CANVAS / vb);
      cpSync(svgPath, join(bdir, "Assets/icon.svg"));
      const render = join(work, `${id}-ictool.png`);
      ictoolRender(bdir, render, 256);
      // Chrome, not sharp/librsvg — librsvg drops color(display-p3 …)
      // entirely, which turned this gate into a silent raster diversion
      // (see the header's quality-gate note).
      const ref = join(work, `${id}-ref.png`);
      chromeRasterize(svg, ref, 256);
      await assertReferenceSane(ref, svg, id);
      rmse = await centralRmse(render, ref);
      // Independent of the score: a filter ictool never applied is a
      // silent loss the RMSE can miss when the effect is subtle.
      dropped = await droppedFilterCheck(id, svg, CANVAS / vb);
      if (dropped) console.log(`  ${id}: ${dropped}`);
    }
    if (forceRaster.has(id) || forceBrowser.has(id) || dropped || rmse > THRESHOLD) {
      // The browser is ground truth for these SVGs — ictool and librsvg
      // each mangle different subsets of modern SVG.
      source = "flat-svg-browser";
      const png = join(work, `${id}-1024.png`);
      chromeRasterize(svg, png, CANVAS);
      writeSingleLayerBundle(bdir, "light.png", null);
      cpSync(png, join(bdir, "Assets/light.png"));
      ictoolRender(bdir, join(work, `${id}-ictool.png`), 256);
    }
    meta.liquidGlass = {
      bundles: [
        { slug: id, title: meta.name, variant: null, file: bname, source },
      ],
    };
    writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
    results.push({
      id, source, rmse: rmse == null ? null : +rmse.toFixed(2),
      ...(dropped ? { divert: "dropped-filter" } : {}),
    });
    console.log(
      `ok ${id} (${source}${rmse != null ? `, rmse ${rmse.toFixed(2)}` : ""}` +
        `${dropped ? ", diverted: ictool dropped the artwork's filter" : ""})`
    );
  } catch (e) {
    rmSync(bdir, { recursive: true, force: true });
    // A broken rasterizer is not a per-icon failure to shrug off: every
    // later icon would be gated against garbage too, and the raster
    // fallback would quietly swallow them all. Stop the run.
    if (e instanceof RasterizerError) {
      console.error(`\nABORT — reference rasterizer failed.\n${e.message}\n`);
      process.exit(1);
    }
    results.push({ id, source: "FAILED", error: String(e.message).slice(0, 90) });
    console.error(`FAIL ${id}: ${e.message}`);
  }
}

// -------------------------------------------------------- split pass

const splitResults = [];
if (doSplit) {
  const builtIds = new Set(
    results.filter((r) => r.source === "flat-svg").map((r) => r.id)
  );
  // --split-existing also re-runs the split on bundles already split
  // (flat-svg-split), regenerating their icon.json from icon.svg.
  const splittable = splitExisting
    ? ["flat-svg", "flat-svg-split"]
    : ["flat-svg"];
  for (const { id, dir, meta } of readPlatforms()) {
    if (only && id !== only) continue;
    const b = meta.liquidGlass?.bundles?.[0];
    if (!b || !splittable.includes(b.source) || meta.liquidGlass.bundles.length > 1)
      continue;
    if (!splitExisting && !builtIds.has(id)) continue;
    try {
      const outcome = await trySplit(id, dir, meta);
      splitResults.push({ id, outcome });
      console.log(`split ${id}: ${outcome}`);
    } catch (e) {
      if (e instanceof RasterizerError) {
        console.error(`\nABORT — glyph rasterizer failed.\n${e.message}\n`);
        process.exit(1);
      }
      splitResults.push({ id, outcome: `FAILED: ${e.message}` });
      console.error(`split FAIL ${id}: ${e.message}`);
    }
  }
}

// ------------------------------------------------------ review sheets

async function sheet(cells, out, cols) {
  const cell = 256;
  const rows = Math.ceil(cells.length / cols);
  await sharp({
    create: {
      width: cols * cell, height: rows * cell, channels: 4,
      background: { r: 128, g: 128, b: 128, alpha: 1 },
    },
  })
    .composite(
      cells.map((input, i) => ({
        input, left: (i % cols) * cell, top: Math.floor(i / cols) * cell,
      }))
    )
    .png()
    .toFile(out);
}

const okIds = results.filter((r) => r.source !== "FAILED").map((r) => r.id);
if (okIds.length) {
  const cols = Math.ceil(Math.sqrt(okIds.length));
  await sheet(
    okIds.map((id) => join(work, `${id}-ictool.png`)),
    "/tmp/svg-icons-review.png",
    cols
  );
  console.log(`\nlight review: /tmp/svg-icons-review.png (${cols} per row)`);
  console.log(okIds.join(", "));
}
const splitIds = splitResults
  .filter((r) => r.outcome === "split")
  .map((r) => r.id);
if (splitIds.length) {
  await sheet(
    splitIds.flatMap((id) => [
      join(work, `${id}-light.png`),
      join(work, `${id}-dark.png`),
    ]),
    "/tmp/dark-variants-review.png",
    6
  );
  console.log(`\ndark pairs review: /tmp/dark-variants-review.png`);
  console.log(splitIds.join(", "));
}

console.log(
  `\nbuilt: ${results.filter((r) => r.source === "flat-svg").length} svg, ` +
    `${results.filter((r) => r.source === "flat-svg-browser").length} browser, ` +
    `${results.filter((r) => r.source === "FAILED").length} failed; ` +
    `split: ${splitIds.length} of ${splitResults.length} attempted`
);
