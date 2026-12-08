// Every effect we add to approximate Liquid Glass must be marked in the
// source so the flat variant can drop it (packages/icons/scripts/variants.ts;
// pipeline/README.md, "Glass and flat variants: the markers"). This finds
// effect-looking markup that survives the flat variant and is not a listed
// brand-authored effect (pipeline/brand-effects.json).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sourceVariant } from "../packages/icons/scripts/variants.ts";
import { root } from "./lib.mjs";

const EFFECT_ID = /-specular-|-material-|refraction|shadow|glow|baked/i;
const brandEffects = JSON.parse(readFileSync(join(root, "pipeline/brand-effects.json"), "utf8"));

/** Problems in one source file: unmarked effects and malformed markers. */
export function unmarkedEffects(id, svg) {
  const allowed = brandEffects[id] ?? {};
  const problems = [];
  for (const m of svg.matchAll(/\sdata-variant\s*=\s*"([^"]*)"/g))
    if (m[1] !== "glass" && m[1] !== "flat") problems.push(`data-variant="${m[1]}" (must be "glass" or "flat")`);
  let flat;
  try {
    flat = sourceVariant(svg, "flat");
  } catch (e) {
    return [...problems, `cannot derive the flat variant: ${e.message}`];
  }
  const seen = new Set();
  const flag = (what, ref) => {
    if (allowed[ref] || seen.has(ref)) return;
    seen.add(ref);
    problems.push(`${what} "${ref}" survives the flat variant — mark it data-variant="glass" (or data-flat-<attr>), or list it in pipeline/brand-effects.json if the brand drew it`);
  };
  for (const m of flat.matchAll(/<filter\b[^>]*\sid="([^"]+)"/g)) flag("filter", m[1]);
  for (const m of flat.matchAll(/\sid="([^"]*(?:-specular-|refraction)[^"]*)"/g)) flag("effect element", m[1]);
  for (const m of flat.matchAll(/\s(?:filter|mask|clip-path)\s*=\s*"url\(#([^)]+)\)"/g))
    if (EFFECT_ID.test(m[1])) flag("effect reference", m[1]);
  return problems;
}

/** Allowlist entries naming an id the source no longer has. */
export function staleBrandEffects(readSvg) {
  const stale = [];
  for (const [id, entries] of Object.entries(brandEffects)) {
    if (id.startsWith("_")) continue;
    const svg = readSvg(id);
    for (const ref of Object.keys(entries))
      if (!svg?.includes(`id="${ref}"`)) stale.push(`${id}: brand-effects.json lists "${ref}", which icon.svg no longer has`);
  }
  return stale;
}
