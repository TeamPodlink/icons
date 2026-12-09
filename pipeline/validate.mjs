// Structural validation for PRs — runs on any platform (no ictool).
// Rendering/visual verification happens on a maintainer's Mac at release.
//
// Usage: node pipeline/validate.mjs

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { bundleHash, readPlatforms, root } from "./lib.mjs";
import { staleBrandEffects, unmarkedEffects } from "./glass-markers.mjs";
import { specularRimProblems } from "./specular-rim-check.mjs";

const BUNDLE_SIZE_CAP = 8 * 1024 * 1024; // 8 MB per .icon bundle
const categoryIds = new Set(
  JSON.parse(readFileSync(join(root, "packages/icons/src/data/platform-categories.json"), "utf8"))
    .map(({ id }) => id)
);
const errors = [];
const err = (m) => errors.push(m);

function dirSize(p) {
  let total = 0;
  for (const e of readdirSync(p, { withFileTypes: true })) {
    const f = join(p, e.name);
    total += e.isDirectory() ? dirSize(f) : statSync(f).size;
  }
  return total;
}

const platforms = readPlatforms();
// Platforms whose icon.svg provenance could not be established (audit
// of 2026-12-06): mostly v0.1.0 Figma exports with no recorded source,
// or marks matching only simple-icons / Wikimedia copies rather than a
// brand-hosted file. Settle one (official or drawn) and remove it here;
// nothing new may join this list.
const PROVENANCE_UNKNOWN = new Set([
  "audacy", "curiocaster", "facebook", "gaana", "greatpods", "instagram",
  "linkedin", "podchaser", "podengine", "podfriend", "podkicker", "podlp",
  "podstation", "rephonic", "rumble", "siriusxm", "subscribebyemail",
  "subscribeonandroid", "tiktok", "truefans", "tunestr", "x", "youtube",
]);

const slugs = new Set();
let bundleCount = 0;

