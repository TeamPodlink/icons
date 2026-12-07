// Cwd-relative session instrument (run from a scratch directory, maintainer Mac: needs ictool).
// node canvas-sweep.mjs <slug> <outdir> canvas-sweep.json — one bundle through ictool on each canvas fill of the
// sweep, shadows off, specular on and off (P3→sRGB 8-bit, plus the raw P3). castbox on 41 canvases is the
// instrument the shade law and the white rule were read from.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const repo = new URL("../../..", import.meta.url).pathname;
const [slug, out, variantsFile, hideSel] = process.argv.slice(2);
const sharp = createRequire(join(repo, "pipeline/x.js"))("sharp");
const { readBundles } = await import(join(repo, "pipeline/lib.mjs"));
const ICTOOL = "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool";
const b = readBundles().find((x) => x.slug === slug);
const variants = JSON.parse(readFileSync(variantsFile, "utf8"));
mkdirSync(out, { recursive: true });
const noSpec = (j) => { for (const g of j.groups) { g.specular = false; delete g["specular-specializations"]; } };
for (const [tag, rgb] of Object.entries(variants)) {
  for (const [name, extra] of [["full", () => {}], ["noSpec", noSpec]]) {
    const png = join(out, `${slug}-${tag}-${name}.png`);
    if (existsSync(png)) continue;
    const dir = join(out, `x-${slug}.icon`); rmSync(dir, { recursive: true, force: true }); cpSync(b.bundlePath, dir, { recursive: true });
    const j = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8"));
    j.fill = { solid: `srgb:${rgb.map((v) => (v / 255).toFixed(5)).join(",")},1.00000` };
    delete j["fill-specializations"];
    // hide every non-glass "plate" group so the canvas fill shows
    j.groups = j.groups.filter((g) => !g.layers.every((l) => l.glass === false && /plate|body|background/i.test(l.name ?? "")));
    for (const g of j.groups) { g.shadow = { kind: "none", opacity: 0 }; delete g["shadow-specializations"]; }
    extra(j);
    writeFileSync(join(dir, "icon.json"), JSON.stringify(j));
    const raw = join(out, `x-${slug}.raw.png`);
    execFileSync(ICTOOL, [dir, "--export-image", "--output-file", raw, "--platform", "macOS", "--rendition", "Default", "--width", "1024", "--height", "1024", "--scale", "1", "--design-generation", "27"], { stdio: "pipe" });
    writeFileSync(png, await sharp(raw).withIccProfile("srgb", { attach: false }).png().toBuffer());
    writeFileSync(join(out, `${slug}-${tag}-${name}.p3.png`), readFileSync(raw));
  }
  console.log(slug, tag, "done");
}
