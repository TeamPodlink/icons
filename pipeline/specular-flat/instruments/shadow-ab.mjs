// Cwd-relative session instrument (run from a scratch directory, maintainer Mac: needs ictool).
// node shadow-ab.mjs — Apple Podcasts through ictool three ways (full, person shadow off, person hidden), in
// sRGB and raw P3, into apple/. The A/B the shadow-constant verdict rests on (shadow-ab.py reads it).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const repo = new URL("../../..", import.meta.url).pathname;
const sharp = createRequire(join(repo, "pipeline/x.js"))("sharp");
const { readBundles } = await import(join(repo, "pipeline/lib.mjs"));
const ICTOOL = "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool";
const b = readBundles().find((x) => x.slug === "apple");
const isPerson = (g) => g.layers.some((l) => /person/.test(l.name));
const V = {
  full: () => {},
  personShadowOff: (j) => { for (const g of j.groups) if (isPerson(g)) { g.shadow = { kind: "none", opacity: 0 }; delete g["shadow-specializations"]; } },
  personHidden: (j) => { for (const g of j.groups) if (isPerson(g)) g.hidden = true; },
};
for (const [name, mut] of Object.entries(V)) for (const raw of [false, true]) {
  const png = `apple/${name}${raw ? ".p3" : ""}.png`; if (existsSync(png)) continue;
  const dir = "apple/x.icon"; rmSync(dir, { recursive: true, force: true }); cpSync(b.bundlePath, dir, { recursive: true });
  const j = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8")); mut(j); writeFileSync(join(dir, "icon.json"), JSON.stringify(j));
  const r = "apple/x.raw.png";
  execFileSync(ICTOOL, [dir, "--export-image", "--output-file", r, "--platform", "macOS", "--rendition", "Default", "--width", "1024", "--height", "1024", "--scale", "1", "--design-generation", "27"], { stdio: "pipe" });
  writeFileSync(png, raw ? readFileSync(r) : await sharp(r).withIccProfile("srgb", { attach: false }).png().toBuffer());
}
