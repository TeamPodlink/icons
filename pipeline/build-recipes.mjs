// Run the glass-to-LUT two-phase pipeline (measure -> render -> bake
// lightmap -> score) over Liquid Glass bundles whose layer art is
// entirely SVG — the only kind the procedural engine supports — and
// report visible-RGB RMSE vs Apple's ictool for each.
//
// This script REPORTS; it does not adopt. Adoption (copying recipes
// into packages/engine, setting recipe/rmse in meta.json, updating
// recipeSlugs) is done by --adopt with an explicit threshold, after
// reviewing the report.
//
// Requirements: macOS + Icon Composer; python3 with numpy+Pillow
// (set PYTHON env to a venv). Tools live in packages/engine/tools.
//
// Usage:
//   node pipeline/build-recipes.mjs [--only <slug>]        # measure + report
//   node pipeline/build-recipes.mjs --rebake [--only <s>]  # include recipe-backed bundles
//   node pipeline/build-recipes.mjs --masters <dir>       # use saved <slug>-Default.png masters
//   node pipeline/build-recipes.mjs --adopt <maxRmse> [--only <slug>]
//   --work <dir> overrides the scratch and report directory for either mode.
//   --lm-res <64|128|256|512> sets the baker's lightmap resolution (default 128).
//   --fit-glass-gradient fits a vertical material color for each glass layer.

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { readBundles, root } from "./lib.mjs";

const GL = resolve(root, "packages/engine");
// Standalone Icon Composer, else the copy bundled inside Xcode.
const ICTOOL = process.env.ICTOOL ?? [
  "/Applications/Icon Composer.app/Contents/Executables/ictool",
  "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool",
].find(existsSync);
if (!ICTOOL) throw new Error("Install Icon Composer or Xcode to render icon bundles");
const PY = process.env.PYTHON ?? "python3";
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const masters = args.includes("--masters") ? resolve(args[args.indexOf("--masters") + 1]) : null;
const WORK = args.includes("--work") ? resolve(args[args.indexOf("--work") + 1]) : "/tmp/recipe-sweep";
const lightmapFlag = args.indexOf("--lm-res");
const lightmapArgs = lightmapFlag < 0 ? [] : args.slice(lightmapFlag, lightmapFlag + 2);
const REPORT = join(WORK, "report.json");
const rebake = args.includes("--rebake");
const fitGlassGradient = args.includes("--fit-glass-gradient");
const adopt = args.includes("--adopt")
  ? Number(args[args.indexOf("--adopt") + 1])
  : null;

function svgOnly(bundlePath) {
  const assets = join(bundlePath, "Assets");
  if (!existsSync(assets)) return false;
  const files = readdirSync(assets).filter((f) => !f.startsWith("."));
  return files.length > 0 && files.every((f) => f.toLowerCase().endsWith(".svg"));
}

const candidates = readBundles().filter(
  (b) =>
    (!only || b.slug === only) &&
    (rebake || !b.recipe) &&
    svgOnly(b.bundlePath)
);

// ------------------------------------------------------------- adopt
if (adopt != null) {
  const report = JSON.parse(readFileSync(REPORT, "utf8"));
  const winners = report.filter((r) => (!only || r.slug === only) && r.rmse != null && r.rmse <= adopt);
  const engineRecipes = join(root, "packages/engine/recipes");
  for (const w of winners) {
    cpSync(join(WORK, `out/recipes/${w.slug}.mjs`), join(engineRecipes, `${w.slug}.mjs`));
  }
  // meta.json: recipe + rmse
  const bySlug = new Map(readBundles().map((b) => [b.slug, b]));
  const touched = new Map();
  for (const w of winners) {
    const b = bySlug.get(w.slug);
    const meta = touched.get(b.platformDir) ?? b.platformMeta;
    for (const bb of meta.liquidGlass.bundles)
      if (bb.slug === w.slug) {
        bb.recipe = true;
        bb.rmse = w.rmse;
      }
    touched.set(b.platformDir, meta);
  }
  for (const [dir, meta] of touched)
    writeFileSync(join(dir, "meta.json"), JSON.stringify(meta, null, 2) + "\n");
  // engine index: regenerate recipeSlugs from the recipes directory
  const slugs = readdirSync(engineRecipes)
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => f.replace(/\.mjs$/, ""))
    .sort();
  const indexPath = join(root, "packages/engine/index.mjs");
  const index = readFileSync(indexPath, "utf8").replace(
    /export const recipeSlugs = \[[^\]]*\];/s,
    `export const recipeSlugs = [\n${slugs.map((s) => `  "${s}",`).join("\n")}\n];`
  );
  writeFileSync(indexPath, index);
  console.log(
    `adopted ${winners.length} recipes (<= ${adopt} RMSE): ${winners
      .map((w) => `${w.slug}(${w.rmse})`)
      .join(", ")}`
  );
  console.log(`recipeSlugs now has ${slugs.length} entries`);
  process.exit(0);
}

