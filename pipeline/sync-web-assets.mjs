// Copy built rasters + flat SVG icons into the website's public dir for
// local dev and self-contained deploys. Run automatically before web
// dev/build. Non-fatal when a source is missing.
//
// When VITE_ASSET_BASE is set (production builds: the site loads Liquid
// Glass rasters from R2), the library copy is skipped. The site always
// serves the flat icons itself.

import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { glassAssetFiles, root } from "./lib.mjs";

// Vite serves everything under public/, including leftovers from older builds.
rmSync(join(root, "apps/web/public/badges"), { recursive: true, force: true });

const jobs = [
  {
    src: join(root, "packages/refraction/assets"),
    dest: join(root, "apps/web/public/library"),
    hint: "node pipeline/build-assets.mjs (macOS)",
    listFiles: glassAssetFiles,
    skipCopy: Boolean(process.env.VITE_ASSET_BASE),
  },
  {
    src: join(root, "packages/icons/static/icons"),
    dest: join(root, "apps/web/public/flat"),
    hint: "pnpm --filter @podlink/icons build",
  },
];

for (const { src, dest, hint, listFiles = readdirSync, skipCopy = false } of jobs) {
  const copy = !skipCopy && existsSync(src);
  if (!copy && !skipCopy)
    console.warn(`skip: ${src} missing — run \`${hint}\``);
  if (!copy && !existsSync(dest)) continue;
  const keep = new Set(listFiles(copy ? src : dest));
  if (copy) {
    mkdirSync(dest, { recursive: true });
    for (const file of keep)
      cpSync(join(src, file), join(dest, file), { recursive: true });
  }
  // MIRROR, don't merge. cpSync only adds and overwrites, so a file the
  // source no longer has would linger here forever — and these dirs are
  // gitignored, so review never sees it while the site still ships it.
  let swept = 0;
  for (const f of readdirSync(dest))
    if (!keep.has(f)) { rmSync(join(dest, f), { recursive: true, force: true }); swept++; }
  console.log(
    (copy ? `synced ${src.replace(root + "/", "")} -> ` : "checked ") + dest.replace(root + "/", "") +
      (swept ? ` (${swept} stale file(s) swept)` : "")
  );
}

// Compare draws into a canvas, so replacing a file at the same URL does
// not rerun its image-loading effect. Content versions refresh both the
// browser image cache and the canvas when any comparison input changes.
const revisions = {};
for (const directory of ["library", "flat", "raster"]) {
  const dir = join(root, "apps/web/public", directory);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).sort()) {
    if (!/\.(png|svg)$/.test(file)) continue;
    revisions[`/${directory}/${file}`] = createHash("sha256")
      .update(readFileSync(join(dir, file))).digest("hex").slice(0, 16);
  }
}
const revisionsFile = join(root, "apps/web/lib/asset-revisions.gen.json");
const revisionsJson = JSON.stringify(revisions, null, 2) + "\n";
if (!existsSync(revisionsFile) || readFileSync(revisionsFile, "utf8") !== revisionsJson)
  writeFileSync(revisionsFile, revisionsJson);