for (const { id, dir, meta } of platforms) {
  if (!/^[a-z0-9]+$/.test(id)) err(`${id}: folder name must be flat lowercase alphanumeric`);
  if (!meta.name) err(`${id}: meta.json missing "name"`);
  if (!Array.isArray(meta.categories) || meta.categories.length === 0) {
    err(`${id}: categories must be a non-empty array`);
  } else {
    if (new Set(meta.categories).size !== meta.categories.length)
      err(`${id}: categories must not contain duplicates`);
    for (const category of meta.categories)
      if (!categoryIds.has(category)) err(`${id}: unknown category ${JSON.stringify(category)}`);
  }
  if (meta.url && !/^https:\/\//.test(meta.url)) err(`${id}: url must be https`);
  // added: the platform's first-addition date from git history. Drives
  // the site's "Sort by latest".
  if (!meta.added) err(`${id}: meta.json missing "added" (YYYY-MM-DD first-addition date)`);
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.added))
    err(`${id}: added must be a YYYY-MM-DD date, got ${JSON.stringify(meta.added)}`);
  if (existsSync(join(dir, "icon-circle.svg")))
    err(`${id}/icon-circle.svg: remove retired artwork`);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (/^badge.*\.svg$/i.test(entry.name))
      err(`${id}/${entry.name}: remove retired artwork`);
    if (entry.isDirectory() && entry.name.endsWith(".icon") && existsSync(join(dir, entry.name, "circle-layout.json")))
      err(`${id}/${entry.name}/circle-layout.json: remove retired layout`);
  }
  // XML forbids "--" inside a comment; librsvg and Chrome refuse the whole
  // file, so a chatty header comment silently blanks an icon on the site.
  for (const f of ["icon.svg", "icon-square.svg", "icon-superellipse.svg", "icon-ios.svg"]) {
    const fp = join(dir, f);
    if (!existsSync(fp)) continue;
    for (const m of readFileSync(fp, "utf8").matchAll(/<!--([\s\S]*?)-->/g))
      if (m[1].includes("--")) err(`${id}/${f}: "--" inside an XML comment (invalid XML; renderers reject the file)`);
    // Glass-approximation effects must be marked so the flat variant drops them.
    for (const problem of unmarkedEffects(id, readFileSync(fp, "utf8"))) err(`${id}/${f}: ${problem}`);
  }
  if (meta.flatSource !== undefined && !["official", "drawn"].includes(meta.flatSource))
    err(`${id}: flatSource must be "official" or "drawn", got ${JSON.stringify(meta.flatSource)}`);
  // Provenance and the website link are required for every active
  // platform: the site's "traced" and "missing url" lenses read them, and
  // a platform synced in without them (2026-11-29) went unnoticed.
  if (meta.active !== false && existsSync(join(dir, "icon.svg")) && meta.flatSource === undefined && !PROVENANCE_UNKNOWN.has(id))
    err(`${id}: active platform with icon.svg needs flatSource ("official" | "drawn")`);
  if (meta.active !== false && !meta.url)
    err(`${id}: active platform needs url`);
  // deprecated: scheduled for removal in the next major @podlink/icons
  // release (issue #14). A deprecated platform is never offered as live.
  if (meta.deprecated !== undefined) {
    const d = meta.deprecated;
    if (!d || typeof d !== "object" || !/^\d+\.\d+\.\d+$/.test(d.since ?? "") || !d.reason)
      err(`${id}: deprecated must be { since: "x.y.z", reason: "..." }`);
    if (meta.active !== false) err(`${id}: a deprecated platform must be active: false`);
  }

  for (const b of meta.liquidGlass?.bundles ?? []) {
    bundleCount++;
    const bid = `${id}/${b.slug ?? "<missing slug>"}`;
    for (const field of ["slug", "title", "file"])
      if (b[field] == null) err(`${bid}: bundle missing "${field}"`);
    if (b.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.slug))
      err(`${bid}: bundle slug must be kebab-case`);
    if (b.slug && !b.slug.startsWith(id))
      err(`${bid}: bundle slug must start with the platform id`);
    if (slugs.has(b.slug)) err(`${bid}: duplicate bundle slug`);
    slugs.add(b.slug);

    if (b.appStoreCountry != null && (!b.appStoreId || !/^[a-z]{2}$/.test(b.appStoreCountry)))
      err(`${bid}: appStoreCountry requires appStoreId and a two-letter lowercase country code`);

    const bundle = join(dir, b.file ?? "");
    if (!existsSync(bundle)) {
      err(`${bid}: bundle dir not found: ${b.file}`);
      continue;
    }
    // renderHash covers the whole source bundle used for the render.
    if (!b.renderHash)
      err(`${bid}: never rendered (no renderHash) — run node pipeline/build-assets.mjs --only ${b.slug}`);
    else if (b.renderHash !== bundleHash(bundle))
      err(`${bid}: bundle changed since its last render — run node pipeline/build-assets.mjs --only ${b.slug}`);
    const size = dirSize(bundle);
    if (size > BUNDLE_SIZE_CAP)
      err(`${bid}: bundle is ${(size / 1e6).toFixed(1)} MB (cap 8 MB)`);

    const iconJsonPath = join(bundle, "icon.json");
    if (!existsSync(iconJsonPath)) {
      err(`${bid}: bundle has no icon.json`);
      continue;
    }
    let doc;
    try {
      doc = JSON.parse(readFileSync(iconJsonPath, "utf8"));
    } catch (e) {
      err(`${bid}: icon.json does not parse (${e.message})`);
      continue;
    }
    if (doc["supported-platforms"]?.circles !== undefined)
      err(`${bid}: remove retired circle support from icon.json`);
    const assets = new Set(
      existsSync(join(bundle, "Assets")) ? readdirSync(join(bundle, "Assets")) : []
    );
    // A layer names its asset with `image-name`, or per appearance with
    // `image-name-specializations` [{value}, {appearance:"dark", value}]
    // (Icon Composer's own form for a light/dark asset swap — measured
    // pixel-identical to the two-layer opacity twin, ledger 2026-09-17).
    const layerFiles = (doc.groups ?? []).flatMap((g) =>
      (g.layers ?? []).flatMap((l) => {
        const specs = l["image-name-specializations"];
        if (specs && !specs.some((s) => !s.appearance))
          err(`${bid}: layer "${l.name}" image-name-specializations lacks an unqualified (light) entry`);
        if (!l["image-name"] && !specs)
          err(`${bid}: layer "${l.name}" names no asset (image-name or image-name-specializations)`);
        return [
          ...(l["image-name"] ? [l["image-name"]] : []),
          ...((specs ?? []).map((s) => s.value)),
        ];
      })
    );
    for (const file of layerFiles)
      if (!assets.has(file)) err(`${bid}: layer asset missing: Assets/${file}`);

    // The recorded `source` must match what the bundle actually holds.
    // build-svg-icons.mjs picks between an SVG-layer bundle and a
    // Chrome-raster fallback on a measured RMSE gate, and only the SVG
    // modes go through the dark-variant split — so a bundle that says
    // flat-svg-split while holding a PNG is an icon that silently lost
    // its Dark rendition. (That regression was real: a rasterizer blind
    // to color(display-p3 …) scored honest SVG bundles at RMSE 75-164
    // and diverted them. Fixed at the root 2026-09-13; this is the
    // structural backstop. See the pipeline/README.md ledger.)
    const SVG_LAYER_SOURCES = ["flat-svg", "flat-svg-split", "official-svg"];
    const isSvg = (f) => f.toLowerCase().endsWith(".svg");
    if (SVG_LAYER_SOURCES.includes(b.source) && layerFiles.length) {
      const raster = layerFiles.filter((f) => !isSvg(f));
      if (raster.length)
        err(
          `${bid}: source "${b.source}" promises SVG layers but the bundle ` +
            `has raster layer(s): ${raster.join(", ")} — either the build ` +
            `was diverted to the raster fallback (rerun ` +
            `build-svg-icons.mjs) or the source is mislabelled`
        );
    }
    if (b.source === "flat-svg-browser" && layerFiles.some(isSvg))
      err(
        `${bid}: source "flat-svg-browser" is the raster fallback but the ` +
          `bundle has SVG layer(s): ${layerFiles.filter(isSvg).join(", ")}`
      );

    if (b.recipe) {
      if (!existsSync(join(root, `packages/engine/recipes/${b.slug}.mjs`)))
        err(`${bid}: recipe: true but no recipe module`);
      if (b.rmse == null) err(`${bid}: recipe: true but no rmse recorded`);
    }
  }
}

