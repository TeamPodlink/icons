// node ablate.mjs <repo> <outdir> slug [slug…] — ictool ablation renders, P3→sRGB 8-bit.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const [repo, out, ...slugs] = process.argv.slice(2);
const require = createRequire(join(repo, "pipeline/x.js"));
const sharp = require("sharp");
const { readBundles } = await import(join(repo, "pipeline/lib.mjs"));
const ICTOOL = "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool";
const V = {
  full: () => {},
  noSpec: (j) => { for (const g of j.groups) { g.specular = false; delete g["specular-specializations"]; } },
  noShadow: (j) => { for (const g of j.groups) { g.shadow = { kind: "none", opacity: 0 }; delete g["shadow-specializations"]; } },
  noTransl: (j) => { for (const g of j.groups) { g.translucency = { enabled: false, value: 0 }; delete g["translucency-specializations"]; } },
  specOnly: (j) => { V.noShadow(j); V.noTransl(j); },
  noSpecNoShadow: (j) => { V.noSpec(j); V.noShadow(j); },
  off: (j) => { V.noSpec(j); V.noShadow(j); V.noTransl(j); for (const g of j.groups) { delete g["blur-material"]; for (const l of g.layers) { l.glass = false; delete l["glass-specializations"]; } } },
  canvas: (j) => { V.off(j); for (const g of j.groups) g.hidden = true; },
  glassBare: (j) => { V.noSpec(j); V.noShadow(j); V.noTransl(j); },
};
mkdirSync(out, { recursive: true });
for (const slug of slugs) {
  const b = readBundles().find((x) => x.slug === slug);
  for (const [name, mut] of Object.entries(V)) {
    const png = join(out, `${slug}-${name}.png`);
    if (existsSync(png)) continue;
    const dir = join(out, `${slug}-${name}.icon`);
    rmSync(dir, { recursive: true, force: true }); cpSync(b.bundlePath, dir, { recursive: true });
    const j = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8")); mut(j);
    writeFileSync(join(dir, "icon.json"), JSON.stringify(j, null, 2));
    const raw = png + ".raw.png";
    execFileSync(ICTOOL, [dir, "--export-image", "--output-file", raw, "--platform", "macOS", "--rendition", "Default", "--width", "1024", "--height", "1024", "--scale", "1", "--design-generation", "27"], { stdio: "pipe" });
    writeFileSync(png, await sharp(raw).withIccProfile("srgb", { attach: false }).png().toBuffer());
    rmSync(raw); rmSync(dir, { recursive: true, force: true });
  }
  console.log(slug, "done");
}
