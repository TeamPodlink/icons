// Upload the Default Liquid Glass rasters to Cloudflare R2 under an
// immutable release prefix, and/or produce the GitHub-Release zip
// (bulk download of a whole release).
//
//   node pipeline/upload-assets.mjs [--dry-run] [--force-verify] [--resume] [--zip <out.zip>]
//
// Source: packages/refraction/assets/* + packages/refraction/manifest.json
// (render first with `node pipeline/build-assets.mjs` — macOS only).
// Target: s3://$R2_BUCKET/<version>/<file> where <version> is the version
// in packages/refraction/package.json. Served publicly at
// https://icon-assets.podlink.com/<version>/<file>.
//
// Release prefixes are IMMUTABLE: a prefix that already contains objects
// refuses to upload. Bump the version in packages/refraction/package.json
// for new renders. `--force-verify` re-lists an existing prefix and
// checksum-compares it against the local files (report only, no writes).
// `--resume` finishes a partial release: it uploads only the files missing
// from the prefix and refuses if any existing object differs from its
// local file, so nothing already published is ever overwritten.
//
// Every upload ends by re-listing the prefix and checksum-comparing it
// against the local files; a missing or mismatched object fails the run.
// (0.3.0 shipped without its 251 PNG masters and nothing noticed until the
// site's detail view 404'd — this check exists so that can't recur.)
// A successful release refreshes the committed PNG size snapshot for the site.
//
// The bucket also needs a CORS rule so the site can fetch() rasters for
// copy/download and the Compare canvases — see "Asset hosting (R2)" in
// pipeline/README.md.
//
// Env (S3-compatible R2 credentials — create an R2 API token in the
// Cloudflare dashboard):
//   R2_ACCOUNT_ID          Cloudflare account id
//   R2_ACCESS_KEY_ID       R2 API token access key
//   R2_SECRET_ACCESS_KEY   R2 API token secret
//   R2_BUCKET              bucket name (default "refraction-assets")
//
// `--dry-run` needs no credentials: it enumerates what would upload.
// `--zip <out.zip>` additionally writes assets-<version>.zip content
// (flat: <slug>*.png/avif/webp + manifest.json) for attaching to the
// GitHub Release as a bulk download of the whole release.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { glassAssetFiles, root } from "./lib.mjs";

const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const FORCE_VERIFY = args.includes("--force-verify");
const RESUME = args.includes("--resume");
if (FORCE_VERIFY && RESUME) {
  console.error("--force-verify and --resume are mutually exclusive");
  process.exit(1);
}
const zipIdx = args.indexOf("--zip");
const ZIP_OUT = zipIdx !== -1 ? args[zipIdx + 1] : null;
if (zipIdx !== -1 && !ZIP_OUT) {
  console.error("--zip requires an output path");
  process.exit(1);
}

const pkgDir = join(root, "packages/refraction");
const assetsDir = join(pkgDir, "assets");
const manifestPath = join(pkgDir, "manifest.json");
const { version } = JSON.parse(
  readFileSync(join(pkgDir, "package.json"), "utf8")
);
const PREFIX = `${version}/`;
const PUBLIC_BASE = `https://icon-assets.podlink.com/${version}`;
const BUCKET = process.env.R2_BUCKET ?? "refraction-assets";

const CONTENT_TYPES = {
  ".png": "image/png",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};
const contentType = (name) => {
  const ext = name.slice(name.lastIndexOf("."));
  const ct = CONTENT_TYPES[ext];
  if (!ct) throw new Error(`no content-type mapping for ${name}`);
  return ct;
};