// The same-triple wrong-space check. An icon.svg that declares
// `color(display-p3 R G B)` whose triple is an exact n/255 in EVERY channel
// is almost certainly an sRGB value written into the wrong colour function:
// Chrome converts P3 -> sRGB and paints something the bundle never shipped.
// 164 of 168 declarations carried this signature before the 2026-09-13
// sweep, and 20 were proven wrong against their rendered masters.
//
// A real wide-gamut colour does not land on n/255 in all three channels, so
// the signature is the cheap half of the test and needs no ictool, no
// masters, and no network — which is why it can live here. The expensive
// half, deciding whether a flagged declaration is ACTUALLY wrong, needs the
// rendered master and lives in pipeline/audit-declared-colors.mjs.
//
// Everything already in the tree is allowlisted, so this is a ratchet: it
// cannot fail on existing artwork, only on newly introduced declarations.
{
  const P3 = /color\(display-p3\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g;
  const allowPath = join(root, "pipeline/p3-allowlist.json");
  const allow = existsSync(allowPath)
    ? JSON.parse(readFileSync(allowPath, "utf8")).allow ?? {}
    : {};
  for (const { id, dir } of platforms) {
    const p = join(dir, "icon.svg");
    if (!existsSync(p)) continue;
    const permitted = new Set(allow[`${id}/icon.svg`] ?? []);
    for (const m of readFileSync(p, "utf8").matchAll(P3)) {
      const v = m.slice(1, 4).map(Number);
      if (!v.every((x) => Math.abs(x * 255 - Math.round(x * 255)) <= 0.02)) continue;
      const key = v.join(" ");
      if (permitted.has(key)) continue;
      const hex = "#" + v.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
      err(
        `${id}/icon.svg: color(display-p3 ${key}) is an exact n/255 in every ` +
          `channel — the same-triple signature. Read as sRGB it is ${hex}. ` +
          `Chrome will paint a DIFFERENT colour than that. Either declare ` +
          `${hex}, or confirm it with ` +
          `\`node pipeline/audit-declared-colors.mjs --only ${id}\` and add ` +
          `it to pipeline/p3-allowlist.json`
      );
    }
  }
}

// Specular rim guard: pipeline/specular-rim-check.mjs.
{
  const exceptions = JSON.parse(readFileSync(join(root, "pipeline/specular-exceptions.json"), "utf8"));
  const known = new Set(platforms.map((p) => p.id));
  for (const id of Object.keys(exceptions))
    if (!id.startsWith("_") && !known.has(id)) err(`pipeline/specular-exceptions.json: unknown platform ${id}`);
  for (const { id, dir, meta } of platforms) {
    if (meta.active === false) continue;
    const fp = join(dir, "icon.svg");
    const svg = existsSync(fp) ? readFileSync(fp, "utf8") : null;
    for (const b of meta.liquidGlass?.bundles ?? []) {
      const iconJson = JSON.parse(readFileSync(join(dir, b.file, "icon.json"), "utf8"));
      for (const problem of specularRimProblems({ id, iconJson, svg, exception: exceptions[id] })) err(problem);
    }
  }
}

for (const problem of staleBrandEffects((id) => {
  const fp = join(root, "platforms", id, "icon.svg");
  return existsSync(fp) ? readFileSync(fp, "utf8") : null;
})) err(problem);

if (errors.length) {
  console.error(`✗ ${errors.length} problem(s):`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(`✓ ${platforms.length} platforms, ${bundleCount} liquid glass bundles validated`);
