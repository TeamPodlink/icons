# refraction (monorepo)

Podcast platform icons in two facets, flat vectors and Liquid Glass,
plus the directory website.

## Commands

- `pnpm install` — workspace install
- `pnpm --filter @podlink/icons build` — codegen + static SVGs + lib
- `pnpm --filter @podlink/icons test` — vitest (runs codegen first)
- `pnpm dev` — website on :4173 (runs data/asset/api generation first)
- `node pipeline/validate.mjs` — structural validation (any platform)
- `node pipeline/scene/compile.ts [--only <id>] [--check]` — assemble
  `icon.svg` from `scene.ts` + `fit.json` + `derived.json` (86 platforms);
  CI runs `--check`
- `node pipeline/build-assets.mjs` — render Default Liquid Glass rasters and record each bundle's
  `renderHash` (macOS + Icon Composer only). Add `--with-dark` for local Dark renders.
- `pnpm release [major|minor|patch|<x.y.z>] [--dry-run]` — the whole release:
  render, checks, R2, site deploy, tag, npm (by GitHub Actions), GitHub release.
  Rerun it to resume. A request to release covers every step, so don't stop
  for confirmation, API keys or a one-time password. Never bump versions,
  upload or publish by hand. See CONTRIBUTING.md, "Release".
- `node pipeline/vectorize-quiver.mjs --only <slug>` — QuiverAI Image-to-SVG
  trace of a platform's raster (key: QUIVERAI_API_KEY in .env); `--adopt`
  writes `icon.svg`. See the icon-to-flat-svg skill.
- `node pipeline/specular-flat.mjs apply --only <id> --layer "<selector>"` —
  the Liquid Glass specular rim (and a group shadow) into a flat as plain
  paths; law and constants: pipeline/README.md, "The specular rim in the flats"

## Architecture

```
platforms/<id>/            ← SOURCE OF TRUTH, one folder per platform
  meta.json                  name, url, aliases, guidelinesUrl,
                             flatSource (official | drawn: icon.svg provenance),
                             liquidGlass.bundles[]
                             (slug/title/variant/file/recipe/rmse/hasDark/
                             renderHash). validate.mjs requires url and
                             flatSource on active platforms.
  icon.svg                   flat 32×32 (viewBox "0 0 32 32"); GENERATED
                             when scene.ts exists — edit the scene, compile
  scene.ts, fit.json,        scene sources (pipeline/README.md, "Scene
  derived.json               sources"); VectorMaterial.json = measured material
  <Name>.icon/               Liquid Glass bundles (Icon Composer format)

packages/icons             @podlink/icons (published). Its codegen ASSEMBLES
                           src/data/platforms.json from platforms/*/meta.json
                           (lib fields only) — that file is generated+ignored.
packages/refraction        @podlink/refraction (private) — render staging +
                           release-tag holder. assets/ + manifest.json
                           generated, gitignored; releases upload to R2 via
                           pipeline/upload-assets.mjs and serve from
                           https://icon-assets.podlink.com/<version>/
                           (immutable prefixes; version = the release).
packages/engine            refraction-engine (private) — procedural engine +
                           recipes keyed by bundle slug, plus the glass-to-LUT
                           research tools (tools/, calibration/) that generate
                           engine.mjs and build recipes. Regeneration is
                           byte-stable (see pipeline/README.md); the
                           glass-to-lut skill is the conversion playbook.
apps/web                   Vite + React SPA (Cloudflare static assets,
                           icons.podlink.com — zero server code). Reads
                           lib/platforms.gen.json (pipeline/build-data.mjs).
                           Serves the static JSON API from public/api/
                           (generated).
pipeline/                  lib.mjs (readPlatforms/readBundles) + generators.
```

## Adding or changing a platform

CONTRIBUTING.md is the procedure: meta.json fields and which are
required, icon.svg rules, checks, CHANGELOG line, retirement
(deprecate if published, delete if never published). The skills in
.claude/skills/ are the maintainer playbooks: `ipatool` (source the
shipped artwork), `icon-to-flat-svg` (build icon.svg), `glass-to-lut`
(recipes).

## Where to record things

- pipeline/README.md: the script table and scene sources at the top, then
  a dated measurement ledger. Add findings as a new dated `##` section;
  don't rewrite old ones. Search it by platform id.
- packages/icons/CHANGELOG.md: every user-visible change, under
  `## Unreleased`.
- docs/: provenance for additions (sources, hashes, retrieval dates).

## Conventions

- Platform ids: flat lowercase alphanumeric (`pocketcasts`), permanent
  once published. Bundle slugs: platform id, `-variant` suffix for
  alternates (none today).
- Aliases for old/alternate spellings live in meta.json `aliases`.
- Generated files are NEVER committed: web public/{library,flat,api},
  lib/{platforms,lenses,asset-revisions}.gen.json, packages/refraction/{assets,manifest.json},
  packages/icons/{src/generated,src/data/platforms.json,static,dist}.
- Rendering runs ONLY on a maintainer Mac (ictool). CI validates
  structure and builds; it never renders.
- Shapes: the superellipse (10/11 handles) is the default flat shape
  in `packages/icons/src/core/shapes.ts`. The optional `ios` flat shape
  matches the ictool mask used on Liquid Glass renditions. The legacy
  squircle (77.2% handles) was retired 2026-09-14. See
  pipeline/README.md, "The three shapes".
- Canvas rim: both rounded flat shapes draw ictool's outer-edge light and
  shade (`shapes.<shape>.specularRim`, on by default; `specular={false}`
  in React; `square` has none). It is the canvas's own law, not the
  in-artwork specular rim. See pipeline/README.md, "The canvas rim on
  the flat shapes".
- Variants: every flat source builds `glass` (default) and `flat`.
  Effects added to approximate Liquid Glass carry `data-variant="glass"`
  / `data-flat-<attr>` markers in icon.svg; flat drops them and the
  canvas rim (`<id>-flat*.svg`, `variant="flat"`, `getIconData(id, 'flat')`).
  Brand-authored effects go in `pipeline/brand-effects.json`. See
  pipeline/README.md, "Glass and flat variants: the markers".
- Color: ictool renders are P3-coded sRGB-gamut content. Everything
  shipped (rasters, engine output) is converted P3→sRGB untagged; only
  the calibration/scoring loop stays in P3 coded space
  (`render.mjs --p3`, engine `colorSpace: "display-p3"`). See
  "Delivery encodings" in pipeline/README.md.
- Install flat icons with `npm i @podlink/icons`. Download Liquid Glass
  icons from the directory website. Asset URLs pin the immutable R2 release
  prefix `https://icon-assets.podlink.com/<version>` (version =
  packages/refraction/package.json; published by `pnpm release`).
