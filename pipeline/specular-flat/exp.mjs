// node exp.mjs <repo> <outdir> <slug> <tag> '<js mutating j>'  → <slug>-<tag>-{full,noSpec}.png
import { execFileSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const [repo, out, slug, tag, code] = process.argv.slice(2);
const sharp = createRequire(join(repo, "pipeline/x.js"))("sharp");
const { readBundles } = await import(join(repo, "pipeline/lib.mjs"));
const ICTOOL = "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool";
const b = readBundles().find((x) => x.slug === slug);
const mut = new Function("j", code);
for (const [name, extra] of [["full", () => {}], ["noSpec", (j) => { for (const g of j.groups) { g.specular = false; delete g["specular-specializations"]; } }]]) {
  const dir = join(out, `x.icon`); rmSync(dir, { recursive: true, force: true }); cpSync(b.bundlePath, dir, { recursive: true });
  const j = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8")); mut(j); extra(j);
  writeFileSync(join(dir, "icon.json"), JSON.stringify(j));
  const raw = join(out, "x.raw.png");
  execFileSync(ICTOOL, [dir, "--export-image", "--output-file", raw, "--platform", "macOS", "--rendition", "Default", "--width", "1024", "--height", "1024", "--scale", "1", "--design-generation", "27"], { stdio: "pipe" });
  writeFileSync(join(out, `${slug}-${tag}-${name}.png`), await sharp(raw).withIccProfile("srgb", { attach: false }).png().toBuffer());
}
