// Release everything with one command: npm, the R2 rasters, the site and
// the GitHub release. Maintainer Mac only, because it renders.
//
//   pnpm release [major|minor|patch|<x.y.z>] [--dry-run]
//
// With no version, the CHANGELOG's `## Unreleased` section decides:
// `### Breaking` is a major release, `### Added` a minor one, anything
// else a patch.
//
// Order matters. The site deploys on every push to main and reads rasters
// from the version it finds there, so they are published first. The tag
// then starts .github/workflows/release.yml, which publishes to npm through
// trusted publishing, with no token or one-time password.
//
// If a run fails, fix the cause and run it again. A version that is bumped
// but has no GitHub release is resumed, and no step repeats published work.
// With nothing to release, it checks that the last one reached npm.
// `--dry-run` checks logins and prints the plan, without changing anything.

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { root } from "./lib.mjs";
import { changelogSection, nextVersion, startRelease } from "./release-notes.mjs";

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: { "dry-run": { type: "boolean" } },
});

const file = (path) => join(root, path);
const read = (path) => readFileSync(file(path), "utf8");
const run = (cmd, ...cli) => execFileSync(cmd, cli, { cwd: root, stdio: "inherit" });
const out = (cmd, ...cli) =>
  execFileSync(cmd, cli, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();
const ok = (cmd, ...cli) => {
  try {
    out(cmd, ...cli);
    return true;
  } catch {
    return false;
  }
};
const fail = (message) => {
  console.error(`release: ${message}`);
  process.exit(1);
};
const step = (message) => console.log(`\n== ${message}`);

const CHANGELOG = "packages/icons/CHANGELOG.md";
const PACKAGES = ["packages/icons/package.json", "packages/refraction/package.json"];
const versionOf = (path) => JSON.parse(read(path)).version;
const REPO = "TeamPodlink/icons";
if (!ok("gh", "auth", "status")) fail("GitHub is signed out; run: gh auth login");
const releases = JSON.parse(out("gh", "release", "list", "--repo", REPO, "--limit", "100", "--json", "tagName"));
const released = (version) => releases.some((r) => r.tagName === `v${version}`);

/** Wait for the workflows a version tag started, and report the first failure. */
async function finish(version) {
  step("Waiting for npm and the site");
  const sha = out("git", "ls-remote", "origin", `refs/tags/v${version}^{}`).split("\t")[0];
  for (const workflow of ["release.yml", "deploy.yml"]) {
    let id = "";
    for (let i = 0; i < 24 && !id; i++) {
      if (i) await new Promise((r) => setTimeout(r, 5000));
      id = out("gh", "run", "list", "--repo", REPO, "--workflow", workflow, "--commit", sha, "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId // empty");
    }
    if (!id) fail(`${workflow} did not start for ${sha}; check https://github.com/${REPO}/actions`);
    if (!ok("gh", "run", "watch", id, "--repo", REPO, "--exit-status", "--interval", "10"))
      fail(`${workflow} failed. After fixing it, run: gh run rerun ${id} --failed`);
    console.log(`${workflow} passed`);
  }
  console.log(`\nReleased ${version}: https://github.com/${REPO}/releases/tag/v${version}`);
}

// ---------------------------------------------------------------- preflight
step("Checking the checkout and logins");
if (out("git", "branch", "--show-current") !== "main") fail("switch to main first");
run("git", "fetch", "--quiet", "origin", "main");
if (out("git", "rev-list", "HEAD..origin/main")) fail("main is behind origin/main; pull first");

const current = versionOf(PACKAGES[0]);
const resuming = !released(current);
if (!resuming && !positionals.length && !changelogSection(read(CHANGELOG), "Unreleased")) {
  console.log(`Nothing to release: the CHANGELOG has no Unreleased notes since ${current}.`);
  if (!ok("npm", "view", `@podlink/icons@${current}`, "version", "--prefer-online")) await finish(current);
  process.exit(0);
}
let version = current;
try {
  if (!resuming) version = nextVersion(current, read(CHANGELOG), positionals[0]);
} catch (error) {
  fail(error.message);
}
if (resuming && positionals[0] && positionals[0] !== current)
  fail(`${current} is bumped but not released. Finish it with: pnpm release`);
// A failed run leaves its own edits behind; anything else is not for the release commit.
const OWNED = [CHANGELOG, ...PACKAGES, "docs/README.md", "packages/refraction/png-sizes.json"];
const changes = out("git", "status", "--porcelain", "--no-renames", "-z")
  .split("\0")
  .filter(Boolean)
  .map((line) => line.trimStart().replace(/^\S+ +/, ""))
  .filter((path) => !resuming || !(OWNED.includes(path) || /^platforms\/[^/]+\/meta\.json$/.test(path)));
if (changes.length) fail(`commit or stash your changes first: ${changes.join(", ")}`);
const tag = `v${version}`;
const remoteTag = out("git", "ls-remote", "origin", `refs/tags/${tag}`, `refs/tags/${tag}^{}`)
  .split("\n").at(-1).split("\t")[0];
if (remoteTag && remoteTag !== out("git", "rev-parse", "HEAD"))
  fail(`${tag} is already pushed at ${remoteTag.slice(0, 8)}, but main has moved on. Finish it with: gh release create ${tag} --verify-tag --title ${version}`);
if (!resuming) {
  if (out("git", "rev-list", "origin/main..HEAD")) fail("push main first, so CI can check it");
  if (released(version)) fail(`v${version} already exists`);
}

if (!ok("cf", "r2", "objects", "list", "--bucket-name", "refraction-assets", "--per-page", "1"))
  fail("Cloudflare is signed out; run: cf auth login");
if (!ok("npx", "-y", "wrangler@4.151.3", "r2", "bucket", "info", "refraction-assets"))
  fail("Wrangler is signed out; run: npx wrangler@4.151.3 login");

console.log(`${resuming ? "Resuming" : "Releasing"} ${version}${resuming ? "" : ` (from ${current})`}`);
if (args["dry-run"]) {
  console.log("Dry run: would bump, render, check, upload, push main, tag, and create the GitHub release.");
  process.exit(0);
}

// ------------------------------------------------------------------ prepare
step(`Preparing ${version}`);
for (const path of PACKAGES)
  writeFileSync(file(path), read(path).replace(/"version": "[^"]+"/, `"version": "${version}"`));
writeFileSync(file(CHANGELOG), startRelease(read(CHANGELOG), version));
writeFileSync(file("docs/README.md"), read("docs/README.md").replaceAll("| Unreleased |", `| ${version} |`));

step("Rendering every bundle");
run("node", "pipeline/build-assets.mjs");

step("Running the checks");
run("node", "pipeline/validate.mjs");
run("node", "pipeline/scene/compile.ts", "--check");
run("pnpm", "--filter", "@podlink/icons", "build");
run("pnpm", "--filter", "@podlink/icons", "test");
run("pnpm", "--filter", "web", "build");

// ------------------------------------------------------------------ publish
step("Publishing the rasters");
const work = mkdtempSync(join(tmpdir(), "refraction-release-"));
const zip = join(work, `assets-${version}.zip`);
run("node", "pipeline/upload-assets.mjs", "--zip", zip);

step("Pushing main, which deploys the site");
if (out("git", "status", "--porcelain")) {
  run("git", "add", "--update");
  run("git", "commit", "--quiet", "-m", `Release ${version}`);
}
run("git", "push", "origin", "main");

step("Tagging, which publishes to npm");
// An unpushed tag from a failed run may point at an older commit.
if (!remoteTag) run("git", "tag", "--annotate", "--force", tag, "-m", version);
const notes = join(work, "notes.md");
writeFileSync(
  notes,
  `- npm: \`npm i @podlink/icons@${version}\`\n` +
    `- Liquid Glass assets: \`https://icon-assets.podlink.com/${version}/\`. \`assets-${version}.zip\` below contains every raster and the manifest.\n` +
    `- Directory: https://icons.podlink.com\n\n${changelogSection(read(CHANGELOG), version)}\n`
);
run("git", "push", "origin", tag);
run("gh", "release", "create", tag, zip, "--repo", REPO, "--verify-tag", "--title", version, "--latest", "--notes-file", notes);

await finish(version);
