// Publish the Default Liquid Glass rasters to Cloudflare R2 under an
// immutable release prefix, and/or produce the GitHub Release zip.
// `pnpm release` runs this; run it alone only to repair or check a prefix.
//
//   node pipeline/upload-assets.mjs [--dry-run] [--force-verify] [--zip <out.zip>]
//
// Source: packages/refraction/assets/* + packages/refraction/manifest.json
// (render first with `node pipeline/build-assets.mjs`, macOS only).
// Target: <bucket>/<version>/<file>, where <version> is the version in
// packages/refraction/package.json. Served publicly at
// https://icon-assets.podlink.com/<version>/<file>.
//
// Needs no API keys. It lists objects through the `cf` CLI's login and
// uploads through Wrangler's, because `cf r2 objects put` cannot set
// Cache-Control. If either is signed out, run `cf auth login` or
// `npx wrangler@4.151.3 login`.
//
// Release prefixes are IMMUTABLE. A run uploads only the files missing from
// the prefix, so rerunning after a failure is safe. It refuses if any
// published object differs from its local file: bump the version instead.
// Failed uploads are retried. The run succeeds only once every file is
// published with the right checksum, type and cache header, and then
// refreshes the committed PNG size snapshot for the site.
//
// `--force-verify` compares the prefix with the local files, without writes.
// `--dry-run` lists what the release contains, without network access.
// `--zip <out.zip>` also writes every file, flat, for the GitHub Release.
//
// The bucket also needs a CORS rule: see "Asset hosting (R2)" in
// pipeline/README.md.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { glassAssetFiles, root } from "./lib.mjs";

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean" },
    "force-verify": { type: "boolean" },
    zip: { type: "string" },
  },
});

const BUCKET = "refraction-assets";
const CACHE_CONTROL = "public, max-age=31536000, immutable";
const CONTENT_TYPES = {
  ".png": "image/png",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".json": "application/json",
};
const ROUNDS = 6;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const pkgDir = join(root, "packages/refraction");
const assetsDir = join(pkgDir, "assets");
const manifestPath = join(pkgDir, "manifest.json");
const { version } = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const PREFIX = `${version}/`;

if (!existsSync(assetsDir) || !existsSync(manifestPath))
  fail("packages/refraction/assets or manifest.json is missing. Run node pipeline/build-assets.mjs first.");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if ("shapes" in manifest || manifest.bundles.some((bundle) => bundle.hasDark))
  fail("Regenerate manifest.json with node pipeline/build-assets.mjs before packaging assets.");

const files = [
  ...glassAssetFiles(assetsDir).sort().map((f) => ({ path: join(assetsDir, f), key: PREFIX + f })),
  { path: manifestPath, key: `${PREFIX}manifest.json` },
].map((f) => ({ ...f, size: statSync(f.path).size, type: CONTENT_TYPES[extname(f.key)] }));

// 5 sizes in 2 formats, plus the PNG master, for every bundle.
const expected = manifest.bundles.length * (manifest.sizes.length * manifest.formats.length + 1) + 1;
if (files.length !== expected)
  fail(`expected ${expected} files for ${manifest.bundles.length} bundles, found ${files.length}. Render again.`);

const mb = (n) => (n / 1024 / 1024).toFixed(1) + " MB";
const total = mb(files.reduce((n, f) => n + f.size, 0));

if (args.zip) {
  const out = resolve(args.zip);
  execFileSync("zip", ["-X", "-q", "-j", "-FS", out, ...files.map((f) => f.path)]);
  console.log(`zip: ${out} (${mb(statSync(out).size)})`);
}

if (args["dry-run"]) {
  console.log(`dry run: ${files.length} files (${total}) for ${BUCKET}/${PREFIX}`);
  process.exit(0);
}

// Both CLIs read project config from the working directory; run them outside it.
const work = mkdtempSync(join(tmpdir(), "refraction-upload-"));
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

