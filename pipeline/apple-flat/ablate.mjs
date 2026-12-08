// Apple Podcasts through ictool with parts of the material switched off
// (maintainer Mac: needs Icon Composer's ictool). 1024 px, Default macOS
// rendition, design generation 27, squashed P3 → untagged sRGB exactly as
// build-assets.mjs squashes the shipped master.
//
//   node pipeline/apple-flat/ablate.mjs <outdir>
//
// material.py reads the spec-off targets and the person's transmittance
// pairs; shadow-law.py reads the single-shadow pairs; refract.py reads the
// refraction pairs. `full` must equal packages/refraction/assets/apple.png
// byte for byte in pixels.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { root } from "../lib.mjs";

const out = process.argv[2];
if (!out) { console.error("usage: node pipeline/apple-flat/ablate.mjs <outdir>"); process.exit(2); }
const ICTOOL = [
  "/Applications/Icon Composer.app/Contents/Executables/ictool",
  "/Applications/Xcode.app/Contents/Applications/Icon Composer.app/Contents/Executables/ictool",
].find(existsSync);
if (!ICTOOL) throw new Error("Install Icon Composer or Xcode to render the ablations");
const bundle = join(root, "platforms/apple/ApplePodcasts.icon");
mkdirSync(out, { recursive: true });

const group = (j, name) => j.groups.find((g) => g.layers.some((l) => l.name.includes(name)));
const noShadow = (g) => { g.shadow = { kind: "none", opacity: 0 }; };
const noSpecular = (j) => j.groups.forEach((g) => { g.specular = false; });
const hide = (j, ...names) => names.forEach((n) => { group(j, n).hidden = true; });
const noRefraction = (j, ...names) => names.forEach((n) => { group(j, n).refractivity = { enabled: false, strength: 0, depth: 0 }; });
const VARIANTS = {
  full: () => {},
  // the rims: everything but the specular (material.py's target for the person)
  specOff: noSpecular,
  specShOff: (j) => { noSpecular(j); j.groups.forEach(noShadow); },
  // material.py's targets for the two rings: nothing above them in the way
  so_onlyRing1: (j) => { noSpecular(j); hide(j, "person", "circle2"); },
  so_noPerson: (j) => { noSpecular(j); hide(j, "person"); },
  // one shadow at a time, specular off (shadow-law.py)
  so_shPerson: (j) => { noSpecular(j); noShadow(group(j, "circle1")); noShadow(group(j, "circle2")); },
  so_onlyRing1_shOff: (j) => { noSpecular(j); j.groups.forEach(noShadow); hide(j, "person", "circle2"); },
  so_noPerson_sh1: (j) => { noSpecular(j); hide(j, "person"); noShadow(group(j, "circle2")); },
  so_personOnly: (j) => { noSpecular(j); hide(j, "circle1", "circle2"); },
  so_personOnly_shOff: (j) => { noSpecular(j); j.groups.forEach(noShadow); hide(j, "circle1", "circle2"); },
  // the bare plate: with so_personOnly, the person's transmittance row by row
  so_plate: (j) => { noSpecular(j); hide(j, "person", "circle1", "circle2"); },
  // refraction off, on the person and on the inner ring (refract.py)
  refrOff: (j) => noRefraction(j, "person"),
  refrOffRing2: (j) => noRefraction(j, "circle2"),
  so_refrOff: (j) => { noSpecular(j); noRefraction(j, "person"); },
  // the key's other spellings, to show ictool reads it: disabled, strength 0
  // and no key at all equal refrOff pixel for pixel; depth 0 and twice the
  // strength are renders of their own
  refrDisabled: (j) => { group(j, "person").refractivity.enabled = false; },
  refrStrength0: (j) => { group(j, "person").refractivity.strength = 0; },
  refrDepth0: (j) => { group(j, "person").refractivity.depth = 0; },
  refrAbsent: (j) => { delete group(j, "person").refractivity; },
  refrStrong: (j) => { group(j, "person").refractivity.strength = 0.78; },
};

for (const [name, mutate] of Object.entries(VARIANTS)) {
  const png = join(out, `${name}.png`);
  if (existsSync(png)) continue;
  const dir = join(out, "x.icon");
  rmSync(dir, { recursive: true, force: true });
  cpSync(bundle, dir, { recursive: true });
  const doc = JSON.parse(readFileSync(join(dir, "icon.json"), "utf8"));
  mutate(doc);
  writeFileSync(join(dir, "icon.json"), JSON.stringify(doc));
  const raw = join(out, "x.raw.png");
  execFileSync(ICTOOL, [
    dir, "--export-image", "--output-file", raw, "--platform", "macOS", "--rendition", "Default",
    "--width", "1024", "--height", "1024", "--scale", "1", "--design-generation", "27",
  ], { stdio: "pipe" });
  writeFileSync(png, await sharp(raw).withIccProfile("srgb", { attach: false }).png().toBuffer());
  rmSync(raw, { force: true });
  rmSync(dir, { recursive: true, force: true });
  console.log("wrote", png);
}
