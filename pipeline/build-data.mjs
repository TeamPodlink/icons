// Emit the merged platform dataset the website consumes:
// apps/web/lib/platforms.gen.json, plus the maintainer-only per-bundle
// fields in apps/web/lib/lenses.gen.json (both gitignored). Run before
// web dev/build.

import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { readPlatforms, root } from "./lib.mjs";
import { countOutlineAnchors } from "./outline-anchors.mjs";

// Committed OP3 download-share snapshot (pipeline/fetch-popularity.mjs).
const popularityPath = join(root, "apps/web/lib/op3-popularity.json");
const op3 = existsSync(popularityPath)
  ? JSON.parse(readFileSync(popularityPath, "utf8"))
  : { shares: {}, adjustments: {} };
const popularity = op3.shares ?? {};
// Rank order: curated pins (adjustments, cited in the snapshot) occupy
// their pinRank positions; measured platforms follow by share desc.
const pinned = Object.entries(op3.adjustments ?? {}).sort(
  (a, b) => a[1].pinRank - b[1].pinRank
);
const measured = Object.entries(popularity)
  .filter(([id]) => !(op3.adjustments ?? {})[id])
  .sort((a, b) => b[1] - a[1])
  .map(([id]) => id);
for (const [id, adj] of pinned)
  measured.splice(Math.max(0, adj.pinRank - 1), 0, id);
const popularityRank = Object.fromEntries(measured.map((id, i) => [id, i + 1]));

// Facet-drift snapshot (pipeline/audit-facet-drift.mjs --write): central
// RMSE between the light Liquid Glass master and the flat, per bundle slug.
// Optional — absent until the audit has been run with --write.
const driftPath = join(root, "apps/web/lib/facet-drift.json");
const driftSnap = existsSync(driftPath) ? JSON.parse(readFileSync(driftPath, "utf8")) : {};
const drift = driftSnap.central ?? {};
// Same audit with the bundle's material disabled (--material-off): the
// artwork-only figure of a material pair; absent for pairs without material.
const driftMaterialOff = driftSnap.materialOff ?? {};
// Same audit against the STORE's own raster (--reference store): the
// developer's icon as the App Store / Google Play shows it.
const driftStore = driftSnap.store ?? {};
// Drift-diagnosis snapshot (pipeline/audit-drift-diagnosis.mjs --write):
// per bundle slug, what the residual is (primary cause + all causes).
// Drives the dev-only "drift: …" lenses. Optional.
const diagPath = join(root, "apps/web/lib/drift-diagnosis.json");
const diagnosis = existsSync(diagPath) ? JSON.parse(readFileSync(diagPath, "utf8")).bundles ?? {} : {};

const fileBytes = (dir, file) => statSync(join(dir, file), { throwIfNoEntry: false })?.size ?? null;
const flatDir = join(root, "packages/icons/static/icons");
const stagedGlassDir = join(root, "packages/refraction/assets");
const publicGlassDir = join(root, "apps/web/public/library");
const assetBase = process.env.VITE_ASSET_BASE;
const localGlassDir = !assetBase && existsSync(stagedGlassDir) ? stagedGlassDir : publicGlassDir;
// CI has no local renders. Match the snapshot to the immutable release the site serves.
const releaseSizes = JSON.parse(readFileSync(join(root, "packages/refraction/png-sizes.json"), "utf8"));
const servesRelease = Boolean(assetBase) && assetBase !== "/library";
if (servesRelease && assetBase !== `https://icon-assets.podlink.com/${releaseSizes.version}`)
  throw new Error(
    `The site would load rasters from ${assetBase}, but the last published release is ${releaseSizes.version}. Run pnpm release.`
  );
const pngBytes = (file) =>
  servesRelease ? releaseSizes.bytes[file] ?? null : fileBytes(localGlassDir, file);
// main deploys on every push, so it can hold a bundle no release has rendered
// yet. Leave it out: the site offers only its SVGs until the next release.
const unreleased = [];
const isServed = ({ slug }) => {
  if (!servesRelease || releaseSizes.bytes[`${slug}.png`]) return true;
  unreleased.push(slug);
  return false;
};

// Which of a platform's facets carry raster (pixel) assets rather than
// vectors: a Liquid Glass bundle whose Assets/ holds anything but SVG, or
// a flat SVG that embeds an <image>. Drives the dev-only "raster
// elements" lens — the vectorisation backlog.
const svgHasImage = (file) =>
  existsSync(file) && /<image\b/i.test(readFileSync(file, "utf8"));
function rasterFacets(dir, meta) {
  const facets = [];
  const bundles = meta.liquidGlass?.bundles ?? [];
  if (
    bundles.some((b) => {
      const assets = join(dir, b.file, "Assets");
      return (
        existsSync(assets) &&
        readdirSync(assets).some((f) => !f.startsWith(".") && !/\.svg$/i.test(f))
      );
    })
  )
    facets.push("glass");
  if (svgHasImage(join(dir, "icon.svg"))) facets.push("flat");
  return facets;
}

