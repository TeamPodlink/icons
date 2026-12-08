// Render the Default rendition of each Liquid Glass bundle through Apple's
// ictool. Requires macOS and Icon Composer. Use --with-dark to also render
// Dark for local inspection and refresh the bundle's hasDark metadata.
//
// Usage: node pipeline/build-assets.mjs [--only <bundle-slug>] [--with-dark]

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { bundleHash, readBundles, readPlatforms, root } from "./lib.mjs";

const ICTOOL = [
  "/Applications/Icon Composer.app/Contents/Executables/ictool",
  "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool",
].find(existsSync);
if (!ICTOOL) throw new Error("Install Icon Composer or Xcode to render icon bundles");
const OUT = join(root, "packages/refraction/assets");
const SIZES = [32, 64, 128, 256, 512];
// AVIF q60 measures both smaller AND lower-error than WebP q92 at icon sizes
// (64px, 9-master sample: RMSE 2.7 @ 1533B vs 5.7 @ 1784B — WebP's chroma
// subsampling visibly hurts the gradient squircles). WebP stays as the
// no-AVIF fallback at unchanged quality.
const FORMATS = [
  ["avif", (s) => s.avif({ quality: 60 })],
  ["webp", (s) => s.webp({ quality: 92 })],
];

const { values: { only, "with-dark": withDark } } = parseArgs({
  options: { only: { type: "string" }, "with-dark": { type: "boolean" } },
});
mkdirSync(OUT, { recursive: true });

function render(bundle, out, rendition) {
  execFileSync(ICTOOL, [
    bundle,
    "--export-image",
    "--output-file", out,
    "--platform", "macOS",
    "--rendition", rendition,
    "--width", "1024",
    "--height", "1024",
    "--scale", "1",
    // Keep delivery on the generation used for the refreshed store-material review.
    "--design-generation", "27",
  ]);
}

async function pixelsEqual(a, b) {
  const [pa, pb] = await Promise.all(
    [a, b].map((f) => sharp(f).raw().toBuffer())
  );
  return pa.equals(pb);
}

// ictool masters are Display-P3-tagged, but their content is sRGB-gamut
// color expressed in P3 coordinates (ictool composites in sRGB with
// colorimetric clipping, then encodes as P3 — measured by
// packages/engine/tools/probe-gamut.mjs). sharp neither converts nor keeps
// the profile by default, so shipped pixels were P3 numbers that browsers
// read as sRGB — desaturating every icon (up to ~110/255 per channel).
// Converting P3 -> sRGB through the embedded profile is lossless for
// in-gamut content and beats tagging every tiny file with the 536B profile.
const toSrgb = (s) => s.withIccProfile("srgb", { attach: false });

async function emitSizes(master, prefix) {
  for (const size of SIZES) {
    const base = toSrgb(sharp(master).resize(size, size));
    for (const [ext, encode] of FORMATS)
      await encode(base.clone()).toFile(join(OUT, `${prefix}-${size}.${ext}`));
  }
}

// ictool emits 16-bit/channel RGBA; 8-bit is indistinguishable for delivery
// and ~5-10x smaller (the 1024 masters were 98% of the tarball).
async function squashMaster(file) {
  const buf = await toSrgb(sharp(file))
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
  writeFileSync(file, buf);
}

const bundles = readBundles();
const rendered = new Map();

for (const b of bundles) {
  if (only && b.slug !== only) continue;
  if (!existsSync(b.bundlePath)) {
    console.error(`SKIP ${b.slug}: bundle not found at ${b.bundlePath}`);
    continue;
  }
  const renderHash = bundleHash(b.bundlePath);
  const light = join(OUT, `${b.slug}.png`);
  const dark = join(OUT, `${b.slug}-dark.png`);
  render(b.bundlePath, light, "Default");

  let hasDark;
  if (withDark) {
    render(b.bundlePath, dark, "Dark");
    hasDark = !(await pixelsEqual(light, dark));
  }
  if (hasDark) {
    await emitSizes(dark, `${b.slug}-dark`);
    await squashMaster(dark);
  } else {
    rmSync(dark, { force: true });
    for (const size of SIZES)
      for (const [ext] of FORMATS)
        rmSync(join(OUT, `${b.slug}-dark-${size}.${ext}`), { force: true });
  }
  await emitSizes(light, b.slug);
  await squashMaster(light);
  rendered.set(b.slug, { renderHash, hasDark });
  console.log(`ok ${b.slug}${hasDark ? " (+dark)" : ""}`);
}

// Re-read metadata so field edits made during a render are carried forward.
for (const { dir, meta } of readPlatforms()) {
  let changed = false;
  for (const b of meta.liquidGlass?.bundles ?? []) {
    const result = rendered.get(b.slug);
    if (!result) continue;
    if (result.hasDark !== undefined && b.hasDark !== result.hasDark) {
      b.hasDark = result.hasDark;
      changed = true;
    }
    if (b.renderHash !== result.renderHash) {
      b.renderHash = result.renderHash;
      changed = true;
    }
  }
  if (changed)
    writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
}

// The release manifest describes published assets, even after a local Dark render.
const manifest = {
  sizes: SIZES,
  formats: FORMATS.map(([ext]) => ext),
  bundles: bundles.map((b) => ({
    slug: b.slug,
    title: b.title,
    platform: b.platformId,
    hasDark: false,
  })),
};
writeFileSync(
  join(root, "packages/refraction/manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n"
);
console.log("done");