// ------------------------------------------------------------ measure
mkdirSync(join(WORK, "out"), { recursive: true });
console.log(`${candidates.length} all-SVG bundles to measure\n`);

// engine build once (into WORK/out; the shipped patched engine in
// packages/engine is untouched — recipes are pure data)
const outdir = join(WORK, "out");
execFileSync(PY, ["tools/build_engine.py", "--outdir", outdir], {
  cwd: GL,
  stdio: "ignore",
});

const report = [];
for (const b of candidates) {
  const gt = masters
    ? join(masters, `${b.slug}-Default.png`)
    : join(WORK, `${b.slug}-gt.png`);
  try {
    if (masters) {
      if (!existsSync(gt)) throw new Error(`Missing saved master for ${b.slug}`);
    } else {
      execFileSync(ICTOOL, [
        b.bundlePath, "--export-image", "--output-file", gt, "--platform",
        "macOS", "--rendition", "Default", "--width", "1024", "--height",
        "1024", "--scale", "1",
      ]);
    }
    const build = (...extra) =>
      execFileSync(PY, [
        "tools/build_recipe.py", "--bundle", b.bundlePath, "--gt", gt,
        "--id", b.slug, "--outdir", outdir, ...lightmapArgs, ...extra,
      ], { cwd: GL, env: { ...process.env, ICTOOL } });
    const recipe = join(outdir, "recipes", `${b.slug}.mjs`);
    const pass1 = join(WORK, `${b.slug}-pass1.png`);
    const final = join(WORK, `${b.slug}-final.png`);
    // The calibration loop uses Display P3. The builder and scorer convert
    // tagged sRGB masters into that space before comparing recipe pixels.
    build(...(fitGlassGradient ? ["--fit-glass-gradient"] : []));
    execFileSync("node", ["tools/render.mjs", outdir, recipe, pass1, "--p3"], { cwd: GL });
    build("--lightmap", pass1, "--reuse-recipe");
    execFileSync("node", ["tools/render.mjs", outdir, recipe, final, "--p3"], { cwd: GL });
    const out = execFileSync(PY, ["tools/score.py", final, gt, "--p3"], { cwd: GL, encoding: "utf8" });
    const rmse = Number(out.match(/RMSE:\s*([\d.]+)/)?.[1]);
    report.push({ slug: b.slug, rmse });
    console.log(`ok ${b.slug}: RMSE ${rmse}`);
  } catch (e) {
    const error = (String(e.stderr ?? "").trim() || e.message).split("\n").at(-1);
    report.push({ slug: b.slug, rmse: null, error });
    console.error(`FAIL ${b.slug}: ${error}`);
  }
}

writeFileSync(REPORT, JSON.stringify(report, null, 2));
console.log(`\nreport: ${REPORT}`);
const scored = report.filter((r) => r.rmse != null).sort((a, b) => a.rmse - b.rmse);
for (const r of scored) console.log(`  ${r.rmse.toFixed(2).padStart(7)}  ${r.slug}`);
console.log(`${scored.length} scored, ${report.length - scored.length} failed`);