const out = readPlatforms().map(({ id, dir, meta }) => ({
  id,
  name: meta.name,
  active: meta.active !== false,
  categories: meta.categories,
  aliases: meta.aliases ?? [],
  url: meta.url ?? null,
  added: meta.added ?? null,
  popularity: popularity[id] ?? null,
  popularityRank: popularityRank[id] ?? null,
  guidelinesUrl: meta.guidelinesUrl ?? null,
  hasFlat: existsSync(join(dir, "icon.svg")),
  // The superellipse SVG the site serves, per variant (glass | flat).
  svgBytes: {
    glass: fileBytes(flatDir, `${id}.svg`),
    flat: fileBytes(flatDir, `${id}-flat.svg`),
  },
  flatSource: meta.flatSource ?? null,
  rasterFacets: rasterFacets(dir, meta),
  bundles: (meta.liquidGlass?.bundles ?? []).filter(isServed).map((b) => ({
    slug: b.slug,
    title: b.title,
    variant: b.variant ?? null,
    recipe: b.recipe ?? false,
    rmse: b.rmse ?? null,
    pngBytes: pngBytes(`${b.slug}.png`),
    source: b.source ?? null,
  })),
}));

// Maintainer-only fields, per bundle slug, in their own file: the dev
// server and VITE_SHOW_LENSES builds read it through @/lib/dev-data;
// a production build aliases that module to an empty stub, so none of
// this ships to visitors (apps/web/vite.config.ts).
// What the store raster is (apps/web/public/raster/<slug>.png, fetched by
// pipeline/fetch-appstore-artwork.mjs): "liquid-glass" when Apple renders
// the icon itself — transparent corners, the canvas rim at the edge — or
// "legacy" when the store still serves a full-bleed square with neither.
// The /dev comparisons leave out the rim band against a legacy square.
const rasterDir = join(root, "apps/web/public/raster");
async function storeArt(slug) {
  const file = join(rasterDir, `${slug}.png`);
  if (!existsSync(file)) return null;
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[info.channels - 1] < 128 ? "liquid-glass" : "legacy";
}
const storeArtBySlug = Object.fromEntries(
  await Promise.all(
    readPlatforms().flatMap(({ meta }) =>
      (meta.liquidGlass?.bundles ?? []).map(async (b) => [b.slug, await storeArt(b.slug)])
    )
  )
);

const lenses = Object.fromEntries(
  readPlatforms().flatMap(({ meta }) =>
    (meta.liquidGlass?.bundles ?? []).map((b) => [
      b.slug,
      {
        // App Store id (meta) — drives the dev-only Raster facet (pipeline/fetch-appstore-artwork.mjs)
        appStoreId: b.appStoreId ?? null,
        // Google Play package name, for Android-only platforms (same facet)
        playStoreId: b.playStoreId ?? null,
        drift: drift[b.slug] ?? null,
        driftMaterialOff: driftMaterialOff[b.slug] ?? null,
        driftStore: driftStore[b.slug] ?? null,
        driftGlassStore: driftSnap.glassStore?.[b.slug] ?? null,
        storeArt: storeArtBySlug[b.slug] ?? null,
        diagnosis: diagnosis[b.slug]
          ? { primary: diagnosis[b.slug].primary, causes: diagnosis[b.slug].causes }
          : null,
      },
    ])
  )
);

const fileAnchors = (dir, file) => {
  const full = join(dir, file);
  return existsSync(full) ? countOutlineAnchors(readFileSync(full, "utf8")) : null;
};
const anchors = Object.fromEntries(
  readPlatforms().map(({ id }) => [
    id,
    {
      glass: fileAnchors(flatDir, `${id}.svg`),
      flat: fileAnchors(flatDir, `${id}-flat.svg`),
    },
  ])
);

mkdirSync(join(root, "apps/web/lib"), { recursive: true });
writeFileSync(
  join(root, "apps/web/lib/platforms.gen.json"),
  JSON.stringify(out, null, 2) + "\n"
);
writeFileSync(
  join(root, "apps/web/lib/lenses.gen.json"),
  JSON.stringify(lenses, null, 2) + "\n"
);
writeFileSync(
  join(root, "apps/web/lib/anchors.gen.json"),
  JSON.stringify(anchors, null, 2) + "\n"
);
const glass = out.reduce((n, p) => n + p.bundles.length, 0);
console.log(
  `platforms.gen.json: ${out.length} platforms, ${glass} liquid glass bundles`
);
if (unreleased.length) console.log(`SVG only until the next release: ${unreleased.join(", ")}`);
