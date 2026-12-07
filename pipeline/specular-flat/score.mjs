// node score.mjs <repo> <svg> <refpng> [outRaster1024.png]  → central RMSE (audit-identical math)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const [repo, svgFile, ref, outRaster] = process.argv.slice(2);
const sharp = createRequire(join(repo, "pipeline/x.js"))("sharp");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const cache = process.env.SCORE_CACHE ?? "/tmp/specular-flat-work/rast";
mkdirSync(cache, { recursive: true });
export function raster(svgText) {
  const h = createHash("sha1").update(svgText).digest("hex").slice(0, 16);
  const out = join(cache, h + ".png");
  if (existsSync(out)) return out;
  const dir = join(cache, "c" + h); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "icon.svg"), svgText);
  writeFileSync(join(dir, "wrap.html"), `<!doctype html><html><head><style>html,body{margin:0;padding:0}img{width:1024px;height:1024px;display:block}</style></head><body><img src="icon.svg"></body></html>`);
  for (let t = 0; t < 3 && !existsSync(out); t++) { try { execFileSync(CHROME, ["--headless=new", "--disable-gpu", `--screenshot=${out}`, "--window-size=1024,1024", "--default-background-color=00000000", join(dir, "wrap.html")], { stdio: "ignore" }); } catch {} }
  rmSync(dir, { recursive: true, force: true });
  return out;
}
const r256 = async (p) => (await sharp(p).resize(256, 256).ensureAlpha().raw().toBuffer());
export async function central(a, b) {
  const [f, g] = await Promise.all([r256(a), r256(b)]);
  let s = 0, n = 0;
  for (let y = 51; y < 205; y++) for (let x = 51; x < 205; x++) { const i = (y * 256 + x) * 4; const af = f[i + 3] / 255, ag = g[i + 3] / 255;
    for (let k = 0; k < 3; k++) { const d = Math.round(g[i + k] * ag + 128 * (1 - ag)) - Math.round(f[i + k] * af + 128 * (1 - af)); s += d * d; } n++; }
  return Math.sqrt(s / (n * 3));
}
if (svgFile) {
  const png = raster(readFileSync(svgFile, "utf8"));
  if (outRaster) copyFileSync(png, outRaster);
  if (ref) console.log((await central(png, ref)).toFixed(3));
}