// ---------------------------------------------------------------- files
if (!existsSync(assetsDir) || !existsSync(manifestPath)) {
  console.error(
    "packages/refraction/assets + manifest.json missing — render first:\n" +
      "  node pipeline/build-assets.mjs   (macOS + Icon Composer)"
  );
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if ("shapes" in manifest || manifest.bundles.some((bundle) => bundle.hasDark)) {
  console.error("Regenerate manifest.json with node pipeline/build-assets.mjs before packaging assets.");
  process.exit(1);
}

const files = [
  ...glassAssetFiles(assetsDir)
    .sort()
    .map((f) => ({ path: join(assetsDir, f), key: PREFIX + f })),
  { path: manifestPath, key: `${PREFIX}manifest.json` },
].map((f) => ({ ...f, size: statSync(f.path).size, type: contentType(f.key) }));

const totalBytes = files.reduce((n, f) => n + f.size, 0);
const mb = (n) => (n / 1024 / 1024).toFixed(1) + " MB";

// ---------------------------------------------------------------- zip
if (ZIP_OUT) {
  const out = resolve(ZIP_OUT);
  // Flat archive: extract straight into e.g. public/refraction.
  execFileSync("zip", ["-X", "-q", "-j", "-FS", out, ...files.map((f) => f.path)]);
  console.log(`zip: ${out} (${mb(statSync(out).size)}) — attach to the ` +
    `v${version} GitHub Release as assets-${version}.zip`);
}

// ---------------------------------------------------------------- dry run
if (DRY) {
  for (const f of files.slice(0, 8))
    console.log(`  ${f.key}  ${f.type}  ${f.size} B`);
  if (files.length > 8) console.log(`  … ${files.length - 8} more`);
  console.log(
    `dry-run: would upload ${files.length} files (${mb(totalBytes)}) to ` +
      `s3://${BUCKET}/${PREFIX} with Cache-Control: public, max-age=31536000, immutable`
  );
  console.log(`release base URL: ${PUBLIC_BASE}/`);
  process.exit(0);
}

// ---------------------------------------------------------------- client
for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"])
  if (!process.env[k]) {
    console.error(`missing env ${k} (see header comment); use --dry-run to preview`);
    process.exit(1);
  }

const { S3Client, ListObjectsV2Command, PutObjectCommand } = await import(
  "@aws-sdk/client-s3"
);
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

async function listPrefix() {
  const keys = new Map();
  let token;
  do {
    const res = await s3.send(
      new ListObjectsV2Command({
        Bucket: BUCKET,
        Prefix: PREFIX,
        ContinuationToken: token,
      })
    );
    for (const o of res.Contents ?? [])
      keys.set(o.Key, { etag: o.ETag?.replaceAll('"', ""), size: o.Size });
    token = res.IsTruncated ? res.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

// Compare the remote prefix against the local files. ETags are MD5 for
// single-part uploads, which is all this script (and `wrangler r2 object
// put` for small files) ever does.
function compare(remote) {
  const result = { ok: 0, mismatched: [], missing: [], extra: [] };
  for (const f of files) {
    const etag = remote.get(f.key)?.etag;
    if (!etag) {
      result.missing.push(f);
      continue;
    }
    const local = createHash("md5").update(readFileSync(f.path)).digest("hex");
    if (etag === local) result.ok++;
    else result.mismatched.push(f);
  }
  const localKeys = new Set(files.map((f) => f.key));
  result.extra = [...remote.keys()].filter((k) => !localKeys.has(k));
  return result;
}

function report(r) {
  console.log(
    `verify s3://${BUCKET}/${PREFIX}: ${r.ok}/${files.length} match, ` +
      `${r.mismatched.length} mismatched, ${r.missing.length} missing remotely, ` +
      `${r.extra.length} extra remote objects`
  );
  for (const f of r.mismatched) console.log(`  MISMATCH ${f.key}`);
  for (const f of r.missing) console.log(`  MISSING  ${f.key}`);
  for (const k of r.extra) console.log(`  EXTRA    ${k}`);
  return r.mismatched.length === 0 && r.missing.length === 0;
}

const existing = await listPrefix();

if (FORCE_VERIFY) {
  const ok = report(compare(existing));
  console.log(`release base URL: ${PUBLIC_BASE}/`);
  process.exit(ok ? 0 : 1);
}

// ------------------------------------------------------- immutability guard
let toUpload = files;
if (RESUME) {
  const r = compare(existing);
  if (r.mismatched.length) {
    report(r);
    console.error(
      `refusing to resume: ${r.mismatched.length} published objects differ ` +
        `from the local files. Resume only adds missing files; bump the ` +
        `version in packages/refraction/package.json for a new render.`
    );
    process.exit(1);
  }
  toUpload = r.missing;
  console.log(
    `resume: ${r.ok} already published, uploading ${toUpload.length} missing`
  );
} else if (existing.size > 0) {
  console.error(
    `refusing to upload: s3://${BUCKET}/${PREFIX} already has ${existing.size} objects.\n` +
      `Release prefixes are immutable — bump the version in ` +
      `packages/refraction/package.json, run with --resume to add only the ` +
      `missing files, or --force-verify to checksum-compare (report only).`
  );
  process.exit(1);
}

// ---------------------------------------------------------------- upload
const CONCURRENCY = 16;
let done = 0;
const queue = [...toUpload];
async function worker() {
  for (;;) {
    const f = queue.shift();
    if (!f) return;
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: f.key,
        Body: readFileSync(f.path),
        ContentType: f.type,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    done++;
    if (done % 100 === 0) console.log(`  ${done}/${toUpload.length}`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const uploadedBytes = toUpload.reduce((n, f) => n + f.size, 0);
console.log(
  `uploaded ${done} files (${mb(uploadedBytes)}) to s3://${BUCKET}/${PREFIX}`
);

// ------------------------------------------------------- post-upload verify
// Re-list and checksum-compare the whole prefix: a release is only done
// when every local file is published byte-for-byte.
const published = await listPrefix();
const verified = report(compare(published));
console.log(`release base URL: ${PUBLIC_BASE}/`);
if (!verified) {
  console.error(
    "release is INCOMPLETE — rerun with --resume to upload the missing files"
  );
  process.exit(1);
}

const bytes = Object.fromEntries(files
  .filter(({ key }) => key.endsWith(".png"))
  .map(({ key }) => [key.slice(PREFIX.length), published.get(key).size]));
writeFileSync(join(pkgDir, "png-sizes.json"), JSON.stringify({ version, bytes }, null, 2) + "\n");
console.log("Updated packages/refraction/png-sizes.json — commit it with the release version.");