function listPrefix() {
  const objects = new Map();
  let after;
  for (;;) {
    const cli = ["r2", "objects", "list", "--bucket-name", BUCKET, "--prefix", PREFIX, "--per-page", "1000"];
    if (after) cli.push("--start-after", after);
    const page = JSON.parse(execFileSync("cf", cli, { cwd: work, maxBuffer: 1 << 28, encoding: "utf8" }));
    for (const o of page) objects.set(o.key, o);
    if (page.length < 1000) return objects;
    after = page.at(-1).key;
  }
}

// Every upload here is single-part, so an object's ETag is its MD5.
const md5 = (path) => createHash("md5").update(readFileSync(path)).digest("hex");
for (const f of files) f.md5 = md5(f.path);

function compare() {
  const published = listPrefix();
  const missing = [];
  const mismatched = [];
  for (const f of files) {
    const o = published.get(f.key);
    if (!o) missing.push(f);
    else if (
      o.etag !== f.md5 ||
      o.http_metadata?.contentType !== f.type ||
      o.http_metadata?.cacheControl !== CACHE_CONTROL
    )
      mismatched.push(f);
  }
  const keys = new Set(files.map((f) => f.key));
  const extra = [...published.keys()].filter((k) => !keys.has(k));
  console.log(
    `${BUCKET}/${PREFIX}: ${files.length - missing.length - mismatched.length}/${files.length} match, ` +
      `${missing.length} missing, ${mismatched.length} mismatched, ${extra.length} extra`
  );
  for (const f of mismatched) console.log(`  MISMATCH ${f.key}`);
  for (const k of extra) console.log(`  EXTRA    ${k}`);
  if (mismatched.length || extra.length)
    fail(`${PREFIX} is published with different files. Prefixes are immutable: release a new version.`);
  return missing;
}

const isManifest = (f) => f.path === manifestPath;
let missing = compare();
if (args["force-verify"]) process.exit(missing.length ? 1 : 0);
// The manifest goes up last, so a prefix that has one is finished.
if (missing.length && !missing.some(isManifest))
  fail(`${PREFIX} is already released without ${missing.length} of these files. Release a new version.`);

for (let round = 1; missing.length && round <= ROUNDS; round++) {
  const rasters = missing.filter((f) => !isManifest(f));
  const pending = rasters.length ? rasters : missing;
  for (const type of new Set(pending.map((f) => f.type))) {
    const batch = pending.filter((f) => f.type === type);
    const list = join(work, "batch.json");
    writeFileSync(list, JSON.stringify(batch.map(({ key, path }) => ({ key, file: path }))));
    console.log(`uploading ${batch.length} ${type}`);
    try {
      // More than a few concurrent uploads fail on Cloudflare's API rate limit.
      execFileSync(
        "npx",
        ["-y", "wrangler@4.151.3", "r2", "bulk", "put", BUCKET, "--remote", "--force", "--filename", list,
          "--content-type", type, "--cache-control", CACHE_CONTROL, "--concurrency", "4"],
        { cwd: work, stdio: "pipe", encoding: "utf8", maxBuffer: 1 << 28 }
      );
    } catch (error) {
      const output = `${error.stdout ?? ""}${error.stderr ?? ""}` || error.message;
      const lines = output.split("\n").filter((l) => /error|failed|denied|login/i.test(l));
      console.warn(`  round ${round}: ${lines.slice(0, 3).join(" ") || output.slice(-300)}`);
    }
  }
  missing = compare();
}
if (missing.length) fail(`${missing.length} files are still missing after ${ROUNDS} rounds. Run this again.`);

const bytes = Object.fromEntries(
  files
    .filter((f) => f.key.endsWith(".png"))
    .map((f) => [f.key.slice(PREFIX.length), f.size])
);
writeFileSync(join(pkgDir, "png-sizes.json"), JSON.stringify({ version, bytes }, null, 2) + "\n");
console.log(`published https://icon-assets.podlink.com/${PREFIX} and updated png-sizes.json`);
