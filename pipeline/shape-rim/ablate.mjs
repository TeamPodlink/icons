// Session instrument (maintainer Mac: needs ictool).
// node ablate.mjs <repo> <outdir> <Default|Dark> slug… — real bundles as-is and with specular off on every
// group, P3→sRGB 8-bit. The canvas rim is the same in both: it is not the groups' specular.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const [repo, out, rendition, ...slugs] = process.argv.slice(2);
const sharp = createRequire(join(repo, "pipeline/x.js"))("sharp");
const { readBundles } = await import(join(repo, "pipeline/lib.mjs"));
const ICTOOL = "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool";
const V = { full: () => {}, noSpec: (j) => { for (const g of j.groups) { g.specular = false; delete g["specular-specializations"]; } } };
mkdirSync(out, { recursive: true });
for (const slug of slugs) {
  const b = readBundles().find((x) => x.slug === slug);
  for (const [name, mut] of Object.entries(V)) {
    const png = join(out, `${slug}-${name}-${rendition}.png`);
    if (existsSync(png)) continue;
    const dir = join(out, `x.icon`);
    rmSync(dir, { recursive: true, force: true }); cpSync(b.bundlePath, dir, { recursive: true });
    const j = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8")); mut(j);
    writeFileSync(join(dir, "icon.json"), JSON.stringify(j, null, 2));
    const raw = png + ".raw.png";
    execFileSync(ICTOOL, [dir, "--export-image", "--output-file", raw, "--platform", "macOS", "--rendition", rendition, "--width", "1024", "--height", "1024", "--scale", "1", "--design-generation", "27"], { stdio: "pipe" });
    writeFileSync(png, await sharp(raw).withIccProfile("srgb", { attach: false }).png().toBuffer());
    rmSync(raw); rmSync(dir, { recursive: true, force: true });
  }
  console.log(slug, rendition, "done");
}
