import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PLATFORMS_DIR = join(root, "platforms");

/** Read every platform folder: { id, dir, meta }. */
export function readPlatforms() {
  return readdirSync(PLATFORMS_DIR)
    .filter((name) => {
      if (name.startsWith(".") || name.startsWith("_")) return false;
      return existsSync(join(PLATFORMS_DIR, name, "meta.json"));
    })
    .sort()
    .map((id) => {
      const dir = join(PLATFORMS_DIR, id);
      return { id, dir, meta: JSON.parse(readFileSync(join(dir, "meta.json"), "utf8")) };
    });
}

/** Every liquid glass bundle across all platforms, flattened. */
export function readBundles() {
  return readPlatforms().flatMap(({ id, dir, meta }) =>
    (meta.liquidGlass?.bundles ?? []).map((b) => ({
      platformId: id,
      platformDir: dir,
      platformMeta: meta,
      ...b,
      bundlePath: join(dir, b.file),
    }))
  );
}

/** List staged masters and sized renditions for the current catalog. */
export function glassAssetFiles(dir) {
  const stems = new Set(readBundles().flatMap(({ slug }) => [slug, `${slug}-dark`]));
  return readdirSync(dir).filter((file) => {
    const match = /^(.+?)(?:\.png|-\d+\.(?:avif|webp))$/.exec(file);
    return match && stems.has(match[1]);
  });
}

/**
 * Content hash of every non-dot file in a .icon bundle, ordered by relative
 * path and truncated to 12 hex digits.
 * build-assets.mjs records it per bundle as meta.json `renderHash` after
 * rendering the macOS squircle. validate.mjs recomputes it to detect
 * bundle edits that can leave a stale raster.
 */
export function bundleHash(bundlePath) {
  const hash = createHash("sha256");
  const walk = (rel) => {
    for (const name of readdirSync(join(bundlePath, rel)).sort()) {
      if (name.startsWith(".")) continue;
      const r = rel ? `${rel}/${name}` : name;
      if (statSync(join(bundlePath, r)).isDirectory()) walk(r);
      else hash.update(r).update("\0").update(readFileSync(join(bundlePath, r)));
    }
  };
  walk("");
  return hash.digest("hex").slice(0, 12);
}
