# pipeline

Generation and validation for the monorepo. Sources live in
`platforms/`; everything generated is gitignored and reproduced by these
scripts.

To add or change a platform, start with
[CONTRIBUTING.md](../CONTRIBUTING.md). This file has three parts:

1. **Scripts**: the table below.
2. **[Scene sources](#scene-sources)**: how 86 flat icons are compiled
   from `scene.ts`, `fit.json` and `derived.json`.
3. **The ledger**: everything after that. It is a dated record of
   measurements, laws and per-platform decisions. Search it by platform id
   (`pocketcasts`) or by a law's name ("canvas rim", "stop law").
   Later entries can correct earlier ones, and the heading says so. Add
   new findings as a new dated `##` section rather than editing old ones.
   [Records kept outside this ledger](#records-kept-outside-this-ledger)
   lists rounds that were written up in their own files.

For SVG optimizations, compare each changed export with its previous
version at **1024 × 1024 only**. Render both on the same #888 background
and measure full-frame RGB RMSE on a 0–255 scale. Prefer the smallest
visually faithful result below 5 RMSE.

| Script | Platform | What it does |
| --- | --- | --- |
| `audit-strokes.py` | Python 3.9+ with fontTools, NumPy and SciPy | [Find possible strokes](#stroke-candidates-and-layered-borders-2026-12-11) or [standalone circular paths](#2026-12-12--jiosaavn-and-circle-candidates) in built Flat or Glass SVGs. Read-only. |
| `review-store-materials.mjs` | macOS + Icon Composer 27 | Stages 36 material combinations per platform against refreshed store artwork. Does not adopt candidates automatically. See [October material review](liquid-glass-review-2026-10.md). |
| `validate.mjs` | any (CI) | Structural checks: meta.json schema (`name`, `categories`, `added`; active platforms need `url` + `flatSource`; the `deprecated` shape), bundle slugs/dirs, icon.json parses, layer assets exist, size caps, recipe presence, and each bundle's `renderHash` against its current content (a bundle edited since its last render fails) |
| `build-data.mjs` | any | Emits `apps/web/lib/platforms.gen.json` — the merged dataset the site renders (debug categories are computed in the site lib from these fields) |
| `sync-web-assets.mjs` | any | Copies Liquid Glass rasters and flat SVGs into `apps/web/public/`. Emits content revisions so Compare reloads changed inputs. Skips the raster copy when `VITE_ASSET_BASE` is set (production builds serve rasters from R2). Compare uses lossless PNG masters. |
| `scene/compile.ts` | any (CI: `--check`) | Assembles `icon.svg` for scene-source platforms; see [Scene sources](#scene-sources) |
| `release.mjs` | **maintainer Mac** (`gh`, `cf` and Wrangler logins) | `pnpm release`: bumps, renders, checks, publishes the rasters, pushes `main`, tags (npm publishes from `release.yml`) and creates the GitHub release. Rerun to resume. `--dry-run` checks logins and prints the version. Version rules are in `release-notes.mjs` |
| `upload-assets.mjs` | maintainer (`cf` and Wrangler logins) | Publishes Default assets and `manifest.json` to R2 under the immutable `<version>/` prefix and refreshes the PNG size snapshot. Uploads only missing files, retries failures, and refuses if a published file differs. `--force-verify` only compares. Use `--zip <out>` for a release archive and `--dry-run` to work offline |
| `build-assets.mjs` | **macOS + Icon Composer** | Renders Default macOS squircles via ictool as 32–512 px AVIF and WebP and 1024 px PNG files in `packages/refraction/assets`. Records `renderHash` in platform metadata. Use `--only <slug>` to render one bundle and `--with-dark` to render Dark locally. |
| `build-svg-icons.mjs` | **macOS + Icon Composer + Chrome** | Builds `.icon` bundles from platforms' flat `icon.svg` (glassless platforms only), then attempts the dark-variant SPLIT on each by default. Emits review sheets for visual QA. See the header comment for modes, flags, and the split rules (Apple's automatic dark derivation, monochrome-only whitening, knockout detection) |
| `build-recipes.mjs` | **macOS + Icon Composer** | Runs the two-phase procedural-recipe pipeline (`packages/engine/tools`) over all-SVG bundles and reports RMSE vs ictool; `--adopt <maxRmse>` copies winners into `packages/engine/recipes`, sets recipe/rmse in meta.json, and regenerates `recipeSlugs`. Set `PYTHON` to a venv with numpy+Pillow |
| `survey-icon-spec.mjs` | any (corpus: maintainer Mac) | Surveys every icon.json's field space (key paths, types, observed values/ranges) into the COMMITTED `apps/web/lib/icon-spec-survey.json` that powers the site's `.icon` format docs. `--corpus <dir>` adds a local first-party corpus (extract with [decant](https://github.com/kylebshr/decant); Apple bundles stay out of the repo) |
| `fetch-popularity.mjs` | any (network) | Fetches [OP3](https://op3.dev)'s top-apps query (percent shares of podcast downloads by app), maps app names → catalog platform ids (normalized name/alias match + a judgment-call override map; iTunes sums into apple), and writes the COMMITTED `apps/web/lib/op3-popularity.json` that drives the site's "Popular" sort. Fetch failure exits nonzero without touching the snapshot (the deploy workflow runs it `continue-on-error`, so an OP3 outage ships the committed baseline). Env: `OP3_TOKEN` (defaults to OP3's public preview token) |

The web app's `predev` and `prebuild` build the flat icon package,
generate platform data, and sync public assets. The package generates
its data and SVGs through `codegen` and `build:static`.
Committed-snapshot convention: data that needs the network or a
maintainer environment (`icon-spec-survey.json`, `op3-popularity.json`)
is fetched explicitly by its script and COMMITTED — dev and CI builds
read the checked-in baseline and never hit the network at build or
request time.

## Scene sources

86 platforms (pilot `apple`, `overcast`, `pocketcasts`, 78 migrated icons, and the new `brink`, `fediverse`, `himalaya`, `tripod` and `wherever`) use split scene sources in place of hand-maintained `icon.svg`:

- `scene.ts` — human-authored plain data (erasable TypeScript, imported natively by Node): plate, artwork paths/rects/circles/ellipses (`rectElement` keeps a source's `<rect>`, which Chrome antialiases differently from the same rectangle as a path; `flatD`, `flatTransform`, or `cutouts` where glass and flat differ; `overlays` for shared-path multi-paint stacks), single or multi-step transforms, per-shape strokes (optional `lineCap`/`lineJoin`), clips/masks, layer stack with enabled effects (`shadow`, `fade`, `rim`, `translucentEdge`, optional `localEffects`), and optionally nested groups (`children`, `blur`, and per-facet artwork `filter`). An `artwork` item draws a vendored official SVG unmodified (ids prefixed; `dropFilters: 'blur'` strips its blur passes), as `subscribeonandroid` does with Google's Android robot heads in `official/`.
- `fit.json` — tool-fitted parameters: paints (solid, linear, or radial gradients with optional `transform`, `stopsFrom`, `[offset, color]` / `[offset, color, opacity]` stops, and optional element `opacity`), drop (optional `dx`)/rim/chromatic shadows (drop and rim take `knockout`, which cuts the shadow out under the layer so a fade does not show it through), fade ramps (optional `bounds`), group blurs, artwork `filters` (`drop`, `inset`, `hardAlphaDrop`, `hardAlphaHighlight`), and rim options (`d`, `e`, `maxMiss`, `compact: { tol, bias, prec }`, paints, supplemental `insideShade`/`edgeLight` paints).
- `derived.json` — committed lockfile of tool-derived geometry (`rims`, `paths`) with a `source` label and a SHA-256 `key` over `derive.ts` inputs. Every imported path carries a `; key <12 hex>)` stamp in `source`. A scene can declare `derivedPathInputs` for external paths that depend on different artwork (e.g. `xiaoyuzhou`, `moonfm`, `threads`, `rumble`).
- `icon.svg` — generated output committed alongside sources so package and web scripts work unchanged. Legacy writers (`pipeline/specular-flat.mjs apply` targeting `icon.svg`, `pipeline/podcastrepublic-flat/generate.mjs` without `--out`) refuse to overwrite it when `scene.ts` exists.

Commands:

- `node pipeline/scene/compile.ts [--only <id>] [--check]` — pure string assembly (no CanvasKit); emits glass + flat markers (`data-variant`, `data-flat-*`). `--check` verifies rim keys and imported path key stamps, and checks every `icon.svg` byte-for-byte.
- `node pipeline/scene/derive.ts --only <id>` — regenerates specular rim bands via pinned `canvaskit-wasm` (`bands.mjs` + `compact.mjs`, defaults `tol: 0.001`, `bias: 0.00005`, `prec: 3`) and updates `derived.json` with a fresh `key`. Shares compiler outline/transform resolution to support paths, rects, circles, ellipses, strokes, shape/layer multi-step transforms, clips, and artwork masks; external paths and separately fitted multi-pass light bands keep their stamps until refitted. Refuses to overwrite rims labelled `(imported` unless given `--replace-imported`.

Apple Podcasts refit chain (first step requires macOS + `ictool`; run `derive.ts --only apple` first if artwork or `rim.compact` changed):

```sh
node pipeline/apple-flat/ablate.mjs "$work/abl"
python3 pipeline/apple-flat/refract.py            # writes stamped refraction.* paths to derived.json
python3 pipeline/apple-flat/material.py --abl "$work/abl" --work "$work"  # writes paints/fades/shadows/rim paints to fit.json
node pipeline/scene/compile.ts --only apple       # assembles platforms/apple/icon.svg
```

## 120-icon Liquid Glass outline audit & compaction pass (2026-12-11)

Inspected all 120 Liquid Glass superellipse SVGs side-by-side with Outline Mode
wireframes plus automated rim-compaction, `derived.paths`, and gradient-stop
audits across all 87 scene sources and 120 static exports. Executed across four
disjoint batches without touching any `.icon` bundle (all `renderHash` values
preserved):

1. **Serializer gradient fixes & generalization (`packages/icons/scripts/serialize-svg.ts`, 27 unit tests added and wired into `vitest.config.ts`):**
   - Fixed gradient-body regexes in `reduceGradientStops`, `deduplicateSvgResources`,
     and `convertWhiteLuminanceMasks` to exclude self-closing `<…Gradient …/>`
     tags (which previously swallowed the following gradient, blocking stop
     reduction on `bluesky_5..13` and other `href`-sharing gradients).
   - Generalized `reduceMonoOpacityStops` to `reduceGradientStops` (4-channel
     sRGB+alpha DP subsetting within `1/255` plus sampled 8-bit check on rounded
     glass exports), aliased and removed exact-duplicate gradients directly, and
     normalized integer `rgb(r,g,b)` color attributes to shortest hex
     (`−9,842 B` across 360 glass exports + `−2,844 B` pixel-identical across 360
     flat exports; Chrome RGB `maxDiff <= 1` on glass, `0` on flat).
2. **Generated specular rim compaction (45 scene-source platforms):**
   - Added `compact: { tol: 0.012, bias: 0.0024, prec: 2 }` (tightened where
     needed to stay within `<= +0.05` central `audit-facet-drift` delta) across
     43 scene-source platforms still sitting on the default `0.001 / prec 3`
     deriver output (`himalaya`, `metacast`, `deezer`, `listnr`, `audible`,
     `ivoox`, `podcastrepublic`, `zvuk`, `tripod`, `iheartradio`, `soundcloud`,
     `discord`, `podverse`, `antennapod`, `sonnet` `arcs`, `fountain`,
     `podurama`, `brink`, `supercast`, `castro`, `podcastaddict`, `pocketcasts`,
     `gaana`, `globalplayer`, `truefans`, `podbean`, `downcast`, `castbox`,
     `fediverse`, `podkicker`, `playerfm`, `cashapp`, `podcastindex`, `podimo`,
     `podchaser`, `tidal`, `castamatic`, `paypal`, `patreon`, `wherever`,
     `netflix`, `radiothmanyah`, `venmo`) plus legacy tight `overcast`
     (`0.002 → 0.006 / prec 2`, `13,302 → 12,034 B` source, `>40` `0.008% → 0.004%`)
     and `apple` (`0.0015 → 0.003 / prec 3`).
   - On `apple`, also simplified noisy multi-stop gradients (`refractionOuter`
     `18 → 4`, `refractionInner` `10 → 4`, `person` `8 → 7`, `personFlat` `9 → 4`)
     and compacted its five 1024-unit `derived.paths` refraction contours
     (`2,266 → 1,693 B`) while preserving key stamps (`16,747 → 14,730 B` source;
     central drift `+0.0075`, 512 px Chrome RGB RMSE `0.3308`).
   - Combined source savings across the 45 generated-rim platforms: `−54,401 B`
     (`−37,320 B` Batch 2 + `−17,081 B` Batch 3), max central RMSE increase
     `+0.0432` (`tidal`).
3. **Imported rims & custom `derived.paths` compaction (16 platforms):**
   - Compacted imported rim and custom specular `d` strings in-place in
     `derived.json` (preserving every `(imported …; key <12hex>)` stamp) across
     `whatsapp`, `podcaststracker`, `parasocial`, `mastodon`, `rssradio`,
     `linkedin`, `siriusxm`, `sodes`, `snipd`, `rss`, `moonfm`, `twitch`,
     `rumble`, `threads`, `youtubemusic`, and `youtube` (`−7,465 B` source,
     max 512 px Chrome RGB RMSE `0.4944`, max central drift `+0.0303`, zero
     `>40` regressions).
4. **Combined impact (after PR #17 baseline):**
   - All 720 static SVGs: `3,238,386 → 3,036,949 B` (**−201,437 B / −6.22%**).
   - 360 glass static SVGs: `2,318,639 → 2,124,420 B` (**−194,219 B / −8.38%**;
     superellipse `811,140 → 746,481 B`, iOS `869,704 → 804,957 B`, square
     `637,795 → 572,982 B`).
   - 360 flat static SVGs: `919,747 → 912,529 B` (**−7,218 B / −0.78%**).
   - `packages/icons/dist/core/index.js`: `823,350 → 756,279 B` (**−67,071 B / −8.15%**).

## 120-icon flat outline audit & compaction pass (2026-12-11)

Inspected all 120 `*-flat.svg` exports side-by-side with Outline Mode
wireframes plus automated per-shape ablation, gradient-stop DP analysis, and
coordinate-precision scans. Verified 16 optimization targets across three
disjoint batches (all within `< 0.8` 512 px Chrome flat RMSE and
`<= +0.006` Liquid Glass central RMSE drift; no `.icon` bundles touched):

1. **Dead/occluded paths, redundant stops, and sub-pixel precision bloat:**
   - `buymeacoffee`: dropped 12 invisible 0-pixel Illustrator specks, 1 occluded
     `#FFDD00` fill covered by the white coffee fill, and 4 dust subpaths, plus
     compacted the cup outline (`7,769 → 4,450 B` flat, RMSE `0.49`, drift
     `1.62 → 1.59`).
   - `kofi`: dropped occluded 462 B duplicate white mug path under the opaque
     `#202020` mug and replaced the luminance mask with a smaller alpha mask
     (`3,514 → 2,996 B`, `maxDiff = 0`).
   - `podfriend`: dropped 3 occluded `<use>` eye circles drawn beneath the white
     sclera before being drawn again on top (`2,503 → 2,410 B`, `maxDiff = 0`).
   - `greatpods` (`3,817 → 2,351 B`, RMSE `0.04`), `tunein` (`5,239 → 4,015 B`,
     RMSE `0.009`), and `iheartradio` (`4,180 → 3,062 B`, RMSE `0.002`): trimmed
     6-decimal sub-pixel precision in large coordinate spaces.
   - `spreaker` (`5,652 → 3,320 B`, drift `2.84 → 2.82`), `fountain`
     (`3,729 → 3,250 B`), and `apple` (`6,310 → 5,660 B`): DP-reduced redundant
     multi-stop gradient ramps within `<= 1.5/255`.
2. **Drawn bitmap-traced contours compacted (`compactPath`):**
   - Raw icons: `goodpods` (`11,013 → 6,383 B`, RMSE `0.77`), `playapod`
     (`6,266 → 3,098 B`, RMSE `0.79`), `claromusica` (`4,574 → 2,802 B`,
     RMSE `0.79`, drift `1.243 → 1.238`).
   - Scene icons (contours compacted + rims re-derived): `sonnet`
     (`5,952 → 4,005 B` flat, `10,469 → 8,995 B` glass), `audiomack`
     (`4,093 → 2,842 B` flat, `14,616 → 9,453 B` glass), `podcastapp`
     (`3,676 → 1,494 B` flat, `11,199 → 5,724 B` glass), `kkbox`
     (`3,653 → 2,225 B` flat, `13,265 → 9,003 B` glass).

Combined totals across all 720 static exports fell from `3,427,536 B` to
`3,238,386 B` (`-189.2 KB` / `-5.5%`; flat `1,002,511 → 919,747 B`, glass
`2,425,025 → 2,318,639 B`). `@podlink/icons` `dist/core/index.js` dropped from
`871,415 B` to `823,350 B` (`-48.1 KB`).

## Xiaoyuzhou, Reddit flat split, and redundant clip/plate cleanup (2026-12-11)

- **Xiaoyuzhou (`platforms/xiaoyuzhou`):** Reduced `paints.globe` (28 → 5 stops
  at `y1=264.38`, `y2=763.62`), `frontOrbit.fade` (10 → 4 alpha stops),
  `frontOrbit.rim.shadeRegions.globe` (5 → 4 stops), replaced the jagged
  out-of-clip outer edge of `rearOrbit.refraction1` with a clean `r=9.7` arc and
  compacted `refraction1..4` (`2,495 B → 568 B`), and derived `frontOrbit.rim`
  with `compact: { tol: 0.06, bias: 0.012, prec: 2 }` (`globe.rim` at
  `{ tol: 0.012, bias: 0.0024, prec: 2 }`). Combined with serializer stripping of
  unpainted no-stroke `<path fill="none">` anchors (`serialize-svg.ts`, dropping
  the `rearOrbit` anchor path and Queue's `plate: 'none'`):
  - `xiaoyuzhou.svg`: `14,977 B → 8,793 B` (`-41.3%`)
  - `xiaoyuzhou-flat.svg`: `2,737 B → 2,419 B` (`-11.6%`, lossless)
  - `audit-facet-drift.mjs --only xiaoyuzhou`: central RMSE `4.39 → 4.38`, frame
    `15.29 → 15.30`, `>40` pixels `0%`. `Xiaoyuzhou.icon` untouched.
- **Reddit flat variant (`platforms/reddit`):** Split into a scene source using
  Reddit's official `Reddit_Icon_2Color_FullBleed.svg` for `flat` while keeping
  the existing 3D-shaded Snoo (`official/reddit-3d.svg`) for `glass`
  (`reddit-flat.svg` `4,941 B → 1,378 B`, `-72.1%`; `reddit.svg` `6,076 B`).
- **Redundant clips & same-color shapes:** Stripped eight leftover bounding-box
  `<clipPath>` wrappers (`paypal`, `podengine`, `podlp`, `podnews`, `podstation`,
  `rephonic`, `siriusxm`, `youtubemusic`), Cash App's hidden `#00e012` flat
  squircle over its `#00e012` plate (`cashapp-flat.svg` `2,390 B → 1,754 B`),
  and Podnews's `#fff` rectangle over its `#fff` plate. `@podlink/icons`
  `dist/core/index.js` is now `851.0 KB` (`872,201 B`).

## Tripod contour compaction (2026-12-11)

Measured whether Tripod's three outer/inner arms could share one rotated path:
in Tripod 2026.8's shipped layers, the arms are not exact 120° rotations (top-left
arm area `16,364 px²` vs right `15,955 px²` and bottom-left `16,027 px²`, with
up to 7 px tip-length difference at 1024 px). Strict 120° rotation scored
31.32 central RMSE at 256 px (13.11 even with per-arm fitted rigid transforms).

Instead, compacting the six independent arms in 32×32 space with `compactPath`
(`tol: 0.012` / 0.38 px at 1024 px, `bias: 0.0024`, `prec: 2`) and re-deriving
both specular rims shrinks the six arms from `8,500 B → 1,812 B` and the two
rims from `7,396 B → 4,798 B`:

- `tripod.svg`: `19,607 B → 10,418 B` (`-46.9%`; `-48.8%` from original `20,338 B`)
- `tripod-flat.svg`: `9,252 B → 2,573 B` (`-72.2%`)
- `audit-facet-drift.mjs --only tripod`: central RMSE `3.50 → 3.57`, frame
  `11.05 → 11.06`, `>40` pixels `0%`. `Tripod.icon` untouched.

## SVG export compaction pass (2026-12-11)

Two-stage reduction across the static SVG generator, variant filter, canvas
specular rim, and shared artwork serializer (`packages/icons`):

1. **Wrapper, rim, and orphan cleanup (pixel-identical):**
   - `packages/icons/scripts/variants.ts`: run `pruneOrphans()` on `glass` as
     well as `flat`, removing definitions orphaned when `data-variant="flat"`
     elements are dropped (8 radial gradients on `instagram`, 1 linear gradient
     on `podcastaddict`, `-14.3 KB` across the three glass shapes).
   - `packages/icons/src/core/shapes.ts` + `build-static.ts` + `PlatformIcon.tsx`:
     omit SVG default `offset="0"` and `stop-opacity="1"` on canvas-rim stops,
     share the four stroke rings via `<g id="…r">`, and accept an optional
     `outlineId` so rounded downloads and `<PlatformIcon>` reuse the silhouette
     `<path>` from `<mask>` / `<clipPath>` instead of emitting it twice
     (`-448 B` per `-ios.svg` from the outline alone).
   - `packages/icons/scripts/build-static.ts`: omit the no-op 32×32 `<mask>`
     and wrapper `<g>` elements on `square` downloads (`-45.6 KB` across 240
     files; aligns with `PlatformIcon`).
2. **Serializer compaction, deduplication, and fade reduction (`serialize-svg.ts`):**
   - Arc-aware SVG path tokenizer/serializer handles packed `A`/`a` flags,
     omits redundant repeated command letters, and strips default `<stop>`
     attributes (`offset="0"`, `stop-opacity="1"`) plus single-property
     `style="stop-color:…"` while preserving full numeric precision on `flat`.
   - Convert dedicated all-white luminance fade `<mask>`s to
     `style="mask-type:alpha"`, dropping repeated `stop-color="#fff"` on
     every stop (`-25.7 KB` across the three glass shapes, pixel-identical).
   - Lossless in-icon deduplication for identical `<filter>` defs, identical
     gradient stop lists via `href` (only linking children that override every
     geometry/transform attribute present on the owner, preventing `fx`/`fy`
     inheritance drift), and repeated long `<path d="…"/>` elements via
     `<defs>` + `<use>` (`podcastparrot`, `airshow`, `antennapod`, `bluesky`,
     `podcastguru`, `podbean`, `tunestr`, `castamatic`, `moonfm`, `netflix`,
     `gpodder`).
   - Exact DP piecewise-linear stop reduction (`≤ 1/255` alpha error) on
     mono-color opacity ramps in rounded glass artwork only (`flat` untouched).

Combined totals across all 720 static downloads: `3,837,866 B → 3,515,426 B`
(`-322.4 KB` raw / `-8.4%`, `-31.3 KB` gzip), with 0 unused resource defs
across all 720 files. `@podlink/icons` JS bundles ([core/index.js]) dropped
from `939,518 B` → `895,125 B` (`-44.4 KB` raw, `-4.1 KB` gzip). Verified
at 512 px in headless Chrome: all flat downloads pixel-identical
(`maxDiff = 0`, `RMSE = 0.000000`), all 240 square downloads pixel-identical
in librsvg, and maximum glass RMSE `0.196` on a 0–255 scale.

## Shipped SVG minification (2026-12-09)

Package codegen and static downloads share an artwork serializer. It
strips comments and redundant decimal zeros. On 32×32 glass artwork with
a distinct flat variant, it rounds basic geometry attributes to three
decimal places. Gradient offsets, opacities, stroke sizing, filter
offsets and blur, and non-arc path coordinates use four. Flat artwork
keeps its numeric precision. The static silhouette mask already bounds
the 32×32 viewport, so that inner viewport becomes a group.
At 512 px in Chrome, all 351 flat downloads were pixel-identical and the
maximum RGB RMSE across all 702 downloads was 0.052 on a 0–255 scale.

Every ID in a static download starts with the complete file stem and an
underscore, including the variant and shape suffixes. The gallery copies
these files directly. Core artwork IDs carry a platform, variant, and
shape namespace as applicable. React scopes artwork, clip, and rim IDs
to the component instance.

## Smaller Apple Podcasts and Overcast SVGs (2026-12-09)

Apple's refraction backdrops share three paths and select the mask with
`data-flat-mask`. The flat drops the group ID via `data-flat-id` and
both highlight paths via `data-variant="glass"`. Overcast drops
the fully opaque mask on its second layer.

The remaining material masks use alpha ramps. Apple's three fades go
from 10 stops each to 4, 7, and 5. Overcast's remaining fade goes from
10 to 3. The refits stay within 1/255 for each painted color channel
and for mask coverage, measured at the combined stop offsets of the
old and new ramps. Both sources also use shorter specular paths. Apple
rounds the refraction band mask and one highlight to whole units in
their 1024-unit coordinate space.

| Icon | Source bytes | Default glass download bytes | 512 px glass RMSE | Audit central RMSE |
| --- | ---: | ---: | ---: | ---: |
| Apple Podcasts | 21,062 → 17,692 | 18,303 → 16,137 | 0.284 | 1.676 → 1.689 |
| Overcast | 16,242 → 13,340 | 16,878 → 14,158 | 0.260 | 2.610 → 2.608 |

Headless Chrome returned the same full-frame RGB RMSE on all three
glass shapes for each icon. All six flat downloads are byte-identical.
Rounding Overcast's shared tower path changed the flat render. Applying
two-decimal rim refits across each icon exceeded the glass RMSE limit.

## Shared shadow paths in Castro and AntennaPod (2026-12-09)

Icon Composer 27.2 rendered inline paths and `<use href="#id">`
identically in a probe that exercised mask fills, mask strokes, transforms,
and opacity. The bundled shadow and glow stacks now reference paths in
`<defs>`. Stroke widths and AntennaPod's bundle path coordinates use up
to three decimal places. Across Default, Dark, Tinted Light, and Tinted
Dark, the maximum 1024 px RGB RMSE after rounding was 0.09/255.
AntennaPod's flat SVG shares paths at their original precision.

## gPodder and AntennaPod Default shadows (2026-12-09)

gPodder shares its repeated shadow and ear paths through `<use href>`
and rounds shadow stroke widths to three decimal places. `Assets/icon.svg`
went from 26,426 to 13,266 bytes and the bundle from 27,556 to 14,396
bytes. The 1024 px Default render changed by 0.020 RGB RMSE on the
0–255 scale. The rebaked recipe scores 3.00 at 1024 px.

The native shadow sweep used Icon Composer 27.2 and 256 px sRGB renders.
Central RMSE uses the audit's 60% crop. Shadow-region RMSE uses Castro's
36 px dilation around the casting mark, excluding the mark and its
antialiased edge. gPodder has no store reference. AntennaPod uses the
same Play Store raster and scoring as the earlier deduplication.

Both bundles retain their deduplicated stacks. The best gPodder trial
used a shifted gray caster with a `layer-color` shadow at 0.92. The
best AntennaPod trial combined `neutral` at 1.00 on a shifted blue
caster with `layer-color` at 0.26 on an aligned gray caster. Both
exceeded the allowed 0.50 central RMSE increase and showed a hard
outline from the shifted caster.

| Bundle and reference | Current central RMSE | Shadow off | Best native | Increase |
| --- | ---: | ---: | ---: | ---: |
| gPodder against current | 0.00 | 6.16 | 2.47 | 2.47 |
| AntennaPod against Play Store | 1.89 | 11.59 | 2.72 | 0.83 |

## Default-only Liquid Glass delivery (2026-12-08)

Default is the sole rendition for regular renders, releases, and the
website. Releases and the File size sort use Default PNG sizes. Structural
validation still checks the entire `.icon` source, including dark
specializations and assets. The dark-status audit and its QA lens are retired.

Run `node pipeline/build-assets.mjs --with-dark` to render Dark locally.
The flag refreshes each bundle's source `hasDark` from the Default and
Dark pixel comparison and stages distinct Dark files. Regular renders
preserve the recorded `hasDark`. `renderHash` uses the same whole-bundle
hash in either mode, including dark assets. The release manifest reports
`hasDark: false` because releases contain Default assets only.

## Engine regeneration

`packages/engine/engine.mjs` is generated by
`packages/engine/tools/build_engine.py` (the glass-to-LUT tooling, now
folded into this repo). Compression is a single code path: the standard
`DecompressionStream`/`CompressionStream` APIs (Node >= 18, browsers,
edge runtimes) — there is no `node:zlib` branch, so bundlers see no
Node-builtin import and need no ignore comments. The
[2026-12-07 body-light recalibration](#liquid-glass-lighting-recalibration-2026-12-07)
and [recipe builder v2](#svg-paint-in-recipe-builder-v2-2026-12-07) preceded
the current [packed-path baseline](#lossless-packing-for-stroke-heavy-recipes-2026-12-07).
Regeneration matches the committed file byte for byte.

```sh
$PYTHON packages/engine/tools/build_engine.py --outdir /tmp/engine-regen
diff /tmp/engine-regen/engine.mjs packages/engine/engine.mjs
```

## Delivery encodings

Measured 2026-08-17 (9-master sample, visible-RGB RMSE vs the
lanczos-resized 1024 master):

| encoding | 64px avg bytes | 64px avg RMSE |
| --- | --- | --- |
| AVIF q60 | 1533 | 2.71 |
| WebP q92 | 1784 | 5.73 |

AVIF q60 is both smaller and ~2× more accurate than WebP q92 at icon
sizes — WebP's chroma subsampling visibly degrades the gradient
squircles — so AVIF is the primary format and WebP q92 the no-AVIF
fallback at unchanged quality. Masters are re-encoded 8-bit (ictool
emits 16-bit/channel; the masters were 98% of the package bytes).
`manifest.json` enumerates the sizes/formats each release actually
ships — consumers should reference renditions from it rather than
assuming (browsers do not fall back across `<picture>` sources on 404).

**Color management:** ictool exports masters tagged Display P3 or sRGB.
Display P3 masters commonly encode sRGB-gamut content in P3 coordinates
(measured by `probe-gamut.mjs`). sharp neither converts nor keeps ICC profiles by
default, so every emitted tier and the squashed masters pass through
`withIccProfile("srgb", { attach: false })`: a lossless-for-this-content
P3→sRGB conversion, cheaper than tagging each tiny file with the 536B
profile. The engine's `finalize` applies the same conversion to live
renders. The recipe calibration and scoring loop uses
`colorSpace: "display-p3"` and normalizes tagged sRGB ground truth to P3.

## Asset hosting (R2)

Releases live in the `refraction-assets` R2 bucket under an immutable
`<version>/` prefix, served at `https://icon-assets.podlink.com/<version>/`.
Two things must hold for the site to work, and neither is visible from
the grid (cards only load the 128/256 AVIF through plain `<img>`):

1. **Every file is published.** The detail view's 2× hero, Copy/Download
   PNG and the Compare canvases all use the 1024px `<slug>.png`
   masters. `0.3.0` first shipped without its 251 PNGs and the detail view
   404'd until they were added (2026-12-06). `upload-assets.mjs` now
   re-lists and checksum-compares the prefix after every upload and fails
   if anything is missing or differs. It uploads only the missing files
   and refuses if a published object differs from its local file, so it
   never overwrites. `--force-verify` runs the same check, report only.
2. **The bucket has a CORS rule.** Copy, Download and Compare `fetch()` the
   rasters (or draw them on a `crossOrigin` canvas) from
   `icons.podlink.com`, which is a different origin. Without
   `Access-Control-Allow-Origin` the browser blocks them even though the
   `<img>` hero renders fine. The rule is
   [`r2-cors.json`](r2-cors.json): `GET`/`HEAD` from the site and the
   local dev server. Apply it to a new or rebuilt bucket with:

   ```sh
   npx wrangler@4.151.3 r2 bucket cors set refraction-assets --file pipeline/r2-cors.json
   npx wrangler@4.151.3 r2 bucket cors list refraction-assets   # confirm
   ```

   Check it from the command line with
   `curl -sI -H "Origin: https://icons.podlink.com" https://icon-assets.podlink.com/<version>/<slug>.png`
   — the response must carry `access-control-allow-origin`.

## Known recipe limitations

Measured 2026-08-17 by sweeping all 36 all-SVG bundles:

- glass-to-LUT v1 **requires an icon.json fill override on every
  layer** — it never reads colors from inside the SVG (its design
  principle is that fills are MEASURED from ground truth, one
  solid/linear-gradient per layer). All 35 SVG-built bundles paint via
  their artwork's internal multi-color fills and are rejected with
  `unsupported fill None`.
- TuneIn (decanted, fill-overridden layer) builds but scores RMSE 45:
  the builder's winding treatment loses the knockout-hole lettering.

Growing the recipe set therefore means builder work in
`packages/engine/tools/build_recipe.py` (per-subpath fills parsed from
SVG artwork, hole-preserving winding), not pipeline changes here. The
backlog is queryable as `recipe: false` in the bundle data (the site no
longer lensifies it — recipes are research, not a delivery problem);
`build-recipes.mjs` is the measuring harness ready for when the builder
learns those tricks.

## Small-lightmap distillation (measured verdict)

Measured 2026-08-17 across the 6 recipes: the baked residual lightmap
is 86–96% of every recipe's bytes, and all 6 store it at 512×512
(`ds: 2`) — far above what small renders need. Box-downsampling the
field and bumping `ds` (no engine changes; the sampler is
scale-aware) gives:

- **lm 64×64 (`ds: 16`)**: RMSE at 64px stays inside the adopted band
  for all six (worst 4.63 vs the 5.1 ceiling); the 6-recipe pack drops
  200.7KB → 9.4KB brotli (~1.6KB/icon).
- **lm 32×32**: still visually convincing, ~811B/icon packed.
- **No lightmap**: not faithful — Apple Podcasts' radial glow *is* its
  lightmap (RMSE 27.9).

Delivery verdict: even so, procedural does not decisively beat the
tuned rasters for small-size pages (coverage is 6/92), so rasters
remain the delivery path. The render-cost blocker was since removed:
the engine picks a small internal field resolution for small outputs
(≤256px renders in tens-to-hundreds of ms instead of 1–3 s, within
±0.4 RMSE of the exact path, which `{ exact: true }` preserves
bit-identically).

**Landed 2026-08-17:** `build_recipe.py --lm-res` (default 128) bakes
the lightmap natively at low resolution — measurably better than
post-hoc downsampling — and all six recipes were re-baked and
re-adopted with it (`build-recipes.mjs --rebake`). Recorded 1024 RMSE
band moved 1.8–5.1 → 2.2–7.6; at display sizes ≤128 the delta vs the
old recipes is ≤0.12 RMSE at 64px (spotify improved). Recipes shrank
25–60 KB → 5–12 KB raw; the 6-recipe brotli pack 200.7 KB → 24.3 KB.
`--lm-res 512` remains available when 1024-master fidelity matters.

## .icon player feasibility probes (measured 2026-08-17)

Toward a universal `.icon` player (render Apple's format directly from
declared values, no per-icon measurement). Instruments:
`packages/engine/tools/probe-gamut.mjs` and `probe-autogradient.mjs`;
lightmap analysis over the adopted recipes.

1. **The "undocumented gamut mapping" is solved — it never existed.**
   ictool composites in sRGB with plain colorimetric clipping and
   exports the result *expressed in Display-P3 coordinates* (the PNGs
   are P3-tagged). Measured across 23 declared colors: converting the
   rendered P3 pixels to sRGB matches naive matrix+clip conversion to
   worst-case 3/255. Player fills are pure math. (Side discovery: the
   shipped rasters stripped the P3 profile without converting, so browsers
   desaturated every saturated icon — fixed: `build-assets.mjs` and the
   engine's `finalize` now convert P3→sRGB, see "Delivery encodings".)
2. **`automatic-gradient` is a small fixed function.** Bottom stop =
   the declared color exactly (in sRGB); top stop = the same color
   lightened toward white by ~10–12 encoded units; linear vertical
   ramp (mid-deviation < 1 except where channel clipping bends it);
   anchors at the top when the input is near white. One lightness-grid
   fit away from implementable.
3. **Glass lighting is geometry-determined, material-invariant.** The
   overcast and overcast-premiumblue lightmaps (same geometry,
   different glass materials) correlate at **r = 0.976** with matched
   amplitude — the property a universal geometry-driven lighting model
   requires. The dark rendition's field is uncorrelated (r ≈ 0): Dark
   is separate rendering physics, needing its own model. Flat icons
   need almost none (spotify lightmap RMS 1.4 vs apple 27.2).
   Open research: reparameterize lightmaps into (edge-distance ×
   angle) coordinates to test transfer *across* geometries — the
   remaining go/no-go for universal glass lighting.
4. **(d × φ) reparameterization: right idea, too coarse as-is**
   (`probe-lightmap-lut.py`). Binning lightmap luma by signed
   distance-to-glass-edge × normal angle explains R² 0.86–0.87 of the
   near-edge field for blob-like glass (apple, overcast ×2), and the
   overcast materials correlate at r = 0.986 *in canonical
   coordinates* — material invariance holds after the transform. But
   thin features break the single-union parameterization:
   podcastrepublic (ring + triangle; 97% of its lightmap energy is
   near-edge) scores R² 0.19 because nearest-edge binning conflates
   the ring's inner/outer edges. Cross-geometry transfer between
   blob icons is partial (apple ↔ overcast r ≈ 0.6). Next iteration:
   per-layer fields instead of the silhouette union, with
   thin-feature (thickness-normalized) handling.
5. **Per-layer glass lighting: the ramp was the ring-killer, and the
   LUT transfers** (measured 2026-08-17, `probe-layer-lightmap.py`;
   supersedes item 4's parameterization). Method: fresh 1024 residual
   fields `luma(GT − pass1)` (the lm-res-128 recipe lightmaps are 8px
   texels — too coarse; item 4's numbers also flattened big arcs to
   30px chords, which wrecked near-edge distance/normal estimates), an
   authored instrument corpus rendered through ictool (disk, rings
   w24/56/120, bars, wedge × artwork fills #333/#888/#fff on gray
   canvas; thin features reuse the disk's measured material — the
   two-gray erosion has no interior on them), and a model ladder fit
   by shared-bin LSQ. Findings:
   - **podcastrepublic's R² 0.19 was never edge conflation.** Authored
     rings bin fine even under the UNION model (0.80–0.83). The killer
     is the **material y-ramp**: the family's alpha(y) curve renders
     vs pass-1's constant measured alpha as a residual ramp
     `(a_fam(y)/mean(a_fam) − 1) · alpha0 · (gcLuma − base)` — family
     curve at the layer's **declared translucency** (undeclared → t0,
     ramp-free: overcast's undeclared glass shows none), amplitude
     from the recipe's own alpha/gc and the flat composite beneath.
     Fitted amplitudes on every single-layer bundle: 0.92–1.11 of the
     law (sign flips confirmed: white ring +, #888-on-gray −, diskd —
     all as predicted). All recipe-derivable: zero target measurement.
   - **Model form** (per-contour additive (d×φ×thickness-class) LUT +
     the ramp): per-bundle R² 0.84–0.99 on all 14 bundles — pcr 0.92,
     ring56w 0.91 (union: 0.30 both), apple 0.99, overcast 0.84.
   - **Zero-measurement transfer** (LUT fit on all other bundles' 
     ramp-removed fields + derived ramp): R² 0.57–0.91 / r 0.75–0.97
     for 12 of 14; apple 0.03.
   - **End-to-end** (pass-1 recipe + PREDICTED lightmap, leave-target-
     out, rendered and scored vs ictool at 1024/64): podcastrepublic
     **5.36**/6.41, overcast-premiumblue **6.28**/6.14, overcast
     **7.28**/8.26 (vs pass-1 9.8–10.7 and same-res measured bakes
     3.05–4.73; measured band 2.2–7.6) — inside or at the edge of the
     adopted band with no measurement of the target. **apple 28.1**
     (pass1 28.6): its lavender bloom — half its residual energy lives
     >48px from any edge — is an interior-lighting regime of highly
     TRANSPARENT glass (its circles measure alpha 0.165–0; every other
     bundle ≥0.72) that the corpus never sampled and edge kernels
     cannot express.
   - Verdict: **conditional GO.** Universal glass lighting = per-contour
     edge LUT (shared) + family material ramp (translucency-declared,
     recipe-amplitude) covers normal-alpha glass at predicted-lightmap
     RMSE 5.4–7.3; the open cell is the low-alpha interior bloom
     (needs a translucent-artwork instrument sweep, apple-class), and
     ramp anchoring (canvas-y vs glass-bounds-y) stayed indistinguishable
     on this corpus (all instruments span similar y; an off-center
     high-contrast glass decides it). Prior-claim corrections: item 4's
     R² 0.86–0.87 union numbers don't reproduce on fresh unquantized
     fields (apple 0.80, overcast 0.50 — the baked lightmaps' deadzone
     quantization zeroed noise), and item 3's material invariance
     holds for edge lighting but NOT for the interior ramp, which is
     material- (artwork-lightness-) and translucency-dependent.
6. **`automatic-gradient` fit** (33-color sweep): below ~0.775
   lightness the gradient is [lightened(input), input]; above, it
   flips to [input, darkened(input)]. The lightening is
   hue-preserving (rides the dominant channels, small additive floor
   near black) with span 7–18 encoded units showing clean sawtooth
   jumps at the 0.25/0.50/0.75 lightness quartiles — a closed form is
   open, but the measured gray + hue ladders make a table-driven
   implementation (interpolated anchors) viable now.

## Flat-icon player milestone (measured 2026-08-17)

`packages/engine/tools/translate_icon.py` translates a flat `.icon`
bundle (no glass layers, SVG art) into an engine recipe with **zero
ictool measurement**: fills via the solved sRGB-clip/P3-coded color
model, `automatic-gradient` via the measured ladder, and per-subpath
SVG fills parsed from the artwork — the capability whose absence
rejected 35/36 bundles in the original recipe sweep.
`pipeline/translate-sweep.mjs` validates every flat bundle end-to-end
against fresh ictool ground truth.

Result across the catalog + first-party corpus: **37 flat bundles
scored, median RMSE 4.16, 26/37 at ≤ 5.5** — measured-recipe-band
fidelity from declared values alone (spotify: 4.64 translated vs 2.18
fully measured; the residual is a small uniform color offset within
the gamut probe's ±3/255 tolerance plus edge AA). The remaining tail
is enumerated SVG-feature work, not model error: `<use>`
instantiation (deepcast 183, podfriend 43), radial + multi-stop
gradients (tunestr 91, itunes 30), the pre-existing knockout-winding
limitation (tunein 70), and sonnet (9.6, gradient-free,
unattributed). Iteration history: the first sweep's entire
40–149 tail was two causes — unrendered-subtree handling
(defs/clipPath) and the CSS Color 4 `color(display-p3 …)` fill
syntax.

**The CoreSVG gradient-stop law (solved 2026-08-17,
`probe-gradient-law.py`).** SVG gradient midtones initially missed by
up to 45/255 in the green channel while solid fills of the same
colors were exact. Nine candidate interpolation spaces all failed
(best 11.7 RMSE); the decisive instruments: hex sRGB and
color(display-p3) stops produce the identical curve (it's the
gradient machinery, not color parsing), and a blue→black ramp — both
stops zero-green — shows the added green is perfectly LINEAR in t, so
the ramp is a plain encoded-sRGB lerp of TRANSFORMED stops. A 4×4×4
constant-stop sweep (64 ictool renders of C→white gradients) measured
the transform directly: only green changes, clamped in linear sRGB to
a range set by the other channels —

    G' = clamp(G, kR·R + kB·B, span + kR·R + kB·B)
    kR = 0.0185, kB = 0.0320, span = 0.9540   (linear light)

— fit RMSE 0.18/255 over the grid; all ten instrument pair-curves
reproduce at ≤ 1.2 RMSE (violet→teal was 9.9 under the best guess).
The signature of stops being round-tripped through a working space
with a different green primary and clipped there. Applying the law in
translate_icon.py (gradient stops only): jam 13.2 → 1.60, resso
2.84 → 2.40. podvine improved but keeps an unrelated residual
(14.6; its background field fits at ~6.9 under the law, axis
verified — the remainder sits at glyph edges, unattributed).

**Multi-stop gradients + stroked rings (2026-08-17).** The engine's
path-gradient fill gained optional multi-stop support (`st` offsets +
`cs` colors; old two-stop recipes verified bit-identical), and the
translator emits every stop through the stop law instead of
truncating to endpoints — iTunes' 16-stop rainbow was the forcing
case. Strokes on closed smooth subpaths translate as normal-offset
annulus outlines (24 samples/cubic; general open-path stroking still
warned). itunes: 29.8 → **2.20** (its two failure causes were the
muted endpoint-only gradients and the dropped stroked ring).
Per-stop `stop-opacity` ≥ 0.9 is dropped silently, lower values warn.

**`<use>` + radial gradients (2026-08-17).** `<use>` instantiates
shape targets by id (defs included) with x/y/transform context;
radial gradients render through a new engine fill primitive — an
inverse affine into unit-circle space (`t = |M·p|`), sharing the
multi-stop machinery, translated from `radialGradient` cx/cy/r +
gradientTransform (userSpaceOnUse; focal points and
objectBoundingBox warned). Fixing them also unearthed a latent
attribute-parsing bug (`d=` matched inside `id=`; lookups now anchor
on whitespace) that had hidden netflix from the sweep entirely.
deepcast 183 → **2.17**, podfriend 43 → 8.5, tunestr 91 → 9.0.

**Polyline, the placement law, and the auto-gradient transfer fix
(2026-08-17).** Three fixes from gallery review: `<polyline>` joins
the shape set (netflix's right stem — its N is two paths and a
polyline); a viewBox instrument sweep through ictool (7 cases)
measured the real default for position-less layers — **scale = 1,
one SVG unit = one canvas unit, centered, canvas-clipped** (the
1200×500 case proves clipping over fitting; the prior `1024/natural`
guess in both the translator and `build_recipe.py` was benign only
because every validated bundle had a 1024 viewBox — both now
synced); and `automatic-gradient` no longer double-applies the
transfer for display-p3 inputs (tunein's navy canvas rendered near
black). netflix 27 → 12.4, tunein 70 → 18.2 — with the knockout
lettering rendering correctly, refuting the assumed winding cause.

**The layer-content color law (solved 2026-08-17, style-probe
instruments).** The "duller reds" lead resolved into ictool's most
cursed behavior yet, measured across ~20 instrument bundles:

- **Canvas fills** composite in sRGB (probe-gamut; unchanged).
- **Solid layer colors + fill overrides declared in sRGB** (hex,
  `srgb:`) leak through **unconverted** — raw numbers relabeled as
  P3 — when the artwork has an opaque *exact* full-bleed background
  with mean encoded luminance < ~0.30 (threshold bracketed to
  (0.282, 0.314); `<use>`-referenced and `<path>` covers trigger it,
  1px-short coverage does not, light/white backgrounds do not).
  Otherwise they composite in sRGB. Almost certainly the
  dark-artwork classifier choosing an opaque blit fast-path that
  skips color conversion.
- **display-p3-declared layer colors** always convert (with a small
  unexplained deviation from the canvas law on gamut-clipped
  channels — noted, unfit).
- **Gradient stops**: the stop law (unchanged).

Forensic anchors: netflix's #b20710 stem renders as GT (178,7,15) —
the raw hex bytes in P3 coordinates; deepcast's identical-syntax hex
over a white background composites in sRGB; spotify's display-p3
override regressed under raw-direct, pinning the per-colorspace
split. netflix 12.4 → **1.86**, tunein 18.2 → **3.98** (the bundle
recorded as "knockout winding, RMSE 45" since the first recipe sweep
is now in band), deepcast/spotify/jam unchanged.

**The universal glass material family (measured 2026-08-17,
`probe-material.py`).** Per-row affine solves over two-gray canvases
across translucency {0,.25,.5,.75,1} × specular modes
(`calibration/glass-material-family.json`): the response is neutral
(k chroma ≤ 0.017), the overlay is white (c ≈ 255·alpha), alpha
varies smoothly in y and translucency (an interpolable 2D family),
and **specular has zero effect on the interior material** — it is
edge lighting, which scopes the remaining glass research entirely to
the per-layer lighting model.

**Ramp anchoring: glass-bounds-y (measured 2026-08-17,
`probe-ramp-anchor.py`).** Small circles (r = 4.5 units = 144 px) at
top (cy 336 px) and bottom (cy 688 px) placements, solved per-row at
t = 0.5 against an in-run big-circle reference (r = 10.5 units,
bounds y 176–848): alpha RMSE vs the canvas-y prediction 0.148 /
0.161 (top/bottom), vs the bounds-normalized prediction **0.0040 /
0.0040**. Both placements yield the identical interior ramp
(0.977 → 0.641 over eroded rows), i.e. the material alpha is a
function of `(y − boundsTop) / boundsHeight`, independent of absolute
canvas position and of glass size (144 px and 336 px circles fit the
same normalized curve). The translator can synthesize glass material
by resampling `glass-material-family.json` into each glass layer's
bounding box.

**The extended gradient-stop law + the engine lerp-space gap (solved
2026-08-17, `probe-p3-gradient.py`).** podvine's background missed by
27/255 in red. Region attribution refuted the recorded "glyph edges"
lead — 97.8% of the squared error was the background field — and a
probe rerender showed the real bundle's ramp MATCHES the standalone
probe curve: the model was wrong twice over. (1) The engine lerps
stored P3-coded stops in P3 coordinate space, but the law curve is a
lerp in encoded sRGB — for hue-crossing saturated stops the channel
mixing differs by up to 27/255. Fixed data-only: the translator now
resamples the law curve into adaptive multi-stops (tol 0.4/255,
existing `st`/`cs` machinery; simple ramps stay 2-stop). (2) Stops
declared `color(display-p3 …)` can sit OUTSIDE the sRGB gamut, where
the old clip-at-stop model breaks: a 26-render C→white grid measured
the full per-channel transform in UNCLIPPED linear sRGB —
    R' = clamp(R, −0.0258·G + 0.0018·B − 0.0009, 1.0054 − 0.0075·G)
    G' = clamp(G, 0.0185·R + 0.0320·B, gceil(R,B))   [floor = old law]
    B' = clamp(B, −0.0015·R − 0.0017·G − 0.0002, 1.0024)
with gceil a measured 2×3 table over clamped (R,B) — the green
ceiling saturates toward 1 as either other channel rises (a single
working-space matrix round-trip fits everything else but not that
saturation; tried, rejected at 4/255). Transformed stops are
MIRROR-ENCODED (negative endpoints measured exactly at −enc(|v|)),
the ramp lerps in extended encoded sRGB, and negatives survive the
sRGB→P3 conversion per-pixel — only the final P3-coded value clips
(clip-before-convert loses 5/255 on green→black ramps). All 18
instrument pair-curves (10 sRGB + 8 p3, in- and out-of-gamut) fit at
≤ 1.6 RMSE, total 11.1 vs 23.1 under the old law. Sweep: podvine
14.62 → 2.12, itunes 2.20 → 1.78, tunestr 9.00 → 8.78; resso
2.40 → 2.45 (red-ceiling constant, see below). This same law is why
ictool and the browser disagree on saturated gradients under the
flat-icon gate — see "SVG gradients under the flat gate" below.

**The display-p3 solid soft-knee (solved 2026-08-17,
`probe-p3-solid.py`).** The ledger's "small unexplained deviation on
gamut-clipped channels" resolved: sonnet's navy (sRGB R = −0.015)
renders at R 14/255 — between the clip hypothesis (30) and raw-p3
(0). A 35-color solid grid (centered rect, direct pixel reads, no
curve extraction) measured the law: the sRGB round trip for
display-p3-declared SOLIDS (layer fills, fill overrides, canvas) is
EXTENDED-RANGE — in-gamut channels return exactly, positive
out-of-gamut channels pass through, and only NEGATIVE channels
compress, by a soft knee in mirrored-encoded space:
    y = −a·(1 − exp(−|x|/a)),  a = 0.238   (max err 2.3/255, n=27)
Solids and gradient stops are now measurably DIFFERENT cells (teal's
red: −0.0236 as a stop, −0.0388 as a solid) — the renderer's fifth
measured color path. One sweep-wide fix in `p3_to_render`: sonnet
9.63 → 2.99, podhero 8.47 → 2.28, podfriend 8.52 → 3.22,
podcastindex 7.66 → 3.02, mixerbox 7.13 → 2.61, bullhorn
5.47 → 1.84, breaker 5.29 → 2.86, spotify 4.64 → 2.47, rephonic
4.49 → 1.49 — fourteen bundles improved by ≥ 0.5, none regressed.

**Fade-to-transparent gradients (solved 2026-08-17, glow-probe +
attribution renders).** tunestr's 8.8 attributed by two variant
ictool renders: stripping its SVG filter chain moved GT only 2.06 —
but removing the ONE glow element from the engine recipe moved the
engine 8.78 → 3.10. The cause was the fade-to-transparent radial
(Figma's `stop-color="none" stop-opacity="0"` idiom) painted as an
opaque disc under the old "<2 usable stops → solid" fallback. A
one-render glow probe (pink→transparent radial over a navy field)
measured the law: implied alpha is exactly 1−t per channel when
compositing in ENCODED space, and the color stays the opaque stop's
throughout — so transparent colorless stops are alpha knots that
inherit the nearest colored stop. The engine gained optional per-stop
alpha (`as`, or `a0`/`a1`; absent fields keep old behavior — regen
byte-stable, all six adopted recipes hash-identical under
`{ exact: true }`), and the translator emits resampled alpha ramps.
Side fix: 2-stop gradients whose offsets aren't [0,1] now keep their
`st` offsets instead of being forced into the c0/c1 form (resso
2.45 → 2.31, now below its pre-law 2.40 — the "+0.08 red-ceiling
shift" recorded above was actually this). Bounded limitation: the
engine composites alpha in P3-coded space, not encoded sRGB — the
synthetic glow probe keeps 4.2 RMSE mid-fade while every real bundle
is in band. tunestr 8.78 → **2.36** (the remaining SVG-filter
effects — inner-shadow highlight, drop shadow — are inside that).

**The remaining tail, attributed and bounded (2026-08-17).** Two
closing instruments:

- *Colored automatic-gradient*
  (`probe-autogradient-colored.py`, 12 canvases): the bottom stop
  equals the SOLID soft-knee conversion of the input (spotify-green
  gains +45/255 red on both stops — the p3 solid law, not a gradient
  effect), and the top lift rides the dominant channels — but the
  lift's span depends on saturation and interacts with the gray
  ladder's sawtooth (gray 0.25 → 8.9/255 vs saturated colors at the
  same lightness → 24–28/255; two colors at identical
  lightness+saturation but different dominant channels differ by
  3.4/255). The best 2-parameter closed form fits at only ~5/255 rms
  — left UNFIT; the dataset is recorded in the probe. tunein (3.98)
  is the only in-scope bundle on this path.
- *Glyph-edge AA*: curiocaster's residual is 99.5% inside the ±3px
  edge band, and the shift instrument shows alignment is already
  optimal (all eight 1px shifts and both half-pixel blends score
  WORSE than the base render) — a genuine CoreSVG-vs-engine
  rasterizer AA difference, recorded as a bounded limitation.
  radiopublic's flat fields match GT exactly at sampled pixels; its
  3.31 is the same edge class.

The player's coverage today: EVERY catalog bundle — flat or glass,
SVG or raster artwork (92/92 scored, 0 skipped). Flat SVG: 38 bundles
at median RMSE 2.36, **38/38 ≤ 4.0, worst 3.69** (the first sweep's
worst was 183 with fifteen bundles above 40; the milestone sweep's
median was 4.16 with eleven above 5.5, worst 14.6). Flat raster:
**median 1.39, all ≤ 2.99** (see "Raster layers" below). Glass: eight
bundles — six at 4.30–7.69, plus castro-pumpkin 16.2 and apple 17.3,
both bounded (see "Glass synthesis" and "Raster-artwork glass"
below). What remains in the flat tail is bounded: podlp 3.69,
curiocaster 3.36, tunein 3.33 (colored auto-gradient, approximate),
radiopublic 3.31 (rasterizer edge AA).

## Glass synthesis in the translator (landed 2026-08-17)

`translate_icon.py` now emits glass layers from declared values alone —
material + lighting, zero ictool measurement — validated against fresh
ictool ground truth on all five all-SVG catalog glass bundles. The
declared-value laws, each measured:

- **The declared-alpha decode.** Effective glass alpha is
  `fillAlpha × family_alpha(u, translucency)` with
  `u = (y − boundsTop)/boundsHeight` (probe-ramp-anchor), and layer ×
  group opacity is a separate POST-COMPOSITE blend (below). The
  opacity/family product reproduces the measured recipe alphas to
  ±0.01 on 8/11 catalog glass layers — including apple's "low-alpha
  glass": its α 0.165 circle is simply layer opacity 0.18 × family
  t0.36, and its person layer's 0.722 = 0.95 (layer op) × 0.874
  (family t0.4) × 0.87 (the declared fill's own alpha component). The
  WS1 "corpus never sampled α < 0.72" cell was an opacity decode, not
  a material regime.
- **Colored fills obey the scalar family law**
  (`probe-colored-glass.py`, two-gray × {black, navy, red, white} ×
  {t0.1, t0.5}): k(y) is the family transmission curve regardless of
  fill color, and the overlay is exactly `fill × alpha(y)` (red's c
  walks (184,46,38)→(106,23,19) = fill·α; black t0.5 k = white's
  0.005/0.15/0.42). Glass gc therefore comes from the declared fill or
  the artwork's area-weighted fill through the standard sRGB→P3
  composite conversion (overcast's #ff7f00 waves measure (245,125,49)
  = exactly that path). Deviation recorded, unmodeled:
  display-p3-DECLARED fills show small per-channel k (navy: R 0.047 /
  G 0.023 / B 0.007 at bottom, minima to −0.02).
- **The measured t0.1 family row.** Linear t-interpolation between the
  family's t0 and t0.25 rows overestimates transmission at t0.1
  (interp α_bot 0.945 vs measured 0.977); the probe's white-t0.1 row
  joined `glass-material-family.json`.
- **Opacity is compositor semantics.** Overcast's op-0.9 tower group
  passes 10% of the UNREFRACTED canvas (ring bottom GT (29,12,0) =
  0.1·canvas + 0.9·near-opaque navy); folding opacity into material
  alpha instead refracts that 10% through the thin ring's height field
  and pulls white-circle taps ((40,38,39): +37/255 blue). The engine
  gained optional glass `op` (post-composite blend with the clean
  base) and optional `gc1`/`gcy` (vertical material-color gradient —
  the tower's declared navy→black fill renders as a ramp in GT,
  (43,43,51)→(29,14,1)). Both fields absent → old recipes
  bit-identical (all six adopted recipes hash-identical at 256
  `{ exact: true }`; regen byte-stable).
- **The shared edge LUT is a committed calibration artifact**:
  `calibration/glass-edge-lut.json`, built by `build_glass_lut.py` —
  shared-bin ridge LSQ (λ 3) of the per-contour
  (signed-distance × normal-angle × thickness-class) kernel over the
  bounds-anchored ramp-removed residual fields of the 10 authored
  instruments + the 4 catalog glass bundles (probe-layer-lightmap
  workdir; 2256 bins, 2011 sampled, white-restore b 0.202 = the
  adopted-recipe mean). The translator sums it over every glass
  contour into the recipe's global lightmap. Instrument-only sources
  were measured and rejected: they hold podcastrepublic (5.12) but
  cost overcast/premiumblue ~1.8 RMSE each — the overcast pair's
  fields carry geometry the instruments don't span.

Zero-measurement validation (leave-target-out LUTs — the target's
residual field never enters the fit — vs fresh ictool GT):

| bundle | @1024 | @64 | WS1 predicted-lm band |
| --- | --- | --- | --- |
| podcastrepublic | **4.64** | 7.14 | 5.36 / 6.41 |
| overcast-premiumblue | **5.90** | 5.59 | 6.28 / 6.14 |
| overcast | **7.60** | 7.85 | 7.28 / 8.26 |
| overcast-dark | **7.66** | 6.82 | (measured recipe: 7.6) |
| apple | 17.49 | 17.02 | 28.1 (bounded) |

With the committed full-fit LUT the sweep scores 4.30 / 5.86 / 7.69 /
7.66 / 17.27. The flat gate held exactly through all of it: 38/38
≤ 4.0, median 2.36 — and the colored automatic-gradient model that
fixed podcastrepublic's canvas (below) moved tunein 3.98 → 3.33 and
spotify 2.47 → 2.84.

**Colored automatic-gradient, modeled** (same session; upgrades the
"left UNFIT" cell). From the probe-autogradient-colored dataset:
bottom stop = the SOLID soft-knee conversion of the input (dBot within
−3..+0.5 across all 12), per-channel lift =
`(1−S)·grayLadder(vmax) + S·(6.78 + 20.52·v_c/vmax)` with
`S = 1 − vmin/vmax` (LSQ, rms 3.2 / max 9.8 in-sample; grays stay
exactly on the ladder), and the flip criterion is MEAN lightness — no
colored sample flips, including max-channel 0.8, while the old
max-channel test flipped podcastrepublic's blue canvas into a downward
ramp (~20/255 top error; its glass bundle scored 13.99 before this
fix, 4.64 after). Still an approximate cell — the sawtooth×saturation
interaction is unfit — but now measured-model, not gray-ladder-only.

Bounded limitations, recorded: apple's low-alpha interior bloom
(lavender radial glow; half its residual energy >48px from any edge —
needs the translucent-artwork instrument sweep; 17.5 here vs 28.1 in
WS1 because the declared-alpha decode fixed its materials), the
display-p3 per-channel-k deviation (≤0.05), and overcast's last
+0.3 over the WS1 band (tower-region residual after the op/gc1 fixes —
the remaining B-channel floor at the ring bottom is refraction-tap
bleed the scalar-alpha composite keeps).

## Raster layers (solved 2026-08-17, `probe-raster.py`)

PNG-art bundles — 47 flat catalog bundles, previously excluded — now
translate through a measured raster color law and a new engine
primitive. Sweep: **47/47 scored, median RMSE 1.39, all ≤ 2.99**
(fountain 10.56 → 1.49, luminary 28.48 → 2.46, wondery 14.75 → 1.41 en
route); the flat-SVG sweep is bit-identical to its baseline, and the
six adopted glass recipes hash-identical under the new engine.

**Design: rasters travel in the recipe.** New bg layer
`{t:'img',w,h,x,y,s,z,op?}` — zlib+base64 RGBA at native size, colors
pre-transformed to render space by the translator (the engine stays
measurement-free and decode-free beyond its existing inflate),
nearest-texel sampled: exact 1:1 blit at 1024/scale-1, and the 2×2
supersample turns nearest into a box filter at smaller N. Raster
recipes are median 69 KB (17 KB–850 KB) vs 3.3 KB for SVG recipes —
fine for the player/validation role; rasters remain the delivery path
per the distillation verdict.

**The raster color paths** (patch-grid instruments vs ictool):

- **Untagged and sRGB-tagged PNGs** composite in sRGB (max err
  0.7/255) — except under the dark classifier (below), when raw bytes
  leak as P3 coordinates (err 0.0). Untagged ≡ sRGB-tagged in every
  case.
- **Display-P3-tagged PNGs** follow the p3-solid soft-knee law
  (worst 1.1/255 over the 10-color grid), classifier-independent —
  the same law as declared display-p3 solids.
- **Gray-gamma-2.2-tagged L/LA PNGs** (the catalog's `ICC(4508B)`
  images) behave as sRGB-encoded neutrals; the profile's 2.2 decode is
  refuted at 6/255.
- **Alpha composites in encoded sRGB** (d ≤ 1.0/255 at α ∈ {64, 128,
  191}); the engine lerps in P3-coded space — a bounded AA-edge-only
  difference (~5/255 at half-alpha), same class as the gradient-alpha
  limitation.

**The dark classifier is a composite border-ring law, not a
whole-image statistic.** The SVG-era "opaque exact full-bleed
background with mean luminance < 0.30" survives only as a special
case. Refutation chain: wondery (textured dark, whole-image pixmax
mean 0.296) renders CONVERT while a uniform 0.302 gray renders RAW —
mean dead; linear-space mean, dark-pixel fraction, and border-mean
each die on wondery/podbean/deezer/snipd pairs; strict border
uniformity dies on the toprow-darkcanvas instrument (two dark colors
on the ring, still RAW). The law that fits all 14 instruments and
every catalog bundle:

    raw ⇔ every pixel of the composite's 1-px border ring is opaque
          AND max(c) < 0.308
          AND max(c) − min(c) < chromaBound(hue(c))

The max-channel half of that was all this cell recorded until
2026-09-13 (`< ~0.308`, bracket (0.302, 0.314)); it is a real cap but
only half the gate, and on its own it is optimistic for saturated
rings. The chroma half, the measured 144-entry `chromaBound` table and
the proof that the gate is not monotone are in "The ring law is a
hue-dependent chroma bound" below.

- *Composite* means canvas fill showing through transparent artwork
  edges counts: fountain/luminary (glyphs over declared dark
  canvases) render RAW — proven causally by darkcanvas/whitecanvas/
  gradcanvas instruments. An undeclared canvas contributes nothing.
- *Per-pixel, not aggregated*: saturated green, blue, and half-red/
  half-blue full-bleeds all CONVERT despite low mean/luma — but which
  of them converts is set by chroma, not by the max channel: a blue
  full-bleed is still raw at 0.310 while a green one converts at 0.112.
- *Opacity*: a 1-px transparent top row kills it (CONVERT); a 60-px
  interior transparent hole does not (RAW).
- Catalog raw set: fountain, luminary, metacast, podverse, disctopia,
  podbean, deezer (+ podhome, neuecast, pocketcasts-dark, whose
  neutral art renders identically either way). The nearest catalog
  ring values sit at 0.212 (RAW) and 0.404 (CONVERT) — comfortably
  outside the bracket.

**Placement**: rasters obey the SVG scale-1 law — 1 texel = 1 canvas
unit, centered, canvas-clipped; `scale` multiplies, translation
offsets (512/800×400/1200×500/scale-2/translate instruments).

Remaining raster tail, all bounded: rss 2.99 / luminary 2.46 /
playerfm 2.46 (glyph-edge AA + the alpha-lerp-space gap), goodpods
2.06, downcast 2.24.

## Raster-artwork glass (solved 2026-08-18, `probe-raster-glass.py`)

The three PNG-art glass bundles — the only place the raster and glass
paths compose — scored 8.78/27.13/28.18 after the two workstreams
merged, because the translator's `.png` branch ran before its glass
check: glass PNGs rendered as plain raster layers (no material, no
lighting, no shadow). The composition cell measured (14 authored
probe bundles + region attribution on the targets):

- **The material family applies to PNG-art glass — anchored to the
  PLACED LAYER RECT**, not the silhouette bounds (SVG glass) and not
  canvas-y: a 512px PNG with a r=168 disk discriminates all three
  (rect rms 0.0042 vs 0.038/0.043). For multi-layer sheets the
  translator uses the union of the group's layer rects (assumed, not
  separately discriminated — the catalog's sheets have near-identical
  member rects).
- **Material color is PER-PIXEL artwork color** through the standard
  sRGB→P3 composite conversion (half-red/half-white disk: crisp 5px
  boundary; implied colors refute raw and the p3 soft-knee). Glass
  artwork NEVER takes the raw dark path — a dark-ring red disk still
  converts — but glass layers DO participate in the border-ring
  composite that classifies OTHER raster layers (a light glass frame
  flips a dark-ring patch raw→convert even from a separate group;
  `raster_dark_verdict` already composited all PNG layers, confirmed
  correct).
- **Artwork alpha is straight and multiplies the family curve**
  (uniform a128/a64 disks: rms 0.010–0.021 vs `a·family(u)`).
- **Same-group glass layers form ONE SHEET; separate groups stack.**
  Two overlapping opaque disks in one group measure exactly the top
  layer's sheet value (167,48,41 vs sheet prediction 168.5,50.4,42.7);
  in separate groups the overlap measures 191,69,64 vs the engine's
  existing stack model 193,74.7,67.1. First layer/group = top. The
  translator composites each group's glass PNGs source-over in encoded
  space and emits one glass entry per group. (Same-group SVG glass is
  still emitted as stacked entries — exact when non-overlapping, which
  is the validated catalog case.)
- **Side discovery:** a NON-glass raster in a glass-bearing group is
  itself rendered as glass material (two-canvas joint solve: α 0.849 ≈
  family t0.5 mid 0.846, color = the classifier-selected raw/convert
  path). No Default-rendition catalog layer hits this cell (the
  targets' non-glass siblings are opacity-0 in light mode); recorded,
  not implemented.

Engine: glass entries gained optional `mi` {w,h,x,y,s,z} — per-pixel
material image (RGBA in render space; texel RGB = material color,
texel alpha = coverage, nearest-sampled). The path mask still drives
the height field/refraction/shadow; geometry comes from the sheet's
opaque (α≥0.9) contours via marching-squares + RDP. Absent `mi`
everything reduces op-for-op to the constant-gc form: regen
byte-stable, six adopted recipes hash-identical at 256 `{exact:true}`.
Shadow now honors `kind: "none"` (moonfm's template group; no other
bundle declares it).

Zero-measurement results vs fresh ictool GT, @1024 (@64):
castamatic 8.78 → **4.71** (5.03), moonfm 28.18 → **5.46** (4.96),
castro-pumpkin 27.13 → **16.22** (12.54, bounded). castro's residual
is 74% the two full-canvas partial-alpha noise overlays (mean α
0.18/0.35 — "diffuse" sheets, solidity < 0.3, material-only): the
pointwise law explains corr 0.85 of that region's overlay and its
solid-glass region scores 7.3, but the remainder is a NEIGHBORHOOD
glint field — the isolated noise-sheet instrument (castro's own
overlays over two grays) shows overlay variance ~19/255 beyond any
pointwise f(α) model while the uniform-alpha instrument shows none at
the same α. That is the same open cell as apple's low-alpha interior
bloom (17.3): micro-relief lighting of highly transparent artwork,
needing the translucent-artwork instrument sweep.

Full-sweep confirmation (fresh GT, 92/92 scored): the flat cohort held
bit-for-bit at its recorded band (84 bundles, combined median 1.75,
worst podlp 3.69), and the SVG glass five reproduced exactly —
podcastrepublic 4.30, overcast-premiumblue 5.86, overcast-dark 7.66,
overcast 7.69, apple 17.27. Glass cohort (8): median 6.76.

## Dark-rendition tint law (measured 2026-08-18, `probe-dark-tint*.py`)

Apple's dark-icon convention: a colored background with a white glyph
becomes a dark canvas with the glyph TINTED in the former background
color. Every `*-split` bundle with a white glyph shipped the untinted
look instead (white glyph on the gray canvas) — the prior belief that
ictool "ALWAYS auto-darkens the canvas and tints white glyphs … even
against fill-specializations" was wrong on the gating side. Measured
matrix (Icon Composer 2.0 ictool, ~50 authored probe bundles):

- **Canvas darkening is unconditional.** Dark always renders the
  standard gray canvas (== the explicit `gray:0.192→0.078` pin the
  splits emit; export-P3-coded ≈ 31→15 8-bit). Fill-specializations
  neither enable nor disable anything else.
- **The glyph tint is per-LAYER and applies iff ALL of:**
  1. the layer is an **SVG** — raster (PNG) layers are NEVER tinted,
     nor adjusted at all;
  2. the layer has **no opacity-specializations** — even
     `[{value:1},{dark,value:1}]` disables it (so every twin/pin layer
     the splits emitted killed the tint it relied on);
  3. **every visible pixel is near-white**: luminance ≥ ~0.85 (gray
     216 no / 217 yes; #ffd070 (luma .83) no; pastels ≥ .88 yes). A
     0.2%-area black speck kills the whole layer; separate layers
     gate independently;
  4. the canvas DEFAULT fill has **max channel > ~0.2** (0.20 no /
     0.21 yes, any syntax — srgb/gray/display-p3): black and dim
     canvases keep the glyph white.
- **The tint color is the canvas DEFAULT fill** — not the light
  fill-specialization — sampled **per-pixel along its gradient**
  (a white bar over the amazonmusic gradient reproduces both stops
  row-for-row), replacing the glyph color outright (90%-gray tints to
  the same full fill color as white).
- Non-tinted SVG layers get a small vibrancy shift in Dark
  (235,196,66 → 243,193,1); raster layers are byte-stable.

Fixes: `build-svg-icons.mjs` white glyphs are a single bare SVG layer
(the "pin on dim backgrounds" twin was the bug); monochrome-dark SVG
glyphs get twins recolored to the background color (white only when
the background is untintable). `split-raster-icons.mjs` bakes the tint
(rasters never auto-tint): `glyph-dark.png` models the art as
monochrome paint P over background B, projects each pixel onto B→P —
paint → per-row background color, B-matching pixels → knockout holes
(playapod's reel, yoto's face), blends interpolate; colorful art
(youtube, goodpods, breez) and untintable backgrounds (podhome) get no
twin, matching ictool's own gates. `--refresh-dark` re-bakes existing
splits in place. Verified: all 50 split bundles' Default renditions
pixel-identical; the 14 changed dark renditions now measure glyph hue
== background hue; the rest byte-stable. anytimeplayer joined the split
class (border sampling now insets 3px past baked edge artifacts) and
gained its first dark rendition.

## Variant consolidation (2026-08-18)

Overcast and Castro collapsed to one bundle per platform — the
alternate-icon bundles `overcast-dark` (AppIconDark),
`overcast-premiumblue` (AppIconPremiumBlue), and `castro-pumpkin`
(Pumpkin1Icon) left the catalog; each platform is now a single grid
entry whose default bundle carries light and dark. Both defaults were
re-sourced from fresh App Store IPAs (Overcast 2026.8, Castro
2026.7.1): Overcast's default stack ships a genuine per-appearance
dark (icon.json byte-identical to the prior decant; only the CoreSVG
generator comment moved, GT byte-identical), and Castro's flat
default renditions are byte-identical to the committed bundle (its
1024px dark is genuine distinct art, not a CoreUI fallback). Nothing
was folded from alternate stacks.

- **Recipes**: `overcast-dark`/`overcast-premiumblue` recipes deleted,
  `recipeSlugs` regenerated (apple, overcast, podcastrepublic,
  spotify). The surviving overcast recipe re-scores **7.12** vs fresh
  GT from the re-decanted bundle — exactly its recorded adoption RMSE
  (GT unchanged, no re-adoption).
- **`calibration/glass-edge-lut.json` is unchanged.** Its recorded
  provenance (ridge fit over the 10 instruments + 4 catalog glass
  bundles) included the overcast-dark and overcast-premiumblue
  residual fields; those two bundles have left the catalog but the
  committed artifact and its fit stand as recorded above.
- **Sweep after removal** (fresh GT, 94/94 scored, 0 failed): glass
  cohort is now 6 — podcastrepublic 4.30, sodes 4.35, castamatic
  4.71, moonfm 5.46, overcast 7.69, apple 17.27 — **median 5.08**
  (was 8 bundles, median 6.76). Every surviving glass bundle
  reproduced its recorded score exactly. Flat cohort (88): median
  1.77, worst podlp 3.70 (vs 3.69 recorded; reproduces at 3.70 on
  re-run — ±0.01 fresh-GT wiggle, translator and bundle untouched).
  No surviving bundle regressed.

## The dark-status split (measured 2026-08-18, `audit-dark-status.mjs`)

Historical measurements. The audit, validation rules, and lens retired
on 2026-12-08.

The site's single "no dark variant" QA lens conflated two different
states of a `hasDark:false` bundle (light and dark renditions pixel-
identical, per build-assets' compare): artwork that is ALREADY dark —
where identical renditions are the correct final state — and light
artwork whose Apple-darkened rendition simply doesn't exist yet. The
split is recorded per bundle as meta.json `darkStatus`
(`"native" | "missing"`, set only when `hasDark` is false; validate.mjs
enforces the enum and flags stale fields on `hasDark:true` bundles). On
the site only the actionable half is a lens — "missing dark", the
dark-variant backlog (`debugCategories` in `apps/web/lib/platforms.ts`);
natively-dark artwork is correct as-is, so `darkStatus: "native"` stays
a data field, not a lens.

The verdict is measured from the bundle's own 1024 layer composite
(canvas fill + placed artwork — the composite ictool's raster
classifier sees; buildable anywhere, no ictool):

    native ⇔ ringRaw OR meanLuma < 0.30
    ringRaw  = 1-px border ring fully opaque AND max encoded channel
               < 0.308 (the measured composite border-ring dark
               classifier — ictool's own dark-artwork gate)
    meanLuma = mean encoded Rec. 709 luminance of the composite
               (white-backed where transparent), the SVG-era
               whole-background dark law's statistic (bracket
               (0.282, 0.314))

The second disjunct catches measurably-dark artwork that converts only
because a few ring pixels break the bracket (wondery's textured teal,
ring max 0.63, meanLuma 0.242; snipd 0.404/0.195; tunestr
0.376/0.159; truefans ring 1.0 from bright glyph pixels on the ring,
meanLuma 0.270). Rendered-master luminance (opaque-area + 48px border
band) is reported as corroboration when assets exist but never enters
the verdict; on the 2026-08-18 audit composite meanLuma tracked master
luminance within ~0.02 everywhere except jam (0.300 vs 0.434,
librsvg gradient rendering — still "missing" either way).

First audit (25 hasDark:false bundles, all verdicts visually
confirmed): 9 native — greatpods (ring 0.298, BORDERLINE: 0.010 under
the bracket), lnbeats, netflix, neuecast, podbean, snipd, truefans,
tunestr, wondery; 16 missing — audible, castbox, deepcast, downcast
(meanLuma 0.307, BORDERLINE: vivid red), gpodder, icatcher,
iheartradio, instacast, jam, listennotes, podcastaddict, podurama,
podvine, podyssey, samsungfree, spreaker.

## Android adaptive-icon upgrade round (2026-08-18)

Second Android round after the antennapod pilot: the survey's ten
ranked candidates inspected from their official APKs (Google Play via
apkeep 1.0.0 `-d google-play` with an Aurora-dispenser anonymous
token — the working acquisition path now that apkeep's APKPure backend
returns invalid responses for every package tried, AppGallery carries
only 3 of 10 candidates at stale versions, and Uptodown gates
downloads behind Cloudflare Turnstile; all mirrors' CDNs also reject
this Mac's WARP egress IP). Every APK's signing cert SHA-256 recorded
in the adoption commits; Player FM's Play cert matches APKMirror's
published fingerprint, and Podcast Addict / Castbox AppGallery copies
carry the same keys as their Play copies (Podcast Guru's AppGallery
copy is signed with a different key — Play copy used).

**Adopted 5** (each verified render-vs-render through ictool: a
"self-probe" = the measured crop of the 432 layer composite through
ictool as a single-raster bundle isolates recomposition fidelity; the
Play-art probe additionally measures store-export divergence):

| slug | crop (dp of 108) | self RMSE / non-edge | vs-Play RMSE / bbox | dark |
|---|---|---|---|---|
| podcastaddict | 78.75, off (+.50,+.50) | 1.85 / 0.46 | 4.67 / ≤2px | baked twin |
| podurama | 69.75, off (+.25,+.25) | 0.42 / 0.08 | 3.16 / ≤1px | baked twin |
| podkicker | 72.13, off (+.50,+.50) | 1.48 / 0.45 | 4.04 / ≤1px | canvas pin |
| spreaker | 61.63, off (+2.25,0) | 2.84 / 0.82 | 10.09 / ≤5px | canvas pin |
| audible | 70.88, off (−2.0,−1.5) | 1.45 / 0.51 | 6.06 / ≤3px | baked twin |

spreaker is the first all-vector Android adoption (both layers
VectorDrawables, converted path-for-path; pathData verified
byte-identical). Its and audible's elevated vs-Play numbers are
store-export divergence, not recomposition error: both developers'
Play 512s differ measurably from their shipped layers (spreaker's
export has a weaker glow; audible's a slightly different gradient).

**The fill-orientation law (measured this round, diag-fill + fill-only
instruments).** ictool IGNORES canvas-fill `orientation` start/stop
entirely — linear-gradient fills always paint vertically over the
full canvas height, first color at y=0 (a diagonal red→blue
orientation renders as the plain vertical gradient; a kinked
start-y=0.62 gradient renders full-height). This is why every
decanted bundle says `(0.5,0)→(0.5,1)`: Icon Composer never writes
anything else, and ictool honors nothing else. Non-vertical or
non-full-height backgrounds must ship as layers: audible's diagonal
gradient bakes to an exact-gradient 1024 raster layer, spreaker's
kinked-gradient-plus-glow background ships as a full-canvas SVG layer
— each over a plain fill, with `opacity-specializations` 0 in dark so
the gray canvas pin shows through.

**Skipped 6, measured:** castbox — genuine 432 layers but a
hexagon-less rendition ≠ its official Play/App-Store hexagon art
(crop-scan bottoms at an implausible 94.6dp, RMSE 46/255; replacing
1024 store art with 432 different-art raster fails the fidelity
rule). podcastguru — genuine full-vector layers, but they encode the
developer's DARK rendition (matches the existing bundle's dark.png),
not the pastel light icon (scan RMSE 160/255); the existing 1024
catalog bundle already carries both renditions. playerfm — degenerate
adaptive icon: `<foreground>@null` over solid #c8122a (the themed
launcher aliases are 192px full-bleed legacy rasters, all disabled);
nothing beats the existing 1024+dark store art. podchaser — no
Android app exists (Play 404, absent from Play search and mirrors).
listennotes — delisted from Play (page 404, anonymous-token download
refused); no official Android distribution left to mine. iheartradio
— Play refuses the anonymous-token download (geo/device gating),
absent from AppGallery, mirror paths bot-gated; uninspectable this
round.

Round outcome: podcastaddict, podurama, audible flip
`adaptive-icon-split` with first dark renditions; podkicker and
spreaker ship `adaptive-icon` with canvas-pin darks (spreaker's first
dark). hasDark 53→57 of 70; the "missing dark" lens falls 10→6
(castbox, downcast, gpodder, icatcher, iheartradio, listennotes).

## The missing-dark round (2026-08-18)

The six light-only bundles worked through, in the order genuine
shipped dark art > derived split > official vector rebuild > bounded
verdict (amended 2026-09-18: a vector that reproduces a shipped raster
with no measurable loss — see the rule entry — replaces it). Fresh IPA mining first (ipatool): Castbox 10.31.0 and iHeart
10.66.0 both ship no IconImageStack and no UIAppearanceDark rendition
— their 1024 marketing icons are pixel-identical (maxdiff 0) to the
committed appstore artwork, and "tinted" renditions are byte-identical
CoreUI fallbacks. (The stock `flat-icon-extract` sweeps idioms 0–5 and
returns only 180px; the 1024 marketing rendition lives at idiom 6 —
extract with the sweep widened.) Downcast is paid ($2.99), unlicensed
on the account — never purchased, so its committed artwork stays the
source. No Listen Notes iOS app exists (ipatool search).

**Layered-background split mode** (split-raster-icons.mjs): the
vertical-fill split can't represent castbox's diagonal orange gradient
(left/right border disagreement 58) or downcast's eased red ramp
(per-row profile deviates 15/255 from the top->bottom lerp — the
measured cause of its earlier RMSE-5.48 revert). Fallback
`keyBackgroundField` models the background as a 2D field, linear in x
between the measured left/right border columns, and ships it as a
background.png layer with opacity 0 in dark over the plain vertical
fill (fill-orientation law; audible/spreaker precedent); the dark
twin tints from the field's per-row mean, and the vertical path now
prechecks lerp deviation (> 2.5 routes to field mode). --refresh-dark
preserves background.png. Unchanged RMSE <= 3 guard passed at 0.68
(castbox) and 0.14 (downcast); iheartradio needed only --tol 17 (its
radial shading sits at 24.5 vs the default 18 border-agreement
threshold), light RMSE 2.41. All three ship tinted glyph-dark twins.

**Official-vector rebuilds** (no app anywhere to mine): gpodder now
ships the project's own scalable SVG verbatim
(share/icons/hicolor/scalable/apps/gpodder.svg @ 2f91e98) as a bare
layer over white + dark pin — CoreSVG renders it faithfully (vs-Chrome
central RMSE 3.95, diff is pure edge AA), and the colorful glyph keeps
its own colors on the gray canvas (source `official-svg`). listennotes
ships the brand's own assets from brand-assets.listennotes.com: "Logo
only with Transparent Background" in light, "White Logo" — the brand's
explicit dark-background treatment — as the dark layer (source
`official-artwork`), framing matched to the prior bundle (glyph 0.723
of canvas vs 0.719).

**Bounded verdict — icatcher:** the platform was added from store
artwork after the maintainer declined the $4.99 purchase, and the
artwork itself is unsplittable skeuomorphism: border columns 12x over
the field mode's smoothness gate (36.9/26.2 vs 3), top-row profile
swings 0,88,179 -> 163,210,247 — the glossy rounded-rect frame IS the
artwork, and the glassy interior fails every tint gate. No dark is
achievable without the unpurchasable IPA; darkStatus stays "missing".

Round outcome: hasDark 57 -> 62 of 70 (audit now counts 7 native); the
"missing dark" lens falls 6 -> 1 (icatcher). The six metas also gained
their official homepage `url`s (castbox/icatcher already had theirs;
downcastapp.com, gpodder.net, www.iheart.com, www.listennotes.com
verified live and same-entity).

## The P3 reference-raster trap (measured 2026-09-13, `build-svg-icons.mjs`)

`build-svg-icons.mjs` gates a platform's SVG-layer bundle on how closely
ictool's render matches a REFERENCE raster of the same `icon.svg`. That
reference was rendered by sharp/librsvg — **and librsvg paints
`color(display-p3 …)` as fully transparent**. The maintainer draws his
flat art in P3, so the gate was scoring honest bundles against a
reference with the paint missing, then diverting them to
`flat-svg-browser`. The raster path is never visited by the split pass,
so a diverted icon silently ships **without a Dark rendition**.

Measured on icatcher (background `color(display-p3 .1647 .3373 .6549)`,
a full-bleed `M0 0h32v32H0z`): the librsvg reference returns `[0,0,0,0]`
at every background pixel — opaque coverage **0.2909**, mean alpha
77.78/255 — and the gate scored the correct SVG bundle at central RMSE
**75.66** against a default threshold of 8. It only ever built right
because of a load-bearing `--threshold 999`.

Not a one-off. Sweeping the 16 `flat-svg`/`flat-svg-split` platforms,
all 11 whose `icon.svg` uses P3 syntax scored 69–164 under the old
reference — stenofm 164.41, podchaser 153.12, tunestr 128.67, podfriend
121.70, podnews 119.77, subscribebyemail 115.97, podcastindex 113.71,
rephonic 108.44, subscribeonandroid 104.00, icatcher 75.66, podlp 69.05.
Every one was a no-flag rebuild away from reverting to a raster. Note
the failure is not always visible in alpha: where the background is hex
and only the glyph is P3, the reference stays 100% opaque and merely
loses the glyph (podcastindex, podnews, rephonic, subscribebyemail,
subscribeonandroid, tunestr all read opaque 1.0000).

**Fix — Chrome renders the reference, and the comparison happens in
sRGB.** Two independent parts, both load-bearing:

1. *Rasterizer.* The script already drives headless Chrome for its
   `flat-svg-browser` fallback and already documents the browser as
   ground truth for these SVGs. Using Chrome for the reference too means
   the gate compares ictool against the very render the fallback would
   ship, and removes the second rasterizer (and its separate blind
   spots: foreignObject, CSS color functions, tolerated-invalid markup)
   from the trust chain. Pre-converting P3→sRGB for librsvg's benefit
   was the alternative; it scores the same (2.86 vs 2.95, pure edge AA)
   but patches one syntax and leaves the next one — `oklch`,
   `color-mix` — to re-open the trap.
2. *Color space.* ictool emits P3-CODED pixels; icatcher's canvas reads
   `[42,86,167]` — the declared display-p3 numbers verbatim. Chrome
   screenshots are sRGB-coded and untagged: the same blue reads
   `[21,87,173]`. Compared raw that is RMSE **8.82** — still over the
   threshold, so swapping the rasterizer alone would NOT have fixed it.
   Converting the ictool side P3→sRGB with the delivery path's own
   `withIccProfile("srgb", { attach: false })` gives **2.95**.
   `--force-color-profile=display-p3` does *not* make Chrome emit P3
   pixels (measured: byte-identical output to the default run), so sRGB
   — the delivery space — is the only apples-to-apples frame.

**Loud guard.** `assertReferenceSane()` aborts the whole run (exit 1,
never a fall-through to the raster path) when the reference raster is
implausible: visible coverage < 0.05, or < 95% opaque where the SVG
declares a full-bleed background. A quality gate may divert a
genuinely-bad SVG; a blind rasterizer must not. Chrome returns opaque
**1.0000** on all 16 flat-svg-family icons, so the 0.95 bracket is not
tight. `chromeRasterize` also fails loudly if Chrome writes no
screenshot. Verified live by re-pointing the reference at librsvg: the
run aborts naming P3 as the likely cause, and leaves no bundle behind.

**Structural backstop.** `validate.mjs` now checks that a bundle's
recorded `source` matches its layer kind — `flat-svg`,
`flat-svg-split`, `official-svg` must hold SVG layers;
`flat-svg-browser` must hold a raster. True across the catalog today
(17 SVG-source bundles, all all-SVG) and it catches this class of
regression at PR time, on any platform, with no ictool.

**Proof.** `node pipeline/build-svg-icons.mjs --only icatcher` with no
`--threshold` flag now records `flat-svg-split` at RMSE 2.95 and
reproduces the committed bundle byte-identically (`icon.json` and
`Assets/icon.svg` both unchanged; `meta.json` identical after
`build-assets.mjs --only icatcher` re-measures `hasDark`). The Dark
rendition's auto-tint survives: the glyph measures **[21, 87, 173]** —
the declared P3 blue in sRGB, exactly. (The Dark export is untagged
sRGB, per the dark classifier's RAW path — its canvas ring reads
34/255 = 0.133, under the ~0.308 bracket — so that number needs no
conversion. The canvas runs `[34,33,34]` → `[18,19,15]`, the
0.192→0.078 pin.)

**Still carrying the blind spot:** `tunestr` scores 17.64 even with the
fixed reference. That one is genuine, not a rasterizer failure. It is
recorded `flat-svg`, and a rebuild routes it to `flat-svg-browser`
under either the old or the new gate.

> **CORRECTED 2026-09-13.** This paragraph originally blamed
> out-of-gamut P3 stops, citing "ictool→sRGB `[235,101,45]` vs Chrome
> `[255,88,38]`". That was the trap this very entry documents, applied
> to itself: `[235,101,45]` is ictool's **raw P3-coded** pixel, never
> converted. Converted it reads `[254,89,11]`. **The clips do not
> disagree** — see "ictool's partial SVG filter support" below, where
> 8 solid P3 patches (5 outside the sRGB gamut) match Chrome to
> ≤ 1/255 after conversion. tunestr's 17.64 is its SVG **filters**,
> which ictool drops outright; out-of-gamut stops contribute ~2.

## The dark-status composite's blind spots (measured 2026-09-13, `audit-dark-status.mjs`)

Same class as the P3 reference-raster trap, one script over: the
darkStatus audit builds its own 1024 composite with sharp, and it was
reading artwork the Default rendition does not show — and not reading
artwork it does.

**P3 read as sRGB.** The audit's local librsvg shim (librsvg paints
`color(display-p3 …)` fully transparent) mapped P3 components straight
to bytes, `v * 255`. Measured against headless Chrome — this repo's SVG
ground truth — over 13 catalog-realistic swatches, that reading is
wrong by up to **46/255** (`display-p3(.902 .1804 .3373)`: Chrome
`251,0,82`, naive `230,46,86`), and it put two coordinate systems in
one buffer. The replacement (sRGB transfer function, P3→sRGB primaries
matrix, clipped) is **byte-exact against Chrome, max |Δ| 0/255 over all
13**, and within 1/255 of sharp's ICC transform on an ictool master
(icatcher's canvas, P3-coded `42,86,166` → sharp `21,87,172`, scalar
`21,87,173`). Nothing else in the repo converts a declared COLOR:
build-assets and build-svg-icons convert RASTERS through
`withIccProfile("srgb")`, and build-svg-icons answers librsvg by
rasterizing in Chrome, which this script cannot do (it runs on any
platform, with no renderer). The scalar converter is therefore a new
implementation, instrumented against that same Chrome path, not a
shared one.

**Three composite blind spots, found in the same read.** `fill: {solid:
…}` (15 bundles) and `fill: {automatic-gradient: …}` (4) parsed as NO
canvas — only `linear-gradient` was handled, alongside a bare string
Icon Composer never writes (ictool exits 255 on one). And the
appearance-less entry of a layer's `opacity-specializations` was
ignored, so the 37 catalog layers pinned to opacity 0 — split bundles'
dark twins, invisible in the light rendition — composited at full
strength. Against the audit's own corroboration channel, the rendered
light master's luminance (n=70, `|composite meanLuma − masterLuma|`):

    median 0.051 → 0.013,  max 0.759 → 0.331
    ring-transparent false alarms 8 → 0

`automatic-gradient` is painted as its flat base; the measured model
(bottom stop = the input, per-channel top lift 9/255 gray to 28/255
saturated) leaves ringMax under-read by ≤ 0.11 on the top row — always
toward "native", and no hasDark:false bundle uses that shape today.

**No recorded verdict moved.** All 7 hasDark:false bundles stay
`native`, 0 `missing`, matching their committed darkStatus. tunestr is
the only one carrying P3 (19 gradient stops): ringMax 0.376 → 0.392,
meanLuma 0.159 → 0.152, still 0.148 clear of the 0.30 threshold. But
eight bundles WOULD have flipped had they been hasDark:false — five
wrongly native (hark meanLuma 0.174 → 0.830 against master 0.829, queue
0.279 → 0.834, playerfm, iheartradio, downcast) and three wrongly
missing (podkicker 0.950 → 0.173 against master 0.191, spotify,
tunein). The nearest recorded bracket margin is greatpods at 0.010
(ringMax 0.298 vs 0.308); the conversion alone moves ringMax by up to
+0.075 (castamatic). Unmeasured margins that happen to hold are luck,
not a verdict.

**Refuted in passing: the border-ring law is hue-dependent.** The
recorded law was `max encoded channel < ~0.308`, bracket (0.302,
0.314). Instrument (one .icon per case: a flat canvas fill, a 256px
untagged sRGB patch of `230,46,86` centred, `--platform macOS
--rendition Default` at 1024, read the centre pixel — RAW iff the
patch's bytes come back verbatim):

| declared canvas fill | max channel | render |
| --- | --- | --- |
| `gray:0.310` | 0.310 | RAW |
| `gray:0.312` | 0.312 | CONVERT |
| `srgb:0.25,0,0` | 0.250 | RAW |
| `srgb:0.30,0,0` | 0.300 | **CONVERT** |
| `srgb:0,0.20,0` | 0.200 | **CONVERT** |
| `srgb:0,0,0.30` | 0.300 | RAW |
| `display-p3:0.25,0,0` | 0.250 (sRGB 0.277) | CONVERT |
| `display-p3:0.295,0,0` | 0.295 (sRGB 0.326) | CONVERT |

Neutrals pin the threshold to (0.310, 0.312) — tighter than the
recorded bracket — but green flips below 0.20 and blue is still RAW at
0.30, which no single max-channel reading explains, in P3-coded or in
sRGB coordinates. **Solved the same day** — it is a chroma bound, and
the auto-gradient lift this cell suspected is not the cause; see below.
The conversion fix still measures right on this table: at declared
0.295 the naive reading predicts RAW where ictool renders CONVERT.

## The ring law is a hue-dependent chroma bound (solved 2026-09-13, `probe-ring-law.py`)

The border-ring gate's max-channel threshold above is real but is only
its cap. The instrument authors one minimal .icon per case — the canvas
fill under test, a 256px untagged sRGB patch of `230,46,86` centred, no
position — renders at 1024/scale-1 and reads the centre pixel: RAW iff
the patch's bytes come back verbatim, CONVERT iff soft-knee converted.
It reproduces all 8 rows of the table above, 8/8.

**What it is not.** Three findings kill the whole brightness family
before any fitting:

- *Not a contrast law.* Re-bisecting gray/R/G/B against four different
  readout patches — (230,46,86), (30,215,96), (0,122,255), (255,149,0)
  — gives flip points identical to four decimals. The gate reads the
  ring, not the ring against the artwork.
- *Not the automatic gradient's top lift*, which this cell's
  predecessor suspected. `solid: C` and a flat two-stop
  `linear-gradient: [C, C]` flip at the same value on every axis, and a
  full-bleed PNG canvas — which takes no automatic gradient at all —
  shows the same hue spread one 8-bit step higher. The lift only shifts
  `automatic-gradient` canvases down, and baking the *measured* lift
  into a literal two-stop reproduces that shift exactly for gray
  (0.2500 = 0.2500).
- *Not monotone.* `(0.08, 0.30, 0.08)` renders RAW while
  `(0, 0.116, 0)` — dimmer in **every** channel — renders CONVERT.
  Two more pairs do the same. No max, no luma, no weighted mean in any
  of these coordinate systems can order those two that way, which is
  why the recorded law had no repair as a threshold.

**What it is.** Rays through the origin are monotone (13/13 axes, one
transition over a 32-point scan), and 40 midpoints of measured boundary
colours all render RAW — so the RAW set is a convex, star-shaped body.
It is not a polytope of few facets (a 9-facet difference-bound fit
leaves 0.30 of radial error on held-out directions) and not a quadric
(the least-squares form comes back indefinite). What *is* exact is the
chroma. Holding hue and sliding the minimum channel up, the flip holds
`max − min` constant while the max channel itself moves by 0.03:

    (e,1,e)   0.1113 0.1123 0.1133 0.1143 0.1191 0.1211 0.1240 0.1318 0.1377
    max−min   0.1113 0.1112 0.1110 0.1097 0.1120 0.1114 0.1091 0.1107 0.1102
    (1,e,e)   0.2812 0.2812 0.2861 0.2920 0.2998 0.3037
    max−min   0.2812 0.2784 0.2804 0.2803 0.2818 0.2794
    e =         0.00   0.01   0.02   0.04   0.06   0.08   0.12   0.16   0.20

Green's bound is 0.111, red's 0.281. The constraint lets go on an
**absolute** floor on the minimum channel, not a saturation ratio: at
green V = 0.300 the switch sits between an r=b floor of 0.050 and
0.055. So the S=1 hue circle, where `min = 0` and chroma is the max
channel, *is* the bound, measured directly:

    raw ⇔ ring opaque
          AND max(c) < 0.308
          AND max(c) − min(c) < chromaBound(hue(c))

`chromaBound` is 144 measured samples 2.5° apart (0.1118 flat across
hue 120–180, 0.2817 across 300–360, and at the cap through the
blues, hue 220–292.5). 2.5° and not 10°: the bound climbs 0.09 between hue 205
and 220, and a 10° table read conservatively rejects chroma 0.2353 at
hue 218 — greatpods' own ring colour, `(16,38,76)`, which ictool renders
RAW. The cap survives at 0.308: neutrals flip in (0.3096, 0.3105) and
no measured direction flips below 0.3086.

**Validation**, 400 random canvases under 0.36, `solid` fills, 238 of
which render RAW:

|  | predicted raw | unsound | conservative |
| --- | --- | --- | --- |
| this law | 202 | **0** | 36 (15.1% of the raw set) |
| recorded `maxEnc < 0.308` | 259 | **29** | 0 |

The table is read at the lower of the two bracketing samples, which is
what buys the zero: the law is an inner bound, never claiming raw where
ictool converts. The 15.1% it gives up is the price, and it is the
right side to err on for a `darkStatus` verdict.

**Still unfit**: the boundary between hue samples, and the gentle rise
of the bound as the minimum channel comes up below the release floor
(green gains 0.026 of max between min/max 0 and 0.20 — the ramp above,
which the flat chroma bound reads conservatively). Both are bounded and
both err toward "convert".

**`audit-dark-status.mjs` now gates every ring pixel on this law**
(`RING_CAP` + `CHROMA_BY_HUE`, replacing `RING_BRACKET`), and reports
the worst ring chroma as `ringChr`. **No recorded verdict moves**: all 7
hasDark:false bundles stay `native`, 0 `missing`. greatpods is the one
that came close — ringMax 0.298 is under the cap but its ring chroma is
0.235 at hue 218, and its meanLuma 0.317 would not have caught it; its
ring is a single colour and ictool renders it RAW directly, both as a
declared solid and as a full-bleed PNG, so the table agrees with the
renderer rather than merely with itself. snipd, truefans and tunestr
still ride the meanLuma disjunct (ring chroma 0.290 / 0.502 / 0.282).

## Adding a platform or icon

See [CONTRIBUTING.md](../CONTRIBUTING.md).

## ictool's partial SVG filter support (measured 2026-09-13, `build-svg-icons.mjs`)

The flat-icon quality gate's last hole was not where it was thought to
be. Instrument: temp single-layer bundles built from `platforms/*/
icon.svg`, ictool-rendered at 256 and scored against a headless-Chrome
reference by the gate's own `centralRmse`.

**First, what is NOT wrong: the gamut clip.** A synthetic sheet of 8
solid `color(display-p3 …)` patches — 5 of them outside the sRGB gamut
— renders through ictool and through Chrome, and after the delivery
path's P3→sRGB conversion the two agree to **≤ 1/255 on every channel**:

| declared P3 | ictool raw (P3-coded) | ictool→sRGB | Chrome |
| --- | --- | --- | --- |
| .9961 .4431 .1529 | 254,113,39 | 255,101,0 | 255,101,0 |
| .8588 .0667 .4196 | 220,34,107 | 240,0,107 | 239,0,107 |
| .8471 .3647 .9961 | 216,93,254 | 233,82,255 | 233,82,255 |
| .3961 .0627 .7608 | 101,16,194 | 111,0,202 | 111,0,202 |
| .9020 .1804 .3373 | 230,46,85 | 251,0,81 | 251,0,82 |
| .1333 .1137 .3765 | 34,29,96 | 35,29,100 | 35,29,100 |

So "the two clips legitimately disagree" is false, and the gate needs
no shared clip transform. (Swapping sharp's `withIccProfile("srgb")`
for a hard-coded P3→sRGB matrix was tried and **rejected**: it moves
tunestr only 17.64 → 17.77 and *regresses* `netflix` 1.06 → **12.17**.
`withIccProfile` converts from each file's own declared profile, so it
is a no-op on ictool output that is already sRGB-coded; a hard-coded
matrix assumes every ictool render is P3 and over-saturates the ones
that are not. Leave the ICC path alone.)

**What is wrong: filters.** ictool renders tunestr's `icon.svg`
**bit-identically** — central RMSE **0.000** — with and without its two
`filter="url(#…)"` references, where Chrome's render moves **13.93**.
ictool never applied the artwork's drop shadow or inner shadow at all.
Attribution of tunestr's 17.64, by ablation:

| variant | RMSE |
| --- | --- |
| as committed (P3 + filters) | 17.64 |
| P3 stops rewritten as sRGB hex, filters kept | 16.45 |
| P3 kept, filter references stripped | 10.44 |
| hex + filters stripped | 8.46 |

Filters are the dominant term; the P3 syntax is worth ~2 and the
out-of-gamut stops essentially nothing. The residual is also *area*,
not antialiasing: splitting tunestr's error by the reference's local
luma gradient, non-edge pixels (81.7% of the crop) carry **52.7%** of
the squared error at RMSE 14.23, against 0.00–1.04 non-edge RMSE for
every one of the other 15 flat-svg platforms.

**Support is partial, not absent** — so neither "filters are fine" nor
"filters are fatal" is a usable rule. Synthetic sweep (white disk on a
blue canvas, one filter primitive set at a time, ict-vs-chrome RMSE):

| filter | ictool moved | Chrome moved | ict vs chrome |
| --- | --- | --- | --- |
| feGaussianBlur sd=3 | 55.91 | 55.09 | 7.36 |
| `style="filter:url(#…)"`, same blur | 55.91 | 55.09 | 7.36 |
| feOffset dx=4 dy=4 | 106.39 | 110.94 | 20.36 |
| blur + offset, implicit chain | 98.54 | 100.80 | 5.63 |
| same chain, named `result`/`in` | 98.54 | 100.80 | 5.63 |
| feFlood + feBlend multiply | 153.08 | 152.55 | **0.58** |
| feColorMatrix → red | 36.89 | 171.96 | **174.70** |
| tunestr's shadow filter verbatim | 36.89 | 10.62 | **44.30** |

ictool honours blur, offset, and both chaining forms; it mis-renders
`feColorMatrix`; and on tunestr's committed artwork (which combines
`feColorMatrix` with `filterUnits="userSpaceOnUse"`) it drops the
filter entirely.

**The hole, and the fix.** The RMSE cannot see a *subtle* dropped
filter: a soft shadow or a slight inner glow scores under the
threshold of 8 and ships as `flat-svg` with the effect silently
missing. `droppedFilterCheck()` asks ictool itself instead of guessing
— render the artwork with and without its filter references, and
divert to `flat-svg-browser` when **ictool's output does not budge
(< 0.5) while Chrome's does (≥ 1.0)**. It is a deterministic divert
that bypasses the score entirely, and it stays silent on filters ictool
actually renders, so it costs no dark renditions it needn't. Verified
on scratch platforms: tunestr's artwork diverts with the reason logged;
an feFlood+feBlend filter ictool honours builds `flat-svg` at RMSE
0.58, no divert.

**Sweep, all 16 `flat-svg`/`flat-svg-split` platforms** (gate as
shipped; `non-edge` is the area-only RMSE):

| id | RMSE | non-edge | | id | RMSE | non-edge |
| --- | --- | --- | --- | --- | --- | --- |
| curiocaster | 6.35 | 0.00 | | podlp | 2.60 | 0.00 |
| greatpods | 2.99 | 0.70 | | podnews | 3.85 | 0.00 |
| icatcher | 2.95 | 0.00 | | podstation | 3.94 | 0.00 |
| netflix | 1.06 | 1.04 | | rephonic | 3.40 | 0.64 |
| podcastindex | 5.11 | 0.00 | | stenofm | 2.35 | 0.92 |
| podchaser | 4.00 | 0.98 | | subscribebyemail | 4.08 | 0.00 |
| podengine | 2.39 | 0.00 | | subscribeonandroid | 1.95 | 0.00 |
| podfriend | 5.59 | 0.20 | | **tunestr** | **17.64** | **14.23** |

Only tunestr references a filter, so the other 15 never enter the new
check — unchanged by construction.

**Closed (rebuilt 2026-09-13).** tunestr's bundle used to record
`source: "flat-svg"` while its ictool render was missing the artwork's
shadows. Rebuilt through the divert: `flat-svg-browser`, reason logged,
`hasDark: false` / `darkStatus: "native"` re-derived unchanged by the
audit (ring `conv`, ringMax 0.392, meanLuma 0.147) — so nothing was
lost by taking the raster path here; tunestr never had a dark rendition
to split. Re-source the artwork without filters (the
`icon-to-flat-svg` skill's declared-fill route) if an SVG layer is
wanted back.

**Scoring a raster bundle carries a resampling floor — do not read it
as the flat gate's number.** A `flat-svg-browser` bundle's layer is a
Chrome raster at 1024 that ictool then resamples to the scoring size,
while the reference is Chrome rendering the SVG *directly* at that
size. The two disagree on edge antialiasing before ictool does anything
at all. Measured on tunestr at 256, central crop:

| comparison | RMSE |
| --- | --- |
| Chrome@1024 → 256 vs Chrome@256 (rasterizer only) | 9.04 |
| shipped `Assets/light.png` → 256 vs Chrome@256 | 9.04 |
| rebuilt bundle's ictool render vs Chrome@256 | **9.47** |

The floor *is* the score: ictool contributes ~0.4 over a 9.04 baseline,
the residual is mean-zero (signed diff R/G/B −1.46/−0.94/−0.17) and
localized (2.2% of samples exceed |20|) — the signature of edge
resampling, not of a color or geometry defect. For contrast the SVG
path scored **17.64** against the same reference, which is the dropped
shadows. The flat gate itself is unaffected: it compares ictool
rendering the *vector* at 256 against Chrome at 256, with no resampling
step on either side, so `THRESHOLD 8` still means what it says.

## SVG gradients under the flat gate: it IS the CoreSVG stop law (measured 2026-09-13)

Fallout from the filter investigation, and a standing noise floor under
the flat-icon gate. **Solid** colors agree between the two rasterizers
to <= 1/255 (table above). **Gradients** do not — and the cause is
already solved, upstream in this ledger: it is "The CoreSVG
gradient-stop law" / "The extended gradient-stop law + the engine
lerp-space gap", the same renderer behaviour `translate_icon.py` has
compensated for since 2026-08-17. ictool does **not** interpolate in
an exotic space. It lerps in plain encoded sRGB, exactly like the
browser — over stops it has first TRANSFORMED, chiefly a green FLOOR
of `0.0185·R + 0.0320·B` in linear light. No gamut is involved, which
is why it reproduces on plain in-gamut hex.

> **CORRECTED 2026-09-13.** This entry originally recorded ictool's
> interpolation space as "unidentified" and filed the divergence as an
> open problem. It was a rediscovery of the solved law. Everything
> below was re-measured from fresh ictool renders (12 vertical ramps at
> 1024², per-row median of the central 25% of columns; ephemeral
> `gradient-reconcile/probe.mjs`, rendering recipe borrowed from
> `probe-gradient-law.py`, which stays the durable instrument).

The entry's own case, `#ff9f00 → #ef006b` — both stops well inside
sRGB — scored against ictool's ramp in both coding spaces:

| model (lerp in the named space) | vs raw P3-coded | vs ictool→sRGB |
| --- | --- | --- |
| declared stops, encoded sRGB (= Chrome) | 9.00 | 13.01 |
| declared stops, linear sRGB | 10.64 | 14.06 |
| declared stops, linear P3 | 10.64 | 14.06 |
| declared stops, encoded P3 | 7.62 | 11.88 |
| **stop law, then encoded-sRGB lerp** | **0.63** (max 1.6) | **0.72** (max 3.8) |

The recorded "best of the four: RMSE 7.29, max 16" reproduces as
7.62 / max 16.3 — so that baseline was measured against ictool's RAW
P3-coded pixels, never converted. Transforming the stops first takes it
**7.6 → 0.63**, down to the render's own sampling noise. Row for row
against the published table, in the green column the entry called
unidentified:

| t | Chrome | ictool→sRGB | stop law |
| --- | --- | --- | --- |
| 0.125 | 253,139,13 | 253,144,14 | 253,144,13 |
| 0.375 | 249,99,40 | 249,114,40 | 249,114,40 |
| 0.625 | 245,60,67 | 245,84,67 | 245,84,67 |
| 0.875 | 241,20,94 | 241,54,93 | 241,54,94 |

The mechanism on this pair: `#ef006b` has zero green, so the floor
lifts its stop to `G = 0.0185·0.8714 + 0.0320·0.1478 = 0.0208` in
linear light ≈ 40/255 encoded, and the ramp's green rides above the
browser's by an amount growing toward that stop. That is the whole
ΔG-35 signature — one channel, one clamp.

**What the re-measurement keeps.**

- Chrome IS the plain encoded-sRGB lerp of the declared stops: RMSE
  <= 0.37, max 0.8/255, on every one of the twelve ramps. So the gate's
  ict-vs-Chrome disagreement equals the stop transform exactly, with no
  third term hiding in it.
- No **output**-side color transform can reconcile the two, and raising
  the threshold is still the wrong answer. The law transforms STOPS;
  the same color as a solid fill renders exact (a measurably different
  cell of the renderer — see the display-p3 solid soft-knee), so one
  pixel value would need two different corrections.
- Near-neutral ramps agree because the floor sits below their green:
  dark `#1c1f26 → #2b3038` scores 0.46 (ictool→sRGB vs Chrome).
- Radial-gradient **geometry** agrees — tunestr's `scale(45.1428)`
  background gradient tracks the analytic `t = |p − c| / r` in both
  renderers. Only the color ramp differs.

**Practical consequence, quantified.** The flat gate scores ictool
against a Chrome reference, so a large saturated gradient contributes a
floor the artwork is not responsible for: a full-bleed
`#ff9f00 → #ef006b` ramp scores **12.93** over the ramp region
(delivery sRGB vs Chrome) — past the threshold of 8 on its own. Today
no committed icon is near it (the worst non-edge residual outside
tunestr is 1.04), so it is a note, not a problem. The failure mode to
recognise: a gate failure on a large saturated gradient, with the
*non-edge* RMSE carrying the error and the excess concentrated in one
channel toward the less-saturated stop. A closed-form fix already
exists — `gradient_stop_ext()` in `translate_icon.py` — and could be
applied to the reference SVG's stops before rasterizing, the way the
translator does for the engine. NOT attempted; not needed until an icon
actually fails this way.

**Spot-check: the older law's numbers reproduce.** The ten
`probe-gradient-law.py` instrument pairs, re-rendered and scored
against raw P3-coded ictool:

- The 2026-08-17 law **as stated** (`G' = clamp(G, kR·R + kB·B,
  span + kR·R + kB·B)`, span 0.9540) fits all ten at **<= 1.15** — the
  recorded "<= 1.2" holds. The `span` ceiling is load-bearing: dropping
  it to 1.0 costs red→green 0.97 → 2.11 and green→blue 0.53 → 2.01.
- The extended law (`gradient_stop_ext`) fits all ten at **<= 0.98**,
  and all twelve ramps at <= 0.98 P3-coded / <= 1.51 in delivery sRGB —
  inside the recorded "<= 1.6".
- The failed-candidate figures reproduce too: violet→teal 9.88 against
  the recorded 9.9, and a best-of-four aggregate over the ten pairs of
  11.04 against the recorded 11.7 (nine candidates there, four here).

## iCatcher dark-rendition and glass-parameter laws (measured 2026-09-13)

Recovered during the iCatcher work; each one below was **re-measured
here from fresh synthetic bundles**, because the original
`scratchpad/icatcher-glass/` artifacts are ephemeral and are gone.
Where the re-measurement disagreed with the reported number, the
re-measurement is what is recorded.

1. **The canvas fill is emitted in P3-coded space, but the dark
   auto-tint is computed in sRGB.** Synthetic bundle: canvas default
   fill `display-p3:0.1647,0.3373,0.6549`, one bare near-white SVG
   layer, dark `fill-specialization`. The Default rendition's canvas
   reads `[41, 85, 167]` — the declared P3 numbers verbatim. The Dark
   rendition's auto-tinted glyph reads **`[21.12, 86.81, 172.68]`**,
   against that same P3 color converted to sRGB,
   **`[20.85, 87.32, 172.77]`** — a match within **0.51/255** per
   channel. This is why a dark glyph never numerically equals its
   declared P3 background: the two live in different coding spaces by
   construction, and comparing them raw reproduces the P3 trap.
2. **The canvas edge is a fixed inward darkening — and a cheap
   provenance test.** Flat canvas fill, row 512, delta against the
   plateau 300 px inboard: **−16 to −21 encoded units** at the mask
   edge, decaying monotonically to 0 by **d ≈ 10–11 px**. It is
   *additive*, not proportional: a white canvas (plateau 255) and a
   0.1-gray canvas (plateau 25) both darken by −19 at the edge.
   Bit-identical (max diff **0**) across `specular` ∈ {false, true,
   inside, outside} and `translucency` {off, on 0.5}. **Corollary:**
   artwork whose canvas edge is *brighter* than its interior, or whose
   edge treatment is wider than ~12 px at 1024, was not produced by
   ictool.
3. **`refractivity` and `blur-material` are inert over a flat canvas.**
   Group-level schema (`refractivity: {enabled, strength, depth}` and
   `blur-material`, siblings of `blend-mode` — *not* layer keys), glass
   disk over a solid canvas: `strength` ∈ {−1, −0.5, 0, 0.43, 0.86} ×
   `depth` ∈ {0.1, 0.3, 0.5} and `blur-material` ∈ {0.01, 0.25, 0.5,
   1.0} all land within **max 3/255** of the refractivity-off baseline,
   whole-image RMSE ≤ **0.124**. They are only measurable against a
   *textured* underlayer — do not spend sweep budget on them over flat
   fills. (Mind the key names: under the wrong ones ictool silently
   ignores the whole block and the sweep reads a perfect, meaningless
   0.)
4. **`lighting: individual` vs `combined` is bit-identical on a
   single-layer group** (max diff **0**) — as it must be, since there
   is nothing to combine. Stated alone that is a trap, so the contrast
   goes with it: on a **two**-layer group the same switch moves
   **max 115, RMSE 1.90**. The law is "single-layer groups cannot
   distinguish the two", not "the setting does nothing".
5. **Group blend modes collapse to 4 distinguishable outcomes on a
   white layer over a mid-blue canvas.** ictool accepts exactly ten
   modes; measured against `normal` (whole-image RMSE, 1024):

   | outcome | modes | RMSE vs normal |
   | --- | --- | --- |
   | white (identical to normal) | normal, screen, hard-light, lighten, plus-lighter | **0.00** |
   | canvas | multiply, plus-darker, darken | 137.8 |
   | lightened | overlay | 90.3 |
   | softened | soft-light | 104.0 |

   Five of ten modes are indistinguishable from `normal` for
   white-on-color single-layer documents, and three more are
   indistinguishable from each other — so a blend-mode sweep on such a
   document needs 4 renders, not 10.
6. **App Store artwork does not round-trip byte-identically.** Carried
   from the iCatcher provenance work and **not re-verified here** (the
   artifacts are gone): a committed `light.png` against a fresh iTunes
   `/1024x1024bb.png` of the same upload differed at RMSE 5.40, max
   109, over 73.8% of pixels, all on edges — resampling and
   recompression. Whatever the exact figures, the operational rule
   stands and is cheap to honour: **re-fetch comparisons must be
   tolerance-based, never hash-based.**

**Provenance verdict — iCatcher's App Store artwork is a legacy
pre-Liquid-Glass marketing icon**, on three independent grounds: its
baked rim traces a corner of R = 127.5 / n = 1.33, nowhere near
Apple's mask (R ≈ 312–335, n ≈ 2.45–2.65, see below); its canvas edge
lighting has the wrong sign and width for law 2 above; and its glyph
shading is bevel-and-emboss with a 1-px hard edge plus an offset drop
shadow, which the Liquid Glass renderer does not produce. That is why
the catalog's handmade bundle cannot match it — and should not try.

## The ictool mask is tangent at row 0 — never threshold it (measured 2026-09-13)

A caveat raised against the superellipse fit recorded in
`.claude/skills/icon-to-flat-svg/SKILL.md` (corner R = 311.7 px at
1024, exponent n = 2.450): thresholding ictool's rendered mask alpha at
≥ 250 gives a corner extent of ~332 px at y = 0, not 311.7. It was
claimed to be a threshold/antialiasing artifact. **Verified subpixel,
and the claim only half holds.**

Instrument: ictool 1024 renders, alpha channel, 50%-coverage contour by
linear interpolation between adjacent samples, sampled by row where the
boundary is steeper than 45° and by column where it is shallower.
Confirmed first that the mask is a single stamped shape — Tunestr,
PodEngine and Overcast give **identical** contours to the last digit.

- Hard threshold α ≥ 250 at row 0: x = **331** (reproduces the ~332).
- Subpixel 50% contour at row 0: x = **316.46**. Full opacity at 335.
- So ~15 px of the ~20 px gap is threshold overshoot. The rest is not.

The deeper point is that **row 0 is the tangent row**: the superellipse
corner meets the flat top edge with a horizontal tangent, so dx/dy is
unbounded there and the alpha ramp is 30 px wide (α runs 52→206 across
x = 310…323). A horizontal "corner extent" read anywhere in that row is
ill-conditioned at *any* threshold, subpixel included.

Fitted properly — perpendicular distance to the analytic superellipse,
1428 well-conditioned contour samples pooled over three bundles — the
recorded values give **rms 1.041 px, max 2.878 px**, while a free
refit prefers **R ≈ 335, n ≈ 2.65** at **rms 0.712 px, max 1.109 px**.
R trades off strongly against n. The December refit below used four new
masters and refined the SVG path against the measured contour.

## Facet drift: flat vs light Liquid Glass (measured 2026-09-13, `audit-facet-drift.mjs`)

**Question.** Which platforms' flat `icon.svg` and light Liquid Glass
master show *different artwork*, as opposed to the same artwork under
the glass material? Light renditions only; 67 pairs (every bundle with
a light master AND a flat icon — airshow, disctopia and queue have no
flat icon and are out of scope, nothing synthesized).

**Instrument.** `node pipeline/audit-facet-drift.mjs` (`--only <slug>`,
`--sheets` for flat | glass | 4×|diff| triptychs, `--json`, `--floor`).
Both metrics at 256, the ledger's scoring size:

- The flat side is `packages/icons/static/icons/<id>.svg` (icon.svg
  under the SQUIRCLE_32 alpha mask, as `build-static.ts` ships it),
  rasterized at **1024** by headless Chrome — `chromeRasterize()`
  verbatim from `build-svg-icons.mjs`, never librsvg (45 of the 67
  icon.svg files use `color(display-p3 …)`, which librsvg paints
  transparent — the P3 reference-raster trap above).
- The glass side is `packages/refraction/assets/<slug>.png`, the 1024
  master after `build-assets.mjs`'s P3→sRGB squash.
- Both 1024 rasters take the **identical** sharp resize to 256 (lanczos3,
  premultiplied). `--floor` reproduces the resampling-asymmetry floor
  from the tunestr entry with this script's own resizer: Chrome@1024→256
  vs Chrome@256 of the same SVG = central **9.04** (frame 5.97) — the
  ledger's 9.04 to the digit — which is what rendering the two sides at
  different sizes would have cost before any artwork differed.
- **Alpha.** Both frames are composited over one mid-gray (128,128,128)
  before scoring. A pixel opaque on one side and transparent on the
  other then costs |artwork − gray| — the same for light and dark
  artwork — instead of an undefined RGB under zero alpha (scoring RGBA
  raw would have let the transparent corners' stored RGB drive the
  ranking). Inside the central crop every pair is fully opaque on both
  sides (`cropα` 1.00/1.00; castamatic 0.95 on the flat side because
  its canvas gradient is *declared* at `stop-opacity .964–.994`), so
  `central` is numerically the ledger's `centralRmse()` (resize,
  extract, removeAlpha) and comparable to every other figure here.
- `central` — RMSE over the central 60% square (rows/cols 51..204), RGB.
  Inside both masks, so artwork + material only. **The ranking metric.**
- `frame` — RMSE over the whole 256 frame. The two masks disagree on
  **6.5%** of the frame in every pair (measured coverage: SQUIRCLE_32
  0.8722, Apple's mask 0.938), and that alone puts `frame` at
  **15.8–31.4** on pairs whose artwork is identical (podchaser 0.71
  central / 15.81 frame; curiocaster 1.68 / 31.41 — white plates cost
  the most against gray). Reported for completeness; do not rank on it.
- Diagnostics over the crop: mean signed glass−flat per channel (a
  wrong brand color reads here), the fraction of pixels whose max
  channel differs by > 40 (a moved/missing/extra element is localized
  and large; material is diffuse), and `glass` = the bundle's glass
  layers / visible layers for the light rendition (+s: specular group).

**Trap 2, verified rather than trusted.** icatcher's canvas is
declared `display-p3 0.1647,0.3373,0.6549` on *both* facets. A master
still P3-coded would read `[42,86,167]`; the sRGB conversion reads
`[21,87,173]`. Measured: Chrome raster `[21,87,173]`, master
`[20,86,171]` — both sRGB, both untagged 8-bit (sharp metadata: uchar,
no ICC), and Chrome's screenshot is 1024×1024 at DSF 1. The instrument
re-asserts this at every start (±4/255) and refuses to score otherwise.

**Guard bracket, measured not guessed.** The full-bleed sanity check
first fired on amazonmusic at 87.2% opaque — which is exactly what
SQUIRCLE_32 covers (0.8722, measured by rasterizing the bare path) —
and then on castamatic at 59.9% *fully* opaque, which is its declared
translucent canvas. The guard now tests *visibility* (α ≥ 128) against
0.80: a dropped P3 fill leaves ~0.3, honest paint never goes under 0.87.

### The material's cost, read off same-artwork pairs

Pairs whose two sides carry the same artwork **by construction** fix
what the material alone costs:

| construction | pairs | central |
| --- | --- | --- |
| `flat-svg*` bundle, glass off — the glass layer IS icon.svg | 15 | **0.47–1.68** (the instrument's noise floor) |
| App Store raster re-drawn as a vector, glass off | gaana, yoto, podhome | 2.27–4.73 |
| `flat-svg-split` with glass ON (icatcher: 1 glass layer, translucency 0.5) | 1 | **26.67** |
| `decanted` — flat assembled from the bundle's own layers (icon-to-flat-svg) | 9 | **24.67–55.32** |

So the material — glass layers, specular, shadow, translucency, an
`automatic-gradient` canvas — costs **~25 to 55 central RMSE and never
more**; apple's three translucent glass layers (3/3+s) are the top of
that band at 55.32. The 42 raster-sourced bundles (appstore-artwork,
adaptive-icon, catalog-artwork, official-artwork) have no glass layers
and no specular, and ictool hands their raster through unchanged: the
App Store's current 1024 PNG of the same app matches the master at
**RMSE 0.1–1.9** on 16 of the 18 such bundles checked (table below);
the two exceptions, spreaker 10.1 and podurama 25.0, are the
Android-sourced `adaptive-icon*` bundles, whose artwork is the APK's,
not the App Store's. On all of these pairs the entire score is
artwork drift.

Distribution (67, central): min 0.47, q1 1.68, **median 25.67**,
q3 46.59, max 147.42. Largest gap 77.46 → 97.35 (12 pairs above), next
55.32 → 73.75. Everything above 55 — 15 pairs — is beyond what the
material can produce, and the diff sheets confirm each is a different
picture, not a shaded one.

### Ranked table (worst first)

| # | slug | central | frame | meanΔ R/G/B | >40 | glass | source |
| ---: | --- | ---: | ---: | --- | ---: | --- | --- |
| 1 | deezer | **147.42** | 155.00 | +0.8 +16.6 +6.2 | 74% | 0/2 | appstore-artwork |
| 2 | metacast | **145.44** | 135.43 | -192.8 -20.4 -75.2 | 100% | 0/1 | appstore-artwork-split |
| 3 | soundcloud | **140.89** | 95.80 | -83.4 -73.1 -87.5 | 40% | 0/2 | appstore-artwork-split |
| 4 | siriusxm | **124.78** | 106.13 | +29.8 +29.6 -2.0 | 40% | 0/2 | appstore-artwork |
| 5 | gpodder | **123.11** | 90.84 | -23.5 -2.1 -34.7 | 68% | 0/1 | official-svg |
| 6 | podcastguru | **115.54** | 83.10 | -58.0 -63.0 -60.4 | 90% | 0/2 | catalog-artwork |
| 7 | rssradio | **113.57** | 75.43 | +0.6 -54.0 -56.4 | 54% | 0/2 | appstore-artwork-split |
| 8 | pandora | **103.70** | 69.85 | +95.9 -51.3 -66.5 | 66% | 0/2 | appstore-artwork |
| 9 | goodpods | **99.50** | 114.90 | -19.0 -10.3 +20.1 | 41% | 0/1 | catalog-artwork-split |
| 10 | youtubemusic | **98.24** | 82.26 | +0.0 -14.4 +26.8 | 91% | 0/1 | appstore-artwork-split |
| 11 | amazonmusic | **97.61** | 70.76 | -32.3 -3.0 -3.6 | 56% | 0/2 | appstore-artwork-split |
| 12 | ivoox | **97.35** | 75.29 | -4.3 +32.6 +36.9 | 72% | 0/2 | appstore-artwork-split |
| 13 | podurama | **77.46** | 55.20 | -10.2 +12.2 -7.5 | 66% | 0/2 | adaptive-icon-split |
| 14 | podcastapp | **75.94** | 52.44 | -5.2 -4.7 +0.8 | 29% | 0/2 | appstore-artwork-split |
| 15 | anytimeplayer | **73.75** | 85.00 | +0.0 +0.9 +1.9 | 27% | 0/2 | appstore-artwork-split |
| 16 | apple | **55.32** | 51.73 | -21.6 -17.7 -8.9 | 60% | 3/3+s | decanted |
| 17 | downcast | **47.09** | 43.24 | -3.4 +4.8 +4.8 | 8% | 0/3 | appstore-artwork-split |
| 18 | spreaker | **46.59** | 47.42 | +31.2 +33.4 +38.4 | 64% | 0/2 | adaptive-icon |
| 19 | antennapod | **45.86** | 45.60 | +7.6 -1.2 -4.7 | 21% | 0/2 | adaptive-icon-split |
| 20 | hark | **41.55** | 37.73 | -3.6 +17.5 +21.6 | 12% | 0/2 | appstore-artwork |
| 21 | moonfm | **40.91** | 39.85 | +10.3 +32.2 +2.6 | 44% | 3/3+s | decanted |
| 22 | pocketcasts | **40.83** | 33.96 | -3.8 -9.1 -5.7 | 10% | 0/2+s | decanted |
| 23 | podcastrepublic | **40.74** | 43.18 | -19.3 -2.8 +6.1 | 18% | 1/1+s | decanted |
| 24 | youtube | **39.79** | 45.79 | +0.0 -6.5 +34.0 | 82% | 0/1 | appstore-artwork-split |
| 25 | tunein | **37.58** | 32.74 | +8.5 +1.2 +2.2 | 10% | 0/1+s | decanted |
| 26 | podkicker | **37.52** | 39.60 | -0.3 +0.4 +19.0 | 28% | 0/1 | adaptive-icon |
| 27 | podcastaddict | **35.66** | 39.17 | -1.0 -3.0 -1.1 | 17% | 0/2 | adaptive-icon-split |
| 28 | spotify | **35.38** | 38.18 | -5.3 -5.4 -4.7 | 11% | 0/1 | decanted |
| 29 | globalplayer | **34.65** | 37.86 | +17.4 -1.2 +10.8 | 39% | 0/2 | appstore-artwork |
| 30 | overcast | **30.89** | 37.15 | -3.0 -22.6 -26.1 | 21% | 3/5+s | decanted |
| 31 | castbox | **28.29** | 30.20 | +0.0 +9.3 +24.2 | 9% | 0/3 | appstore-artwork-split |
| 32 | icatcher | **26.67** | 29.34 | -22.0 -16.7 -10.6 | 23% | 1/1 | flat-svg-split |
| 33 | playapod | **26.13** | 26.43 | -0.2 -1.5 -2.0 | 5% | 0/2 | appstore-artwork-split |
| 34 | castamatic | **25.67** | 29.55 | -10.9 -17.3 -12.1 | 9% | 3/6+s | decanted |
| 35 | sodes | **24.67** | 29.22 | -11.2 -30.5 -5.8 | 29% | 1/1+s | decanted |
| 36 | playerfm | **23.28** | 31.20 | +8.2 -0.6 +8.3 | 5% | 0/2 | appstore-artwork-split |
| 37 | fountain | **20.80** | 32.51 | -0.1 +2.6 +11.0 | 3% | 0/1 | appstore-artwork-split |
| 38 | audible | **20.68** | 28.06 | -1.5 -9.3 -13.5 | 5% | 0/3 | adaptive-icon-split |
| 39 | podbean | **19.37** | 26.13 | +2.0 -8.0 +12.4 | 4% | 0/1 | appstore-artwork |
| 40 | truefans | **18.92** | 27.40 | +8.5 +7.6 +18.7 | 2% | 0/1 | appstore-artwork |
| 41 | podimo | **14.68** | 22.39 | -4.0 -0.4 -2.2 | 3% | 0/2 | appstore-artwork-split |
| 42 | audacy | **14.39** | 29.32 | -0.0 +9.5 +1.5 | 2% | 0/2 | appstore-artwork-split |
| 43 | podverse | **14.01** | 30.10 | +4.8 -0.1 -0.8 | 4% | 0/1 | appstore-artwork-split |
| 44 | snipd | **13.12** | 23.61 | +5.1 +0.4 +1.1 | 5% | 0/1 | appstore-artwork |
| 45 | iheartradio | **11.92** | 26.85 | -5.5 +0.8 +7.7 | 2% | 0/2 | appstore-artwork-split |
| 46 | listennotes | **11.68** | 32.42 | -2.4 +1.4 -1.1 | 2% | 0/2 | official-artwork |
| 47 | jiosaavn | **7.39** | 19.91 | -0.5 +1.5 +0.4 | 2% | 0/1 | appstore-artwork-split |
| 48 | podhome | **4.73** | 29.06 | +0.3 +0.2 +0.3 | 0% | 0/1 | appstore-artwork-split |
| 49 | yoto | **3.84** | 21.32 | +1.3 +1.9 +3.0 | 0% | 0/2 | appstore-artwork-split |
| 50 | gaana | **2.27** | 22.21 | +0.4 -0.2 -0.2 | 0% | 0/2 | appstore-artwork-split |
| 51 | curiocaster | **1.68** | 31.41 | +0.0 +0.0 +0.0 | 0% | 0/2 | flat-svg-split |
| 52 | castro | **1.57** | 17.71 | +0.4 +0.5 +0.8 | 0% | 0/2 | catalog-artwork |
| 53 | podfriend | **1.21** | 27.18 | -0.1 +0.2 +0.1 | 0% | 0/1 | flat-svg-split |
| 54 | greatpods | **1.21** | 19.88 | +0.8 +0.5 +0.9 | 0% | 0/1 | flat-svg |
| 55 | podcastindex | **1.08** | 31.37 | +0.0 -0.2 -0.1 | 0% | 0/1 | flat-svg-split |
| 56 | podstation | **0.94** | 31.40 | +0.0 +0.0 +0.0 | 0% | 0/2 | flat-svg-split |
| 57 | stenofm | **0.89** | 26.66 | +0.0 +0.0 -0.8 | 0% | 0/1 | flat-svg-split |
| 58 | rephonic | **0.87** | 31.40 | +0.4 +0.0 +0.1 | 0% | 0/1 | flat-svg-split |
| 59 | subscribebyemail | **0.79** | 31.40 | -0.2 +0.0 +0.0 | 0% | 0/1 | flat-svg-split |
| 60 | podchaser | **0.71** | 15.81 | +0.0 -0.0 +0.0 | 0% | 0/1 | flat-svg-split |
| 61 | podnews | **0.71** | 31.40 | +0.0 -0.1 -0.0 | 0% | 0/1 | flat-svg-split |
| 62 | neuecast | **0.65** | 21.38 | +0.4 +0.4 +0.4 | 0% | 0/1 | catalog-artwork |
| 63 | podengine | **0.62** | 31.40 | -0.0 -0.0 -0.0 | 0% | 0/2 | flat-svg-split |
| 64 | podlp | **0.62** | 24.11 | -0.1 +0.0 +0.0 | 0% | 0/1 | flat-svg-split |
| 65 | netflix | **0.60** | 21.47 | +0.1 +0.6 +0.3 | 0% | 0/1 | flat-svg |
| 66 | tunestr | **0.60** | 23.39 | +0.0 -0.0 +0.2 | 0% | 0/1 | flat-svg-browser |
| 67 | subscribeonandroid | **0.47** | 28.28 | -0.1 +0.0 +0.0 | 0% | 0/1 | flat-svg-split |

### Which side is stale: the App Store cross-check

The current App Store artwork (`itunes.apple.com/lookup` →
`1024x1024bb.png`, the tolerance-based re-fetch the iCatcher entry
prescribes) scored against both facets, same 256 central crop:

| slug | central (flat vs glass) | store vs flat | store vs glass |
| --- | ---: | ---: | ---: |
| deezer | 147.42 | 147.5 | **0.5** |
| metacast | 145.44 | 145.5 | **0.5** |
| soundcloud | 140.89 | 140.9 | **0.2** |
| siriusxm | 124.78 | 124.8 | **0.4** |
| podcastguru | 115.54 | 115.4 | **0.7** |
| rssradio | 113.57 | 113.6 | **1.9** |
| pandora | 103.70 | 103.6 | **0.5** |
| goodpods | 99.50 | 99.4 | **1.0** |
| youtubemusic | 98.24 | 98.3 | **0.5** |
| amazonmusic | 97.61 | 97.5 | **1.4** |
| ivoox | 97.35 | 97.4 | **0.2** |
| podurama | 77.46 | 77.1 | **25.0** |
| podcastapp | 75.94 | 76.0 | **0.6** |
| anytimeplayer | 73.75 | 73.8 | **0.1** |
| apple | 55.32 | 54.6 | **20.7** |
| downcast | 47.09 | 47.1 | **0.2** |
| spreaker | 46.59 | 47.8 | **10.1** |
| hark | 41.55 | 41.6 | **0.6** |
| youtube | 39.79 | 40.1 | **0.5** |
| overcast | 30.89 | 30.4 | **17.7** |

For 16 of 20 the shipped icon **is** the glass master (≤ 1.9, i.e.
the `appstore-artwork*` bundle is that PNG) and the flat icon is off
by exactly the pair's drift. The four where the store sits between the
facets: apple (the store PNG is Apple's own marketing raster of the
same Liquid Glass design, 20.7 from ictool's render, 54.6 from the
flat), overcast (17.7 — the decanted bundle's *material* tints its
white disc; see below), podurama (25.0 — the bundle is the Android
adaptive icon, which is not the iOS artwork), spreaker (10.1). In all
four the glass side is still the closer one.

### Diagnoses — the 15 pairs above the material band, plus the boundary case

All colors are 8-bit sRGB from the 256 frames; glyph extents are the
bounding box of non-plate pixels (max channel > 60 from the plate's
modal color) inside rows/cols 24..232, at 256.

1. **deezer 147.42** — different artwork. Flat: purple plate
   (176,45,255) 47% of the crop, black heart-waveform. Glass: near-black
   plate (1,1,1) 43%, purple (162,57,255) heart, plus a white "DEEZER"
   wordmark the flat has no counterpart for (>40 on 74% of the crop).
   Inverted plate/glyph and an extra element. Store = glass at 0.5.
   **Flat is a previous generation of the icon — wrong side.**
2. **metacast 145.44** — inverted plate. Flat: red (255,0,79) plate
   75%, white ((m)). Glass: charcoal (25,27,29) plate 80%, red
   (254,45,85) glyph; mean Δ −193 on R, >40 on 100% of the crop. Store
   = glass at 0.5. **Flat wrong.**
3. **soundcloud 140.89** — glyph color. Same cloud geometry (bbox
   204×92 vs 200×89, same center), but the flat's cloud is white
   (255,255,255) 35% and the glass's is black (18,18,18) 30%; the plate
   orange also differs, (255,65,0) vs (255,85,0). Store = glass at 0.2.
   **Flat wrong (glyph color and plate).**
4. **siriusxm 124.78** — glyph scale. Same design (blue plate, white
   S-star) but the glass glyph is much larger: white covers 70% of the
   crop vs 58%, non-white 44.6% of the band vs 67.6%. Blue (1,1,245)
   vs (1,0,234). Store = glass at 0.4. **Flat wrong (scale).**
5. **gpodder 123.11** — different artwork. Flat: the older glossy
   mascot on a lavender radial plate, no headphones. Glass: the mascot
   with headphones on white, rebuilt from the project's official SVG
   (commit 08577b2, `official-svg`). Not on the App Store, so no store
   check; the bundle was deliberately re-sourced and the flat predates
   it. **Flat is the stale generation.**
6. **podcastguru 115.54** — different rendition and scale. Flat: pale
   petals (`fill-opacity=".44"` on white; modal non-white colors
   (121,117,227), (253,147,79)) at bbox 217×217. Glass: saturated
   petals with a black outline, bbox 187×190 — smaller by 14%. Mean Δ
   ≈ −60 on all channels, >40 on 90%. Store = glass at 0.7. **Flat
   wrong.**
7. **rssradio 113.57** — different glyph. Flat: the generic RSS arcs
   on orange (255,134,3), white 54% of the crop. Glass: the app's
   wifi-arcs-and-dot mark on an orange→red gradient (255,103,26 →
   255,88,38). The consolidation commit (8afb4f4) replaced the bundle
   with the app's artwork and left icon.svg a placeholder. Store =
   glass at 1.9. **Flat wrong.**
8. **pandora 103.70** — same geometry, different fill. The P's bbox is
   identical on both sides (131×156 at (135,127.5), 36.8% of the band
   on both), but the flat fills it solid blue (0,136,255)/(0,151,254)
   and the glass has the multicolour wave fill ((228,40,70),
   (168,27,150), …). Store = glass at 0.5. **Flat is the previous
   generation of the fill — wrong side.**
9. **goodpods 99.50** (frame 114.90, the only pair whose frame exceeds
   its central) — different plate. Flat: yellow disc on a white plate
   (yellow 77% of the crop, white in the corners — hence the frame).
   Glass: full-bleed yellow (254,220,0) with a larger, differently
   drawn headphone mark (bbox 207×136). Store = glass at 1.0. **Flat
   wrong.**
10. **youtubemusic 98.24** — brand red and disc scale. Flat declares
    `color(display-p3 1 0 0)` → (255,0,0); the shipped glyph.png reads
    (255,0,51) everywhere (mean Δ B +26.8, >40 on 91%). The flat disc
    is also larger (non-white 52.3% of the band vs 40.4%). Store =
    glass at 0.5. **Flat wrong on both.** The same red is in youtube
    (#24, 39.79, glyph.png (255,0,51) vs flat `display-p3 1 .0039 0`).
11. **amazonmusic 97.61** — different generation. Flat: two-line
    "amazon / music" with the smile under "amazon", plate (88,218,227).
    Glass: "music" over the smile, plate (60,228,237). Store = glass at
    1.4. **Flat wrong.**
12. **ivoox 97.35** — different generation. Flat: white "i" on an
    orange→pink gradient. Glass: the figure mark on (244,95,49). Store
    = glass at 0.2. **Flat wrong.**
13. **podurama 77.46** — registration and plate. Same glyph, but the
    glass glyph sits right and down (bbox center (156,137) vs (136,126))
    and larger (151×189 vs 141×177); plate (239,42,123) vs (255,1,121).
    The bundle is the Android adaptive icon (`adaptive-icon-split`);
    the App Store icon is 25.0 from it and 77.1 from the flat. **Flat
    wrong**, and the bundle itself is not the iOS artwork — a separate
    sourcing question for a follow-up.
14. **podcastapp 75.94** — glyph scale. Same plate (53,79,238) and
    colors (mean Δ ≤ 5); the glass mic is smaller, 146×152 vs 158×168
    (−8%). Store = glass at 0.6. **Flat wrong (scale).**
15. **anytimeplayer 73.75** — glyph scale. Same plate and colors (mean
    Δ ≈ 0), the glass mark is larger: it fills the 208-wide band vs 194
    on the flat (≥ +7%), non-plate 40.7% vs 34.3%. Store = glass at
    0.1. **Flat wrong (scale).**
16. **apple 55.32** — the boundary case, and it is **material**. Same
    purple plate; Apple's own bundle renders the person and both rings
    as three translucent glass layers with specular (3/3+s), which the
    flat draws opaque. The App Store's marketing raster of the same
    design sits 20.7 from the master and 54.6 from the flat. Expected;
    nothing to fix.

Notable pairs below the band (all have no glass layers unless noted):

- **downcast 47.09** — same design; the shipped raster carries its own
  plate gradient and glyph shading that the flat flattens to
  (225,0,0) + white. Store = glass at 0.2. A flat-facet simplification,
  not a wrong picture.
- **spreaker 46.59** — the flat's plate renders as a *gray vignette*
  (modal (182,178,171)) where the bundle's `background.svg` and the
  store show cream (254,245,228). icon.svg's radial gradient ends in
  `stop-color="none" stop-opacity="0"` — the invalid-but-tolerated stop
  the build-svg-icons header names — which Chrome interpolates toward
  transparent black; the bundle spells the same stop as `#eb9a00` at
  opacity 0. **Flat defect, worth fixing.**
- **hark 41.55** — same plate ((244,232,223) both); the flat's arcs are
  8% larger (109×156 vs 100×144) and more saturated ((167,37,31) vs
  (154,48,38)). Store = glass at 0.6. Flat wrong, mildly.
- **overcast 30.89** (3/5+s) — the flat's disc is (255,255,255); the
  master's is (255,243,232). The bundle's `Background Circle.svg`
  declares `#fff` too: the cream is the light rendition's glass
  (default `glass-specializations` true) letting the orange canvas
  through. The store artwork agrees with the master (17.7 vs 30.4).
  **Material**, and a reminder that material moves color, not only
  shading.
- **spotify 35.38** — same artwork; the plate is declared
  `color(display-p3 .0941 .0784 .0745)` = (25,20,19) on the flat but
  `gray:0` (automatic-gradient) in the bundle, and reads (5,5,5) on the
  master. A 20/255 plate mismatch on a near-black, plus the
  automatic-gradient lift. Minor, but a declared-fill disagreement.
- **pocketcasts 40.83, tunein 37.58, podcastrepublic 40.74, moonfm
  40.91, spotify 35.38, castamatic 25.67, sodes 24.67** — decanted,
  same artwork (overcast and apple above);
  specular groups, automatic-gradient canvases and glass glyphs. The
  material band.
- **14–28 with no material** (podimo, audacy, podverse, snipd,
  iheartradio, listennotes, castbox, playapod, playerfm, fountain,
  audible, podbean, truefans) — raster-recreation drift: a plate hue a
  few levels off, a gradient flattened to a solid, sub-pixel glyph
  registration. Same picture.

### Verdict

- The glass material costs **25–55** central RMSE (256, 60% crop) on
  identical artwork; the no-material floor is **≤ 1.7** (vector-for-
  vector) to **≤ 5** (raster re-drawn as a vector). Whole-frame RMSE
  carries a constant **6.5%** mask disagreement worth 16–31 on its own;
  rank on `central`.
- **15 of 67 pairs show different artwork**, all above 55, and in every
  one the flat `icon.svg` is the stale or wrong side: for 13 of the 14
  that are on the App Store the glass master equals the currently
  shipped icon to ≤ 1.9 (podurama's bundle is the Android adaptive
  icon, 25.0 from the store and still 3× closer than the flat;
  gpodder's bundle is the project's official SVG). Causes: previous generation of the brand icon (deezer,
  gpodder, pandora's fill, amazonmusic, ivoox, rssradio's placeholder),
  inverted plate/glyph (metacast, soundcloud), a different plate
  (goodpods), a different rendition (podcastguru), wrong brand red
  (youtubemusic, and youtube below the band), glyph scale or
  registration (siriusxm, podcastapp, anytimeplayer, podurama, hark).
- Two flat defects below the band worth a fix: spreaker's
  `stop-color="none"` vignette and the youtube/youtubemusic red.
- Nothing was repaired in this pass. Follow-up: rebuild the 15 flat
  icons from their bundles (the `icon-to-flat-svg` route for vector
  bundles; `ipatool`/vector re-sourcing for the raster ones), then
  re-run the instrument — each should drop into the no-material floor
  (≤ 5) since none of the 15 bundles carries material.

### Repaired: the three flat defects below the band (2026-09-13)

The four declared-color defects the audit named are fixed. None of the
four bundles is built from `icon.svg` (three raster-sourced, spotify
decanted), so no bundle was rebuilt and no recipe moved; only the flat
facet changed. Before → after, same instrument, `--only`:

| platform | central | frame | change |
| --- | --- | --- | --- |
| spreaker | 46.59 → **21.30** | 47.42 → 34.45 | `stop-color="none"` → `#EB9A00` |
| youtube | 39.79 → **30.56** | — → 42.72 | red → `#FF0033` |
| youtubemusic | 98.24 → **91.66** | 82.26 → 79.31 | red → `#FF0033` |
| spotify | 35.38 → 36.06 | 38.18 → 37.67 | plate+glyph → `#000` |

**The red is measured against Apple, not inferred.** The ledger's claim
rested on the bundle's own `glyph.png`; that asset is untagged sRGB and
reads (255,0,51) across 377,566 px, but an asset cannot vouch for
itself. Apple's *live* artwork was fetched through the iTunes lookup
API (`itunes.apple.com/lookup?id=544007664` / `1017492454`,
`logo_youtube_2024_q4_color` and `logo_youtube_music_2024_q4_color`)
and measured: both are untagged sRGB with a modal red of exactly
**(255,0,51)**, 91,897 and 100,934 px. The flat's `display-p3 1 .0039 0`
/ `display-p3 1 0 0` clip to (255,0,0) in Chrome, so the flat was the
wrong side. youtubemusic stays stale on its disc scale — the red was
only half its defect.

**spotify is the exception that teaches the rule: do not arbitrate a
declared color with RMSE against a materialized master.** Its plate and
waveform were declared `display-p3 .0941 .0784 .0745` = (25,20,19); the
bundle declares `gray:0` and Apple's live store icon is modal (0,0,0)
over 126,414 px, so `#000` is the right declaration on provenance. The
master, however, reads (3,3,3)–(6,6,6) in the central crop and (9,9,10)
at the plate — the automatic-gradient lift — which sits *between* the
two candidates. Central RMSE therefore rose 0.68 while frame fell 0.51,
a wash; what actually improved is the mean channel error, |Δ| 5.1 →
0.7 (from −5.3/−5.4/−4.7 to +1.4/−0.4/+0.2). Same lesson as overcast's
cream disc above: material moves color, so on a material-carrying pair
the master is evidence about the *rendition*, never about what the
vector should declare. Provenance decides that.

**The break sharpened.** Before the repairs the distribution's largest
gap was 77.46 → 97.35 with 12 pairs above it; now it is 55.32 → 73.75
with **15**, i.e. the natural break has landed exactly on apple's
55.32 material ceiling. The 15 stale pairs are now cleanly separated
from the material band rather than straddling it — youtube and spreaker
had been sitting in the ambiguous zone because of these defects.

### rssradio: the downloaded "RSSRadio" is a different app (2026-09-13)

A Mac App Store copy of "RSSRadio" was inspected for a decant. **Do not
adopt its artwork, and do not retry this.** It is not the app this
catalog entry tracks.

| | catalogued entry | the downloaded app |
| --- | --- | --- |
| store id | 386600664 | 6758008388 |
| listing | Podcast Player - Video & RSS | RSSRadio |
| seller | Maple Media Apps, LLC | Mitsuhiro Hashimoto |
| first released | 2010-09-26 | 2026-01-23 |
| bundle id | — | `info.adolfoi.rssradio` |
| icon | centred symmetric arcs + dot, orange | radio-receiver illustration |

`platforms/rssradio/meta.json` points at `id386600664`. Measured on the
256 central crop: the catalogued app's LIVE store artwork matches our
shipped master at **1.90**, while the downloaded app's `light.png` is
**101.03** from that same store art and 100.89 from our master. Our
bundle is current and correct; the download is an unrelated 2026 app
that took the name — the podyssey.fm/podyssey.com pattern.

It has no `IconImageStack` either (`assetutil -I` over its wrapped iOS
`Assets.car`: 16 Icon Image, 4 PackedImage, 1 MultiSized Image, zero
stacks), so there was never a Liquid Glass icon to decant. Its
`tinted.png` is byte-identical to `light.png` (md5 a86be561…), the
CoreUI fallback the ipatool skill warns about; its `dark.png` is
genuine but belongs to the wrong app.

**Still open:** rssradio's flat facet (113.57) is the generic RSS feed
glyph — corner-anchored quarter-arcs — where the app's mark is centred
symmetric arcs with a dot below. The bundle is `appstore-artwork-split`
(raster), so there is no vector to convert; fixing the flat needs a
first-party vector from Maple Media. Separately, the catalogued app is
no longer *named* RSSRadio, which is a curation question for the
maintainer, not an artwork one.

### ivoox: flat rebuilt from first-party vector (2026-09-13)

`https://static-1.ivoox.com/img/icons/r25/logo_i_white.svg` is iVoox's
own asset and carries the whole current icon — plate plus figure mark.
Its plate is `#F45F31` = (244,95,49), the exact plate the audit
measured on the shipped raster, so vector and bundle are the same
generation before any fitting. Placed full-bleed (build-static applies
the squircle) with the mark at `scale(32/413)` = `.07748184`.

Facet drift **97.35 -> 0.56** central, mean channel delta
+0.0/-0.0/+0.1 — inside the vector-for-vector floor, and independent
evidence that the bundle is current. **Stale list 15 -> 14.** This is
the template for the remaining 13: a first-party vector, not a trace.

### The same-triple wrong-space plate law (measured 2026-09-13)

A recurring, mechanical flat-facet defect, found via soundcloud and
then swept for: **an `icon.svg` declares `color(display-p3 R G B)` whose
triple is byte-equal to its own bundle's `"srgb:R,G,B"` canvas fill.**
The numbers were transcribed out of the bundle and wrapped in the wrong
colour function, so Chrome converts P3 -> sRGB and paints a colour
neither side intended. It is not a rendering trap, it is a source
defect, and it is invisible to the eye at small sizes.

Detector — exact triple match between the two declarations, excluding
pure 0/1 components (those coincide by chance):

| platform | declared | should be | central |
| --- | --- | --- | --- |
| soundcloud | `p3 1 .3333 0` | `#FF5500` | 140.89 → 25.02 |
| audacy | `p3 .9961 .3137 0` | `#FE5000` | 14.39 → 11.43 |
| goodpods | `p3 .9882 .8588 0` | `#FCDB00` | 99.50 → 99.36 |
| playapod | `p3 .2627 .3216 .7176` | `#4352B7` | 26.13 → 26.03 |
| podimo | `p3 .4745 .298 .9725` | `#794CF8` | 14.68 → 14.31 |
| podurama | `p3 .9373 .1686 .4784` | `#EF2B7A` | 77.46 → 71.40 |

41 `icon.svg` files declare `display-p3` and 28 of those sit beside a
bundle declaring `srgb:`, but only these six share an exact triple.
**Rank the fix by mean channel error, not by RMSE** — audacy's green
mean went +9.5 → +1.2 for only 2.96 of RMSE, because a plate is a large
low-variance area. Two of the six (goodpods, podurama) stay stale: their
gap is a different plate and glyph registration, which colour cannot
reach.

**soundcloud also carried a registration offset**, and is the worked
example of separating the two causes. After the recolour, 25.02 of the
original 140.89 remained, and the diff was outline-only — interiors
matching, edges glowing, the signature of a similarity offset rather
than different artwork. Measured glyph bboxes at 1024: ours 816×365
centred (511.5, 511.0), the bundle's `glyph.png` 798×354 centred
(511.5, 520.5) — 2.2% wide, 3.1% tall, 9.5px high. Our left edge also
landed exactly on the `3.25` clip rect, so the leftmost bar was
clipped. The bbox-matching similarity `translate(.353 .6496)
scale(.97791)` took it to **7.44** with no path data touched.

The residual 0.8% aspect difference was deliberately NOT chased: `w`
and `h` ratios disagree (0.9779 vs 0.9699) because thresholding
antialiased thin waveform bars biases the height measurement, so
squeezing it out would fit the bias, not the artwork. **Stale list
15 → 13** (ivoox, soundcloud).
## PlatformBadge vs the static badge generator (measured 2026-09-13, `packages/icons`)

`@podlink/icons`'s React `PlatformBadge` and the static badge generator
(`scripts/build-static.ts`, `generateBadge()`) draw the same artwork two
different ways, and the component was wrong on both counts. The static
badges are the reference: they are what the website serves from
`public/badges/`, what the npm package ships in `static/badges/`, and
what `generateBadge()` has always got right.

**1. The viewBox.** Badge art is authored independently of `icon.svg`
and mostly carries a tighter viewBox. Of the 67 `badge.svg` files, 40
use `"8 8 24 24"` and netflix uses `"2 2 28 28"`; only 26 use the icon's
`"0 0 32 32"`. `generateBadge()` calls `extractViewBox(badgeIconSvg)`
and nests `<svg x=8 y=8 width=24 height=24 viewBox="${viewBox}">`.
`PlatformBadge` nested the content under `data.viewBox` — the ICON's —
and `resolveBadgeViewBox()` returned `data.viewBox` unconditionally
behind a docstring asserting badge and icon "in practice share the same
viewBox". They do not; the claim survived because nothing called the
function.

Rendering content drawn in `minX..32` into a `0..32` window scales it by
`width/32` about the origin and offsets it by `minX × 24/32`. Measured
on ink bounding boxes at 10× (240 px per 24-unit box):

```
spotify  "8 8 24 24"   180x180 vs 240x240   scale 0.750   +60 px, +60 px
youtube  "8 8 24 24"   180x128 vs 240x170   scale 0.750   +60 px, +51 px
netflix  "2 2 28 28"   100x180 vs 114x206   scale 0.875   (offset +15 px)
```

Codegen already computed the badge's viewBox and discarded it, so the
fix is to emit `badgeViewBox` / `badgeDarkViewBox` and have
`resolveBadgeViewBox()` walk the same fallback chain as
`resolveBadgeContent()`.

**2. The clip.** `generateBadge()` applies the squircle mask ONLY when
it falls back to `icon.svg`, because badge files already carry their own
clipping. `PlatformBadge` clipped whenever `shape !== 'square'`, so it
double-clipped self-clipped plates and clipped bare marks that are meant
to bleed. The source data splits cleanly, which is what makes the
generator's rule the right one — every `badge.svg` is one or the other:

```
26  viewBox "0 0 32 32"  + its own clipPath   plate (squircle or circle)
41  tight viewBox        + no clipPath        bare mark
```

The double-clip on plates was a visual no-op (a circle and an identical
squircle both sit inside the squircle), so only the bare marks were
actually damaged — but the rule, not the coincidence, is what should
hold. **`shape` is a public prop and this narrows it**: it now applies
only to platforms with no `badge.svg`. Since all 67 library platforms
ship one, it is inert in practice today, so the component warns in dev
when a caller passes it explicitly.

**Verification.** Component icon block vs the static badge's icon block
(the 24×24 box at (8,8), cropped out of the full badge), rasterized by
**headless Chrome — never librsvg**; see "The P3 reference-raster trap"
above. All 134 cases go onto a few tall pages, so the sweep is a handful
of Chrome launches rather than one per cell. Over 67 platforms × 2
themes, cases missing the static badge by rmse > 5 fall

```
before  109 / 134      after these two fixes  4 / 134      now  0 / 134
```

The 4 that remained were gpodder and podurama in both themes. They were
not a layout defect and — despite what this document said for a while —
not an svgo defect either; see "svgo in codegen" below for what they
actually were. Among the other 130 the largest residual was **3.71**,
pure sub-pixel edge antialiasing from the two different nesting depths.
Worst cases before the fix: podengine 169.47, podstation 166.26,
podfriend 154.25, listennotes 144.41, siriusxm 143.38, each landing
under 3.4 after.

All 134 now sit at **rmse 0.00**, at 24 px and at 240 px alike, measured
with both sides restated as standalone documents so the only variable is
the artwork. Stronger than the raster result: the two generators now emit
**byte-identical** artwork and root fill for all 134 cases, once the
differing id prefixes are normalized. Nothing is left for a rasterizer to
disagree about, so the 3.71 the earlier sweep saw is the ceiling on what
nesting depth alone can contribute — that part of the old measurement
stands.

The regression test (`src/react/badge-static-parity.test.tsx`) asserts
inner-viewBox and clip parity against `static/badges/<id>-<theme>.svg`
for every platform in both themes. It fails 45 of 72 on the viewBox bug
alone and 69 of 72 on the clip bug alone. It now also compares the
artwork itself and its root fill — placement parity is what let the
gpodder and podurama defect sit undetected behind a green suite.

### Two traps this turned up

**librsvg is not a renderer here, and that includes measuring.** The
first pass of this comparison used sharp/librsvg and produced 10 false
mismatches (icatcher rmse 175, metacast 229, podlp 213). librsvg does
not parse `color(display-p3 …)` and falls back to the inherited fill, so
the same paint renders **black** with no root fill and **transparent**
under `fill="none"`:

```
p3-red, no root fill      -> 0,0,0          (black)
p3-red, root fill="none"  -> 255,255,255    (nothing painted)
sRGB-red control          -> 255,0,0
```

That is the P3 reference-raster trap wearing a different hat: it made
the component's dropped root `fill` look load-bearing in files where it
is not. `generateBadge()` propagates the source's root fill onto the
nested `<svg>` and codegen did not carry it at all, so the divergence
was real in the code.

**The conclusion drawn here was wrong, and it cost a second
investigation.** This section used to claim that 0 of the 61 badge files
with a root fill had any drawable element depending on it — "every one
carries its own fill" — and so the divergence was inert. That came from
reading markup after librsvg had just burned us for trusting the wrong
oracle. Reading markup is the wrong oracle too: it is easy to see that
most elements carry their own fill and miss the few that do not.

Rendering answers it properly. Render every source file's content with
its root fill and again without it, and compare: of the 113 source SVGs
that declare one, **4 change** — gpodder and podurama, in `icon.svg` and
`badge.svg` alike, at rmse 47–55. Both draw paths that carry a `stroke`
and no `fill` of their own, so without the inherited `fill="none"` they
fill black. That is exactly the stroke-only case `CLAUDE.md`'s
root-`fill` convention exists for; it was not hypothetical and not in
the future, it was already shipping in two platforms.

Codegen now carries the fill (`rootFill`, `badgeRootFill`,
`badgeDarkRootFill` on `IconData`), `resolveBadgeRootFill()` walks the
same fallback chain as the content and viewBox, and both components put
it on the nested `<svg>` — the same element `build-static.ts` puts it
on. The lesson generalizes past this bug: **an inertness claim about
rendering has to be settled by rendering.**

**`:scope > defs` silently matches nothing on an SVG element in jsdom**,
even when the `<defs>` is a direct child. The first version of the clip
assertion used it and passed against the unfixed component; it had
already made the existing `PlatformIcon` square-shape test vacuous. Use
an explicit `children` check.

### svgo in codegen: acquitted, then removed anyway

This section used to be titled "svgo mangles two badges in codegen" and
it was wrong on the diagnosis. Keeping the record because the way it was
wrong is reusable.

**The claim.** Codegen ran stored content through svgo
(`preset-default`); `build-static.ts` did not. Rendering the source
`badge.svg` against the library's stored content showed gpodder at rmse
61.99 and podurama at 59.79, with everything else under 3. The `<g>`
count dropped 3 → 1 on gpodder, so `collapseGroups` looked obvious.

**The measurement that settles it.** That comparison moved two variables
at once: svgo ran, *and* `extractSvgContent()` dropped the root
`fill="none"`. Separate them — four cells, source as the reference, all
rendered in Chrome at 240 px:

```
                                  gpodder   podurama
svgo + fill dropped  (as shipped)   55.38      51.78
svgo + fill carried                  0.07       0.07
no svgo + fill dropped              55.38      51.78
no svgo + fill carried               0.00       0.00
```

svgo is not the variable. The damage is identical with it and without
it, and with the fill carried svgo lands at 0.07 — antialiasing. A
leave-one-out sweep over the 33 `preset-default` plugins codegen left
enabled agrees: on podurama the only one that changes the output at all is
`convertPathData`, which edits path data and cannot turn white into
black. `collapseGroups` was a real element-count change and a visual
no-op — a coincidence that looked like a cause.

The actual cause is the dropped root fill; see "Two traps" above.

**So why remove svgo.** With the fill fixed, svgo was no longer
*breaking* anything, but it was still the only reason the library and
the static files carried different bytes for the same artwork — two
generators, two pieces of markup, drift by construction. That drift is
what forced this investigation to first establish which divergences were
even real. Measured over all 142 source files:

```
config                stored   gzip    worst vs static @24px   @240px
preset-default       209786  52373                     9.23      7.63
floatPrecision 4     216707  54471                     0.67      3.86
floatPrecision 8     224581  56106                     0.66      3.86
convertPathData off  225040  56376                     2.58      0.79
no svgo              226451  56729                     0.00      0.00
```

Three things in that table decided it:

- **Nearly all the saving is one plugin rounding coordinates.** Drop
  `convertPathData` and svgo takes off 0.6% instead of 7.4%. The sources
  are clean exports — no comments, no `<metadata>`, no editor namespaces
  anywhere in the corpus — so there is no hygiene left for it to do.
- **The rounding is visible, not sub-pixel.** 9.23 at the 24 px a
  default 40 px badge actually renders its icon at. It gets *worse* at
  small sizes, because a fixed geometry shift costs proportionally more
  pixels there.
- **Precision does not buy it back.** The residual stops improving at
  `floatPrecision` 4 and sits at 3.86 even at 8, because other plugins
  restructure the markup too. Only removing svgo reaches 0.00.

What was left was 4.3 KB gzipped bought by degrading artwork, in a repo
whose entire pipeline exists to keep renders faithful. `iconDataMap` is
a single object literal and does not tree-shake, so that 4.3 KB is real
and it is paid by every consumer — it is the honest cost of this call,
and it is one line of `codegen.ts` to reverse if it ever stops being
worth it.

Codegen now reads source bytes and stores them. All 134 platform/theme
cases render the static badge's icon block at **rmse 0.00**, and the
parity test compares the artwork exactly rather than within a tolerance,
because there is no longer anything to tolerate.

**The reusable part.** A comparison across two pipelines with two
differences in it cannot attribute blame, however plausible the story
the diff tells. Both times this document guessed from markup —
`collapseGroups` because the `<g>` count moved, "every badge carries its
own fill" because most elements do — it guessed wrong, and both times
one factorial rendering sweep settled it in minutes.

## ictool ignores the group `shadow` property (measured 2026-09-13) — **PARTLY WRONG, SUPERSEDED**

> **Correction (same day).** The law below is too broad. ictool renders
> a group's shadow whenever the group contains a **glass layer**; it
> ignores it only when every layer is `glass: false`, which both of the
> controls below happened to be. See "The shadow renders — but only for
> glass layers" at the end of this file. The measurements below are
> accurate for the non-glass case and wrong as a general claim.

**A Liquid Glass group's `shadow` is inert in everything this repo
ships.** Asked whether jiosaavn's baked-in halo could be replaced by a
shadow generated by Icon Composer, the answer is no — not through our
delivery path, which is ictool-rendered rasters.

The property is real and 9 of our bundles carry it (17 groups, all
decanted): `"shadow": {"kind": "neutral"|"none", "opacity": <float>}`
at GROUP level, not layer level. Observed opacities 0.25–1.44, with 0.5
in 10 of 17 groups. But ictool never draws it. Control, on spotify
(which ships `neutral`/0.5), rendering at opacity **0 vs 3.0** — an
absurd out-of-range value chosen so any honoring at all would show:

| platform | rendition | md5 at op=0 | md5 at op=3.0 |
| --- | --- | --- | --- |
| iOS | Default | c61520a9… | c61520a9… |
| iOS | Dark | d7f1eef5… | d7f1eef5… |
| macOS | Default | c61520a9… | c61520a9… |
| macOS | Dark | d7f1eef5… | d7f1eef5… |
| watchOS | Default | bfde6e30… | bfde6e30… |
| watchOS | Dark | bfde6e30… | bfde6e30… |

Byte-identical in all six. A sweep over jiosaavn's own group
(none/0/0.25/0.5/0.75/1.0/1.25/1.5) likewise produced one md5,
3272bbfe…, for all eight. The shadow is evidently applied by the live
OS icon compositor, not by the export path. **Do not tune it, and do
not remove baked artwork in the expectation that ictool will replace
it** — the render would simply lose the effect.

### jiosaavn specifically: it is a GLOW, and the asset is a keying artifact

Two separate findings, both measured:

1. **What is around the disc is not a shadow.** Radial profile of the
   App Store artwork outside the disc (annulus means, canvas declares
   (38,41,52)): at +15px (31.4, 51.6, 57.1), +50px (34.1, 50.1, 57.1),
   +85px (35.9, 48.0, 56.4), +120px (37.1, 45.5, 55.0), decaying to the
   flat canvas by ~+190px. Green is **+10.6** and blue **+5.1** over the
   canvas while red is **−6.6 under** it: a teal outer glow in the
   disc's own hue. Confirmed by trying the alternative — a black
   Gaussian drop shadow swept over dy 30/40/50 x sigma 24/34/44 x
   opacity .35/.5/.65 scored 8.53–10.92 against the store art, every
   one WORSE than the 7.45 of no shadow at all, and monotone in both
   opacity and offset. There is no dark shadow to reproduce.

2. **Our `glyph.png` is a background-keying artifact, not artwork.**
   It is 47.2% fully opaque and only **0.3% partial alpha** — a soft
   glow keyed to transparency would be mostly partial. Its opaque bbox
   is 801x813 at (548,557) against the disc's 658x658 at (511.5,511.5):
   a ragged, hard-edged blob of near-canvas navy, offset down-right.
   The disc itself is untouched and exact — 279,524 teal pixels,
   658x658 at (511.5,511.5) in BOTH our asset and the live store
   artwork — so only the keying was botched.

Despite looking wrong, the blob scores **2.29** against the store art
(820px central crop, composited on the canvas) because its near-navy
body approximates the glow out to ~85–120px; it then cuts off where the
real glow keeps going. Masking the disc clean and shipping no glow
scores **7.45** — worse. So the blob is currently the better of the two,
and removing it is a regression unless the glow is rebuilt.

**If it is rebuilt, model a tinted outer glow against the measured
profile above — not a drop shadow, and not via `shadow`.**

### The shadow `kind` enum: it is `layer-color`, UI-labelled "Chromatic" (2026-09-13)

> **Correction:** the naming below is right — Icon Composer's Shadow
> menu reads Neutral / Chromatic / Off and "Chromatic" serializes to
> `layer-color` — but the "draws neither" conclusion is wrong for glass
> layers. See the end of this file.

Looking for a chromatic shadow — one tinted by the layer's own colour
rather than a neutral grey — the value is spelled **`layer-color`**.
From `IconComposerFoundation`'s serialized enum (adjacent to the
`IconComposition.Group.Snapshot` Codable keys), the wire values are:

    "kind": "neutral" | "layer-color" | "none"

with a fourth Swift case `automatic` that has no serialized spelling
beside the other three. These are read out of the framework's string
table, so they evidence the FORMAT; they are not a claim about
rendering, which is measured separately below.

`shadow-specializations` is also a supported key, so a shadow CAN vary
by appearance — a dark-mode-specific shadow is expressible. The full
specialization set the framework carries:

    asset-mirroring, blend-mode, blur-material, fill, glass, hidden,
    image-name, lighting, opacity, position, refractivity,
    refractivity-depth, refractivity-strength, shadow,
    specular-highlight-placement, specular, translucency

**Nothing reachable on this Mac uses either.** Across every `.icon`
bundle on disk — our 70, the 24-bundle decanted corpus, and the two
apps that ship their authoring source (`Cloudflare WARP.app`,
`NPR.app/Wrapper/one.app/AppIcon.icon`) — all 33 shadowed groups
declare `neutral` (32) or `none` (1). Zero `layer-color`, zero
`shadow-specializations`. There is no worked example to copy.

Note for future surveys: a regex of `"kind" *: *"[a-z]*"` silently
MISSES `layer-color` — the hyphen is outside the class — and Apple's
own exporter spaces the key as `"kind" : ` with a space before the
colon (NPR's source does this; ours do not). Match `[a-z-]` and allow
the space.

**It would change nothing for us in any case.** The earlier control
varied only `opacity` at `kind: neutral`; extending it across the kinds
on jiosaavn's group, with the blob masked off so a generated shadow
would be visible against a flat canvas:

| kind | opacity | md5 | vs store |
| --- | --- | --- | --- |
| (absent) | — | 3272bbfe04 | 7.45 |
| none | 0.5 / 1.5 | 3272bbfe04 | 7.45 |
| neutral | 0.5 / 1.5 | 3272bbfe04 | 7.45 |
| layer-color | 0.5 / 1.5 | 3272bbfe04 | 7.45 |
| automatic | 0.5 / 1.5 | 3272bbfe04 | 7.45 |

One md5 for all nine. ictool accepts `layer-color` and `automatic`
without complaint and draws neither.

The irony is that `layer-color` is precisely the right SEMANTIC for
jiosaavn: its halo is a teal glow in the disc's own hue (measured
above), which is what a layer-coloured shadow describes. Apple's live
compositor would draw it; our raster path never will.

### Podcasts-decant.icon: no chromatic shadow, and where "chromatic" came from

`~/Developer/recomposer/Podcasts-decant.icon` is Apple's own Podcasts
icon decanted from the system catalog, and it is byte-for-byte the
source of our `platforms/apple/ApplePodcasts.icon` (same keys, same
three SVG assets). Its shadows are **three `neutral` groups** — 0.84,
1.44, 0.4. No `layer-color`, no `shadow-specializations`. There is no
chromatic shadow in it to copy.

**"Chromatic" in the recomposer notes means chromatic ABERRATION, not a
shadow kind.** Measured there from ground-truth renders: a chromatic
meniscus glow at each disk-edge crossing inside the person, additive
**~(+20,+20,+6)** at the inner-disk edge and **~(+23,+18,+26) violet**
at the outer-disk edge, with ~5x flattened contrast and no geometric
displacement. That is glass edge fringing, a different phenomenon from
`shadow.kind` entirely.

**Apple's dark variant gets its colour from layers, not shadows.** The
shadow stays `neutral` in every appearance; the dark look is four
specializations working together — `fill-specializations` turn the
person light purple (`display-p3:0.876,0.668,1.0` ->
`0.783,0.548,1.0`) and the circles brighter purple,
`opacity-specializations` go 0.95->1, 0.18->1 and 0.17->0.91,
`blend-mode-specializations` swap `plus-lighter`->`normal`, and
`translucency-specializations` 0.36->0.5/0.45.

**Independent corroboration that ictool is the odd one out.** The
recomposer isolated Apple's rendered drop shadows by differencing layer
renders: cast **~25 px downward, blurred sigma ~14**, peaking 22 px
below the bottom edge, gone by ~60 px, none above; circle2 peaks at
-3.7/255 and circle1 at -1.0, **a 3.6:1 ratio matching the decanted
opacities 1.44 : 0.4**. So `neutral` shadows are real, and their
`opacity` maps linearly onto rendered darkness — the property is not
vestigial, ictool's exporter simply omits it.

Its ground truth was captured from the SYSTEM renderer
(`quicklook-capture/Podcasts-QuickLookRendering-{2048,4096}.png`,
`QuickLookThumbnailing-1024.png`), not from ictool. **That names the
path to shadow-accurate renders if we ever need them**: QuickLook
capture of an installed icon, not `ictool --export-image`. It is a
different pipeline, not a flag.

## The shadow renders — but only for glass layers (measured 2026-09-13, CORRECTS the entries above)

**I was wrong earlier today.** Two entries above conclude that ictool
ignores a group's `shadow` outright. The real law is narrower:

> **ictool renders a group's shadow if and only if the group contains a
> layer with `glass: true`.** With every layer `glass: false`, the
> shadow is not drawn at all and neither `kind` nor `opacity` has any
> effect.

Both earlier controls — spotify and jiosaavn — are `glass: false`
bundles, so they measured the exception and I generalised it. The tell
was there to be read: of the 17 shadowed groups in this catalog, the
ones I sampled were exactly the non-glass ones.

**The evidence** is `~/Developer/recomposer/Podcasts-colorful_shadows.icon`,
a real authored bundle (Icon Composer's Shadow menu reads **Neutral /
Chromatic / Off**), which writes the chromatic kind through a
specialization:

```json
"shadow-specializations": [
  {"value": {"kind": "neutral", "opacity": 0.4}},
  {"appearance": "dark", "value": {"kind": "layer-color", "opacity": 4}}
]
```

That confirms two format facts empirically rather than from framework
strings: UI **"Chromatic" == `layer-color`**, and
`shadow-specializations` is how a dark-only shadow is expressed — the
Apple-dark-variant shape. It also calibrates the scale: the UI slider
read **100% at `opacity: 4`**, so the decanted 0.84 / 1.44 / 0.4 are
21% / 36% / 10%, and the range is NOT 0-1.

Renders at 1024, macOS, same bundle, only the dark spec changed:

| layers | dark shadow | Default md5 | Dark md5 |
| --- | --- | --- | --- |
| glass: true | `layer-color` @4 | 7a90b110 | **544ba938** |
| glass: true | `neutral` @4 | 7a90b110 | **e4664dae** |
| glass: false | `layer-color` @4 | — | 898a0ba0 |
| glass: false | `neutral` @4 | — | 898a0ba0 |

Default is identical across the first two (the specialization only
touches dark), the Dark renditions differ, and flipping the same bundle
to `glass: false` collapses both kinds to one render. Opacity is
continuous where it applies — with glass on, `neutral` at 0 / 0.4 / 2 /
4 gives four distinct md5s and `layer-color` another four, with the two
kinds agreeing only at opacity 0, which is correct because zero opacity
is no shadow either way.

Visually, `layer-color` is a drop shadow tinted with the layer's own
hue: on the purple Podcasts circles it reads as a purple glow.

### What this does and does not unlock for jiosaavn

It does NOT rescue the glow. Re-tested with the keyed blob removed and
the layer switched to `glass: true`, scored against the live store
artwork (the blob baseline is **2.29**, a clean disc with no glow is
7.45):

| glass | kind | opacity | vs store |
| --- | --- | --- | --- |
| false | layer-color | 4 | 7.45 |
| true | (none) | — | 7.74 |
| true | layer-color | 0.5 | 7.65 |
| true | layer-color | 1 | 7.88 |
| true | layer-color | 2 | 8.44 |
| true | layer-color | 4 | 9.88 |
| true | neutral | 2 | 8.52 |

Every combination is worse, and monotone in opacity. Two reasons, both
already in this ledger: ictool's shadow is **directional** — the
recomposer measured Apple's at ~25 px down, sigma ~14, none above —
while jiosaavn's halo is a radially symmetric glow; and `glass: true`
also restyles the disc itself with the glass material, moving it away
from the flat store disc. The keyed blob still wins on fidelity.

**The general lesson is the one that matters:** a group's shadow is
live for any glass group, so shadow settings on the 9 bundles that
carry them are not inert across the board — only on the non-glass ones.
Before concluding a property does nothing, vary the thing that gates
it, not just the property.

### deezer: both facets now carry Deezer's own wordmark-free heart (2026-09-13)

> **Superseded within the hour.** The section below planned to live with
> a permanent ~106 divergence because our flat is heart-only while the
> shipped icon carries a wordmark. That turned out to be unnecessary:
> **Deezer themselves ship a wordmark-free heart-only icon** — it is
> their DARK variant, `dark.png`, which has zero white pixels. Adopting
> it for both appearances gives the wanted composition with official
> artwork, and drift went **106.13 -> 5.45**. See the correction at the
> end of this section. The colour measurements below all still stand.

`platforms/deezer/icon.svg` is intentionally the heart mark ALONE. The
shipped app icon — and therefore the bundle — also carries the white
"DEEZER" wordmark below the heart. This is a maintainer choice: the
flat facet is wanted as a mark, not a lockup.

**Consequence: deezer will sit high on `audit-facet-drift.mjs` forever,
and that is correct.** It reads 106.13 central after the colour fix
below (was 147.42). Roughly 5% of the icon's pixels are wordmark
(55,897 white px of 1,048,576 in the store artwork), and the heart is
positioned differently as a direct result of the choice: the vendor
pushes theirs up to make room for the wordmark, ours sits near centre
where a mark-only composition belongs.

  our flat  heart 566x566 @(510.5,531.5)
  store art heart 603x603 @(512.0,424.0)   wordmark 55,897 white px
  our glass heart 605x606 @(512.0,423.5)   — bundle matches the store

**aspectD 0.00%**: the heart is the same shape in both, 6.5% smaller
and lower. Do not scale and shift it to match the master — that would
reproduce a wordmark-era composition in an icon that has no wordmark.

**Colours now follow Deezer, measured from their live store artwork**
(iTunes lookup 292738169): plate **(0,0,0)** over 771,596 px, heart
**(162,56,255) = `#A238FF`** over 190,442 px. Ours had these inverted —
a purple plate with a black heart — and the purple was a third
same-triple wrong-space case: `color(display-p3 .6353 .2196 1)` whose
triple read as sRGB is exactly (162,56,255), Deezer's heart purple,
but which Chrome renders as (176,45,255). Like siriusxm and hark, the
earlier sweep could not catch it because deezer's plate is a raster
(`light.png`), so there is no `srgb:` declaration in the bundle to
compare against. That makes three found only via the master.

### deezer, resolved: their dark variant IS the heart-only icon (2026-09-13)

The divergence note above is withdrawn. Deezer ships two full-bleed
rasters and they are not the same picture:

| asset | plate | heart | wordmark |
| --- | --- | --- | --- |
| `light.png` | (0,0,0) x780,312 | (162,56,255) 605x605 @(512.0,423.5) | 56,993 white px |
| `dark.png` | (0,0,0) x830,831 | (162,56,255) 620x620 @(511.5,530.5) | **none** |

Their dark icon has **no white pixels at all**: it is the heart alone,
enlarged and dropped back toward centre now that nothing sits under it.
That is exactly the composition wanted, drawn by the vendor, so there
was never a need to choose between "our composition" and "official
artwork" — they are the same thing.

**The bundle** is now one full-bleed layer, `heart.png` (the former
`dark.png`), shown in both appearances; `light.png` and the unreferenced
`glyph.png` are gone. `hasDark` flips to **false** and
audit-dark-status classifies it **native**, which is right: a
black-plated heart looks the same in either appearance. Source stays
`appstore-artwork` — it still is.

**The flat** keeps our vector, scaled onto the vendor's heart-only
composition: 566x566 @(510.5,531.5) -> 620x620 @(511.5,530.5), applied
as `translate(-1.4908 -1.6159) scale(1.09541)`. The registration was
already nearly right — our heart sat within 1 px of theirs on both axes
— which says our SVG was traced from this same wordmark-free artwork
and merely scaled down. Only the size was wrong.

**Facet drift 147.42 -> 106.13 (colour) -> 5.45 (composition)**, mean
channel delta +0.0/+0.5/-0.0. deezer leaves the stale list; 9 -> 8
pairs above the break.

The lesson worth keeping: before recording a divergence as permanent,
check whether the vendor already ships the variant you want. A
second rendition in the same bundle can be a different composition, not
just a different colourway — and here the "dark" asset was really the
mark-only lockup.

## The same-triple wrong-space law — closed (2026-09-13)

**The bug.** An `icon.svg` declares `color(display-p3 R G B)` whose triple
is an sRGB value in disguise: `display-p3 .6353 .2196 1` is (162,56,255),
Deezer's exact brand purple, written into the wrong colour function.
Chrome converts P3 -> sRGB and paints (176,45,255). The icon looks
approximately right, so nothing catches it by eye.

**The signature.** Every channel is an exact n/255. Before the sweep,
**164 of 168** `display-p3` declarations across 42 files carried it — a
real wide-gamut colour does not land on n/255 in all three channels 164
times running. The only four that did not were sodes'.

**Why it kept coming back.** The first detector compared `icon.svg`
against the bundle's declared `"srgb:"` fills. That works only when the
bundle DECLARES its plate; a bundle whose plate is a raster has nothing
to compare against. siriusxm, hark, deezer and metacast were all
invisible to it and were caught one at a time, by eye, over a day. Two
thirds of the cases found by hand came from that blind spot.

**The fix, in three parts.**

1. `pipeline/audit-declared-colors.mjs` decides it by measurement, not by
   reading markup. Per declaration: A = what Chrome actually paints
   (measured off a rendered swatch, not a colour-space matrix
   reimplemented here); B = the triple read as sRGB. Count master pixels
   near each. B present and A absent is the bug and B is the hex to
   declare; A present means consistent; neither means the facets draw
   different artwork, which is `audit-facet-drift`'s job. Construction of
   the bundle is irrelevant, so the blind spot is gone. `--write` rewrites
   only what the master contradicts.

2. **All 20 measurable bugs are fixed** (see the commit for the table).
   Catalogue facet drift: median 19.37 -> 14.31, q1 1.57 -> 1.21, q3
   37.52 -> 35.66. The audit now reports zero.

3. `validate.mjs` carries the cheap half as a **ratchet**: any
   `display-p3` declaration with the n/255 signature that is not in
   `pipeline/p3-allowlist.json` fails the build, with the sRGB hex it
   should be and the command to confirm it. The allowlist is seeded with
   the 111 declarations that existed after the sweep, so it cannot fail on
   current artwork — only on newly introduced ones. Verified by injecting
   `color(display-p3 .1333 .1216 .1216)` into netflix: validate failed and
   named `#221F1F`, which is precisely the hex that had been replaced.

**What is deliberately NOT claimed.** 45 declarations are indeterminate
and 11 live in `flat-svg*` bundles that are built from `icon.svg` and so
cannot arbitrate their own source. Those may still be wrong; there is no
evidence either way without external artwork, and guessing would be the
same mistake in the other direction. They are allowlisted as unproven,
not as correct.

**The transferable lesson:** a detector that reads DECLARATIONS can only
see platforms that declare. When a check keeps finding the same bug by
hand after it has supposedly been swept, suspect the sweep's reach before
suspecting the bug is rare.

### rssradio's flat is a generic RSS mark, by design (2026-09-14)

`platforms/rssradio/icon.svg` is a hand-drawn icon for **RSS as a generic
concept** — the corner-anchored quarter-arcs with a dot — not RSSRadio's
app icon. The bundle IS the app icon. The two facets therefore draw
different things on purpose, and rssradio's **113.57** is the instrument
working, not a defect.

It is now the first entry in `EXPECTED_DIVERGENCE` in
`audit-facet-drift.mjs`: still listed in the table and marked
`<- EXPECTED`, but excluded from the quartiles and the break count, so it
cannot be mistaken for a re-sourcing job. Excluding it moves the
catalogue median 13.12 -> 11.92 and q3 34.65 -> 30.89, which is the more
honest summary — one deliberately-different pair was dragging both.

**Do not "fix" this by drawing RSSRadio's mark into the flat.** The flat
is carrying the platform's `"rss"` alias, which nothing else in the
catalogue serves.

**Two loose ends this exposed, neither acted on.**

1. `BADGE_TEXT_OVERRIDES.rss` in `packages/icons/scripts/build-static.ts`
   — `{ small: "Get the", large: "RSS Feed" }` — is **dead code**. The
   override is keyed by platform ID and no platform has the id `rss`;
   aliases never reach it. The generated badge is `rssradio-{light,dark}`
   and reads "Listen on RSSRadio". Either a real `rss` platform should
   exist, or the override should go.

2. The entry is doing double duty, and its name no longer matches its
   target: `meta.json` points at `id386600664`, which the App Store now
   lists as **"Podcast Player - Video & RSS" by Maple Media Apps** (see
   the rssradio identity note above — the app now CALLED RSSRadio is a
   different developer's 2026 release). So one entry is simultaneously
   the generic RSS concept, a platform named RSSRadio, and a listing
   named something else. Splitting a generic `rss` entry from the
   platform would resolve all three; that is a curation decision for the
   maintainer, not an artwork one.

### spotify: the bundle glyph verbatim, at the bundle's own placement (2026-09-14)

Spotify's 36.06 was not the material band after all. Checked against
Spotify's official 2024 brand asset (`Primary_Logo_Green_RGB.svg`) with
both silhouettes normalised on the disc: the decanted bundle's
`Assets/icon.svg` IS that logo (IoU 0.9993, 450 px of 1000² off — Apple
CoreSVG re-export noise), while the old flat's mark was a different
drawing (IoU 0.922, 5.2% of the disc mismatched: bars a previous
generation, sitting ~1% of the disc low-right of the official ones).
The disc was also 810 px wide at 1024 against the master's 820
(101..920, exactly the bundle's 674 × 1.21958 at translation −1),
because the old flat had been fitted into a 76/96 box rather than
placed from icon.json.

Rebuilt per the icon-to-flat-svg route: the bundle path verbatim, the
layer's declared fill `display-p3 .118 .843 .376`, and the placement
computed from icon.json (`translate(3.125 3.125) scale(.03811188)`
— 100 pt top-left, 822 pt wide). Same instrument, `--only spotify`:

| flat | central | frame | meanΔ R/G/B | luma% | >40 |
| --- | --- | --- | --- | --- | --- |
| old (drawn mark, 76/96 box) | 36.06 | 28.35 | +1.4 −0.4 +0.2 | 100% | 11% |
| **bundle glyph, P3 green** | **2.90** | 13.59 | +1.4 +0.5 +0.6 | 99% | 0% |
| bundle glyph, brand `#1ED760` | 18.02 | 19.02 | −20.6 +3.4 −13.4 | 10% | 0% |

2.90 sits at the vector-for-vector floor; what remains is the specular
group and the neutral shadow (luma 99%, no >40 pixels) plus the two
masks' corner disagreement in `frame`.

**The green stays declared P3, on provenance, not on the score.** The
brand asset says `#1ED760` = (30,215,96) sRGB; the bundle declares the
same triple as `display-p3` (the same-triple signature — in Spotify's
own Icon Composer file), ictool clips it to (0,218,76), and Apple's live
store artwork (`itunes.apple.com/lookup?id=324684580`, 1024) reads
modal (0,~220,~80) over the same 821-px disc. So the icon Apple ships
everywhere is the clipped P3 green, and `audit-declared-colors` reports
the declaration consistent. The brand hex would be the *logo's* colour,
not the *app icon's*; it costs 18.02, chroma-driven (luma 10%). The
badge (`badge.svg`, the bare 24-unit disc) keeps `#1ED760` — it is the
brand mark on a pill, where Spotify's guidelines apply — but its glyph
is now the same bundle path as one knock-out fill: the bars are holes
that reveal the pill behind (as in the official logo), replacing the
old drawn `#181413` bars, placed `translate(8 8) scale(24/674)`. The `spotify/icon.svg` allowlist
entry is gone: the verbatim `.118 .843 .376` is not an exact n/255
triple, so the ratchet does not see it.


### build-svg-icons cannot split a GRADIENT plate (2026-09-14)

`splitBackground()` lifts up to three full-bleed rects into the canvas,
but `parseColor()` returns null for `fill="url(#…)"`, so it stops at the
first gradient-filled plate. With that rect still covering the canvas,
glyph coverage exceeds 0.65 and the split is refused as
`knockout-or-leftover-bg` — the bundle ships unsplit as `flat-svg`, a
full-bleed layer that hides ictool's dark canvas, so the Dark rendition
is the light one. rss (a vertical #FA9C39 -> #E26C2D plate) hit this;
metacast would have too.

The correct output for such a flat is exactly what the builder already
produces for a solid plate, just with two canvas stops: the gradient as
the canvas `linear-gradient` (orientation start (0.5,0) -> stop (0.5,1)
matches a vertical SVG gradient), the standard `gray:0.192 -> 0.078`
dark specialization, and the glyph as a bare SVG layer with NO
opacity-specializations. The auto-tint law then does the rest — measured
on rss: the dark arcs read (226,108,45) and (249,156,58), the gradient's
own two stops sampled per-pixel, with facet drift **1.29**. Built by
hand for rss and metacast; the builder should learn to do it.

**Resolved (measured 2026-09-14).** `splitBackground()` now resolves a
plate's `fill="url(#id)"` through `resolveGradientFill()`: a
`<linearGradient>` with exactly two opaque stops at offsets 0 and 1
becomes the canvas `linear-gradient` `[top, bottom]`, both stops
converted through the same `parseColor()` as solid plates (hex and
`color(display-p3 …)` alike). Stacked plates: the loop lifts in
document order, so the topmost opaque plate wins and the ones fully
covered beneath it are discarded (rss's solid #F18935 under the
gradient). The gradient's `<linearGradient>` def is dropped from the
glyph SVG once nothing references it — the emitted `Assets/icon.svg`
is byte-identical to the hand-built one.

What it refuses, with a reason (`unsplittable-gradient-plate: …`)
instead of a guess: >2 stops, stop-opacity ≠ 1, offsets other than
0/1, `gradientTransform`, `href` inheritance, radial gradients, and —
the one that matters most — any geometry that is not vertical and
full-height. That last refusal is the fill-orientation law, re-measured
today with the fill-only instrument: bundles whose canvas gradient
declares `orientation` diagonal (0,0)→(1,1), horizontal
(0,0.5)→(1,0.5) and vertical (0.5,0)→(0.5,1) render byte-for-byte
alike in ictool (corner samples 217,46,38 top / 14,0,229 bottom on all
three), while Chrome renders the three SVG equivalents differently. So
only a top→bottom SVG gradient maps honestly onto the canvas; a
reversed vertical (y1=H→y2=0) is lifted with the stops swapped;
horizontal/diagonal/kinked plates stay full-bleed layers rather than
ship a wrong gradient. A monochrome-dark glyph over a gradient plate
gets its twin tinted with the mean of the two stops (a flat recolor has
one colour to give); no platform exercises that yet.

Verification, rss rebuilt from scratch (liquidGlass cleared, bundle
removed, `--only rss`): splits (`ok rss (flat-svg, rmse 2.64)`,
`split rss: split`); the emitted `RSS.icon/icon.json` and
`Assets/icon.svg` are byte-identical to the hand-built bundle (`git
diff` empty), canvas stops `srgb:0.98039,0.61176,0.22353` →
`srgb:0.88627,0.42353,0.17647`, single bare SVG layer, no
opacity-specializations. `build-assets --only rss` → `ok rss (+dark)`,
`hasDark` restored; `audit-facet-drift --only rss` → central **1.29**.
Pixel tally of the regenerated `rss-dark.png`: 0 near-white pixels;
34,973 within 3/255 of (226,108,45) and 34,773 within 3 of
(249,156,58) — the dark arcs read the gradient's own stops, auto-tinted
per-pixel. Old recipes unchanged: podstation (white plate, dark twin)
and stenofm (P3 plate) rebuilt before and after the change give
byte-identical bundles (icon.json md5 7bffda3c… and cfe5d6b0…
respectively, Assets identical).

### build-svg-icons cannot twin a MIXED-TONE glyph (2026-09-14)

goodpods' official mark is `#333` strokes with `#fff` ear-cup fills. The
splitter lifted the solid `#FCDB00` plate correctly, then produced NO
dark twin: the glyph is not near-white, so the auto-tint gate does not
apply, and it is not monochrome-dark, so `needsWhiteGlyph` does not
fire either. It fell between the two rules and shipped as a single bare
layer — which on the dark canvas put `#333` strokes on a `#333` plate:
38,162 px of (51,51,51) rendered invisible, with only the white fills
left floating. Measured before the fix, not assumed.

The correct output is the metacast structure, built by hand here:
`icon-dark.svg` as a twin layer swapped in by opacity-specializations,
and — for a strict swap — the dark canvas pinned to the mark's own
colour (`srgb:0.2,0.2,0.2` = #333333) rather than the standard grey
pin. The twin's colours are a MAINTAINER choice, not `retintDark()`'s
output: the dark version carries no yellow at all — the `#333`
strokes become `#fff` and the `#fff` ear-cup fills become `none`, so
the plate shows through them. (A first cut used retintDark's answer,
#333 -> #FCDB00 with white kept; it was rejected as still yellow.)
Result: light plate (254,220,0) with (51,51,51) strokes; dark plate
#333 with white strokes and open cups; facet drift **99.36 -> 1.29**
(light only — the audit does not score dark).

The gap is narrow and the fix is mechanical: when a split glyph has a
dark component (any fill retintDark would touch) AND a light component,
emit the retintDark twin instead of nothing. The white-fill-only and
dark-only cases are already handled; only the mixture is not.

### The dark-icon compromise does not transfer to badges (2026-09-14)

A Liquid Glass icon's dark rendition is a negotiated thing: the app's
brand meets Apple's dark-mode convention, and the result can be a
recolour the brand would never ship on its own (goodpods' dark icon is
white line-art with no yellow at all). A **badge** carries no such
constraint — it is the brand's mark on a pill — so its dark pill should
show the same mark as its light one. goodpods briefly had a
`badge-dark.svg` derived from the dark icon; it was wrong and is gone.
Rule: derive `badge-dark.svg` from the BRAND, only when the mark itself
needs a different colour to read on black; never from the icon's
dark-mode compromise.

### pandora: the wave fill is not a vector flat; the flat is Pandora's own black variant (2026-09-14)

Pandora's brand kit (`PANDORA_AllBrandAsseets`, March 2020) ships the app
icon as Illustrator EPS — DOS-EPS binaries with an `%AI9_DataStream`, no
SVG. Converted with ghostscript -> `pdftocairo -svg`. Two findings:

1. **The wave-filled P is the App Store icon, exactly.** Rendered, its P
   is 522x620 centred (542.5,511.5), aspect 0.8419 — byte-for-byte the
   master's P box, aspectD 0.00%, identity transform at scale 32/1000.
2. **It cannot be a flat.** After svgo it is 157 paths averaging 17 KB
   of `d` each, 117 clipPaths, 39 gradients carrying **6,141 stops** — a
   flattened gradient mesh, 2.7 MB of path data. The catalogue's flats
   are 0.5–8 KB. Any reduction that made it small would be a redrawing
   of the art, which the doctrine forbids.

So the flat uses Pandora's own **monochrome app-icon variant**
(`Pandora_App_Icon_Black.eps`: white plate, P in #100F0D) — official,
501 bytes, same geometry. Facet drift 103.70 -> **105.27** and it will
stay there: the remaining gap is entirely the fill, recorded in
`EXPECTED_DIVERGENCE` with these numbers as the falsifiable reason.
Badge: black P for light, and — because black cannot read on a dark
pill — the kit's white P for dark, the one case the badge rule permits.

### podcastguru: the app bundle's own vectors are the pale design (2026-09-14)

Podcast Guru 1.0.38 (ipatool, `com.reallybadapps.podcastguru`): no
`IconImageStack`, so no Liquid Glass icon yet, and the App Store icon is
still the saturated black-outlined raster — byte-identical to the
`light.png` we shipped (RMSE 0.00). But the catalogue carries 31
`Vector` assets, and among them the app icon ITSELF as vector PDFs:
`iconAppIconWhite.pdf` / `iconAppIconDark.pdf` (140- and 115-point
boxes) plus the stacked logos. Carved out of the `.car` by `%PDF-` /
`%%EOF` offsets (CoreUI keeps the PDF verbatim under "Preserved Vector
Representation") and rendered with pdftocairo.

**Every vector in the bundle is the pale translucent-petal design** —
the version the brand shows everywhere except the iOS store tile. By
the maintainer's criterion (in-app vectors are the leading indicator of
brand direction) the saturated raster is the outlier, so the bundle now
follows the vectors: `light.png` from `iconAppIconWhite.pdf`,
`dark.png` from `iconAppIconDark.pdf` — the developer's own dark-UI
variant, stronger petals, same framing (petals 85.1% of the plate,
centred within 1 px in both). Source `catalog-artwork` ->
`official-artwork`. **Correction:** a first render showed both
variants on a white plate and this note called it "shipped as
authored". It was not authored — it was pdftocairo's default white
PAGE background; the SVG conversion of the same PDF is 54.5%
transparent with no plate path at all. Rendered with `-transp`, both
layers are transparent-backed and the canvas supplies the plates
(white light, `gray:0.192 -> 0.078` dark), so the dark rendition is
properly dark-plated. Lesson: a rasterizer's page background is not
artwork; check the vector's own paths before attributing a plate to
the vendor.

The PDFs do not convert to clean SVG — pdftocairo turns the petals'
transparency groups into an `<image>` soft mask plus filters (18 in the
dark file), and ictool drops filters — so they ship as pixels, and our
existing flat (a pale rendition drawn before this evidence existed)
stays as the vector facet: it measures **8.97** whole-frame against the
official vector and its petals register to it at -0.16% / 1.5 px.
Facet drift **115.55 -> 13.37**, the raster-recreation band; the
residual is petal-blend colour (mean -5.6/-3.4/-6.5), not geometry.

### podurama: Liquid Glass rebuilt from our SVG; diagonal plate is unliftable (2026-09-14)

The official adaptive-icon raster places its glyph right and low and
oversized (the audit's 34 px / 30 px offsets and 5.9% aspect gap); the
maintainer judged it a mistake and chose our SVG's drawing, scale and
position for the bundle. Built through build-svg-icons: light passes
at RMSE 4.65, but the split is refused —
`unsplittable-gradient-plate: stop 0 at offset .5` — correctly: the
plate is a DIAGONAL gradient (0,0)->(32,32) whose first stop sits at
offset .5, and neither the diagonal nor the mid-offset can be a canvas
gradient (fill-orientation law). So the twin is hand-built: the light
layer is the whole flat, plate included; the dark layer is the glyph
alone in the former plate colour #EF2B7A on the standard gray pin —
which is precisely what the old adaptive-icon `glyph-dark.png` was
(modal (239,43,122)), so the dark rendition's convention is unchanged.
Source adaptive-icon-split -> flat-svg-split. Facet drift 71.40 ->
**1.22**; dark glyph measured (239,42,122).

### youtubemusic: registration, then a measured ring (2026-09-14)

91.66 -> 51.91 by the fit instrument's similarity (disc 704 -> 782 px,
`translate(-1.7710 -1.7710) scale(1.11080)`, aspect 0.00%). The rest
was not scale: the diff showed both edges of the white ring offset, and
a centreline scan put the master's ring at inner r 6.94 / outer 7.61
(32-space) against ours at 6.43 / 7.41 — thinner and further out. An
annulus is two concentric circles, so the radii were set to the
measured values (6.248 / 6.851 pre-transform; thickness 0.88 -> 0.603)
without touching any other geometry. **51.91 -> 5.36**, mean channel
+0.0/+0.8/-0.1. Measuring a primitive's radius is registration; it is
not redrawing.

### anytimeplayer: registered off the inner features (2026-09-14)

The Anytime repo (amugofjava/anytime_podcast_player) holds no vector of
the mark — its iOS 1024 icon is our shipped master at RMSE 0.19, the
only VectorDrawable is the launcher BACKGROUND, and `docs/apple.svg` is
the App Store badge — so this was a registration job. The fit
instrument could not measure it because the ring reads as bleeding off
the raw glyph.png; on the rendered master it does not (outer edge at
r 438.5 px, well inside 1024). Two measurement mistakes on the way,
recorded so they are not repeated: walking outward from the centre for
"the ring" hits the white play triangle first (a 21 px "ring"), and
fitting on that gave a 2x12 px "feature". Correct: find the ring from
the canvas EDGE inward on the centre row, then bbox the white triangle
strictly inside it. Triangle 501x588 -> 558x656, aspectD -0.17%, fit
`translate(-1.8981 -1.7248) scale(1.11377)`; the ring wanted ~2.5% more
than the triangle, so its annulus radii were set to the master's
measured 387.5 / 438.5 px, as youtubemusic's were. **73.75 -> 19.19**,
mean channel +0.0/+0.4/+0.7, diff a uniform hairline on every edge —
the raster-recreation floor for this pair, not chased further.

### The raster-recreation band: four rasters swapped for their vectors (2026-09-14)

The upper band of the stale list after the registration pass was six
pairs whose bundle layer is a raster of the same mark the flat draws:
downcast 47.09, antennapod 45.86, podcastaddict 35.66, podkicker 34.99,
globalplayer 34.65, youtube 30.56. Each was measured with
fit-flat-glyph first; the ones whose aspectD was ~0 (same drawing) had
their flat registered and then the raster layer replaced by that mark
as an SVG layer on the already-lifted canvas, so the two facets share
one file's geometry.

| slug | fit | change | drift |
| --- | --- | --- | --- |
| youtube | +3.99%, aspectD 0.57% | flat `translate(-0.6377 -0.6377) scale(1.03989)`; glyph.png -> bare SVG layer | 30.56 -> **0.73** |
| podkicker | +1.95%, aspectD 0.28% | same-triple stop `display-p3 1 .7216 .2941` -> #FFB84B (APK glyph reads 255,214,2 -> 255,182,72; badge's #FFD507 twin too); flat `translate(-0.2007 -0.3908) scale(1.0195)`; adaptive raster -> bare SVG layer | 34.99 -> **0.97** |
| podcastaddict | -4.23%, aspectD -0.15% | plate #FF7E00 -> #F4842D (the APK canvas); long-shadow stops from a linear fit along the APK glyph's own diagonal, #DB3721 -> #F5802C; mark registered `translate(0.6302 0.6152) scale(0.95773)` and the shadow band recomputed from the scaled circle (r 10.216, 45° tangents) so it still reaches the corner; dark twin = mark in #F4842D, which is exactly what glyph-dark.png held | 35.66 -> **0.91** |
| antennapod | (fit could not isolate — gradient plate) | rebuilt from the branding repo, below | 45.86 -> **5.76** |

**downcast keeps its raster.** aspectD -6.81% is not a shadow (the
App Store glyph's bbox is identical at alpha 8/128/250) — the App Store
icon draws a bolder D with different arc proportions. The flat's mark
turns out to be Downcast's own site logo (`downcastapp.com/images/
downcast-site-logo.svg`, Illustrator export, #E10000 disc + white
"D & Waves" — our path data is that file scaled 0.3225), so both facets
are official and they are different cuts of the mark. The bundle stays
on the App Store artwork, the leading indicator for the icon.

> **downcast plate ramp, then a drawn glyph (2026-09-14).** First the
> flat's #E10000 plate was replaced by the App Store artwork's eased
> vertical red ramp (background.png is uniform in x; the centre column
> fitted greedily to a 6-stop `linearGradient`, max deviation 1/255:
> #E60000 → #E50000 @.233 → #DE0000 @.48 → #D00000 @.719 → #BC0000
> @.935 → #B40000). Central **47.09 → 46.87**: plate RMSE 7.67 → 3.90
> but the glyph region stayed at 71, so the pair was entirely the two
> cuts of the mark. Then the site-logo glyph was replaced by a vector
> drawn to the App Store glyph's MEASURED geometry
> (`pipeline/downcast-flat/gen.mjs` holds every constant and emits the
> paths): 0.5-coverage crossings of the master's G channel (white on a
> G=0 plate), least-squares circles on each edge separately (rmse
> 0.06-0.08 px at 1024). The D is a stem + a true semicircle (r 146.4,
> tangent to the straight top and bottom edges) with r=9 outer corners;
> its counter a circle (r 84.28) clipped by two horizontal lines, r=9
> corners on the stem side and a 60 px fillet where the circle meets
> the lines. Each arc is an annulus (inner and outer circles fitted
> separately; centres differ by ~1.5 px) cut by two 45° lines, mirror
> images about y=512, with 10.5 px apex fillets and 8 px fillets at the
> inner junctions. Fillets are computed (offset-edge intersections),
> not hand-placed; the three radii were chosen by scoring Chrome
> renders against the master in windows around each corner. Trap
> recorded: a crossing instrument that pairs a sub-pixel position on
> one axis with an INTEGER index on the other puts every line and
> circle centre 0.5 px off on the fixed axis — the first render's cap
> lines were "0.6 px off" until both axes used pixel centres, after
> which the canvas centre read exactly 512 and the bottom caps mirrored
> the top ones. Rendered edges now sit within 0.3 px of the master's;
> the master's remaining partial pixels are its squircle rim highlight,
> not the glyph. Central **46.87 → 1.14**, frame 34.94 → 13.34,
> `flatSource` official → drawn (the site logo was a different cut of
> the mark). badge.svg takes the same glyph paths at the same
> coordinates and the same plate ramp under its circle clip.


**globalplayer keeps its raster.** Registration already agrees (0.71%,
aspectD 0.18%); the 34.65 is the App Store artwork's glossy triangle
and darker blues against our flat gradient, and globalplayer.com's
sprite is loaded externally (no inline symbol) — no vector to swap in.

### antennapod: rebuilt from github.com/AntennaPod/branding (2026-09-14)

The branding repo's `Launcher Icon/ic_play_store.svg` renders at central
RMSE **5.70** against our APK-decanted master — it IS the launcher
window (the 108-unit adaptive icon cropped to its visible 512), and the
canvas we had already lifted is exactly its background gradient sampled
at that window (f 0.18298 -> 0.81355 of #00C8FA -> #364FF3 = #0AB2F9 ->
#2C66F4; the bundle's 0.03874,0.69822,0.97537 -> 0.17302,0.39982,0.95796
matches to 5 decimals, so it is untouched). `ic_composite_1024.svg` is
the full 108 bleed (mark at 67%, scores 66.55) and is not what any
launcher shows. Flat, badge (the official round logo is this window
clipped to a disc) and both bundle layers now carry the play-store
paths verbatim under one composed matrix
`matrix(0.47058 0 0 0.47058 -0.94105 -0.94103)` (path scale
1.0635851 x 3.7795276 x 1.8730429 x 32/512; mark centre lands at
x 15.99999). The dark twin fills both paths with the canvas gradient
expressed in path space — the same per-pixel tint the old
glyph-dark.png measured (24,146,247 at 42% height).

**Two ictool filter laws, measured on the way.** The official drop
shadow is `feFlood .35 -> feComposite in SourceGraphic -> feGaussianBlur
1.5 -> feOffset dy .748 -> feComposite over`. ictool does not support
feComposite: it rendered the whole mark as a blur (35.80). Rewritten as
a black 35% copy of the mark under a blur+offset filter (exactly
equivalent in Chrome), and then measured against Chrome variants of the
flat by ablation (each ictool render scored against Chrome renders of
the flat with the shadow removed / opacity 1 / lengths in root units /
no offset / no blur):

| layer structure | ictool matches |
| --- | --- |
| filter on a `<g>` (with `opacity`, or with `fill-opacity` on the paths) | the NO-shadow flat, 2.38 — **filters on `<g>` are dropped** |
| filter on each `<path>`, `fill-opacity=".35"` | the flat with σ and dy in ROOT units, 2.54 (vs 10.61 as-authored) — **primitive lengths are read in the root viewBox's units, the ancestor `transform` scale is ignored**; fill-opacity IS honoured (opacity-1 variant 20.23) |
| feMerge / feDropShadow forms | mangled, 35-39 |

So the bundle layer has the filter on the paths with stdDeviation and
dy pre-multiplied by the group scale (1.5 x 0.47058 = 0.70587,
0.748085 x 0.47058 = 0.35203), recorded in an XML comment in the file;
the flat keeps the official numbers because Chrome applies them in path
space. Facet drift 45.86 -> 35.80 (mangled) -> 11.55 (dropped) ->
**5.76**; the residual is ictool's blur kernel around every shadow
edge (widening the filter region gains only 0.65, not taken). This
refines the "partial SVG filter support" entry above: honoured
primitives are honoured on `<path>` elements, in root units. gpodder's
blur went raster before this was known; it is a candidate for an SVG
layer under the same compensation.

Stale list after this pass (67 pairs, pandora excluded): median 7.44
-> **5.36**, q3 19.19; everything above 30 is now either decanted glass
(apple, pocketcasts, podcastrepublic, moonfm, tunein, spotify — the
material band) or the two official-raster holdouts above.

### A badge for every platform, rasters included (2026-09-14)

Four active platforms had no badge because they have no `icon.svg`:
airshow, disctopia, queue, rssradio — their only artwork is the raster
bundle (App Store artwork), and the badge generator only walked
platforms with a flat. Rather than draw marks we do not have, each now
ships a `badge.svg` whose artwork is an `<image>` of the bundle's own
pixels (160 px PNG, base64, 17-39 KB per file), chosen by the badge
rule — the mark bare when it reads on both pills, plated when it does
not:

| slug | artwork | viewBox |
| --- | --- | --- |
| airshow | the split balloon (`glyph.png`) cropped to its bbox + 2% | `6.094 2.906 19.813 26.25` (bare) |
| disctopia | the split D (`glyph.png`) cropped the same way | `8.375 5.813 16.875 20.375` (bare) |
| queue | the light Liquid Glass rendition — the artwork is a single plate+mark raster | `0 0 32 32` (plated) |
| rssradio | the light Liquid Glass rendition — a white mark needs its orange plate on the white pill | `0 0 32 32` (plated) |

Bare crops keep their viewBox in the icon's 32-unit space, like the
vector bare marks ("8 8 24 24"), so the badge places them where the
mark sits in the icon. `build-static.ts` now walks platforms that have
either `icon.svg` or `badge.svg` and emits only what each has: 67
icons, 142 badges (71 platforms). `build-data.mjs` already derived
`hasBadge` from the file, so the site's badge facet, grid count and
"missing badge" category follow. Not extended: the npm package's
codegen still requires `icon.svg`, so `<PlatformBadge>` has no entry
for these four (its `IconData.content` is the flat icon and there is
none); the parity test walks the same set and is unaffected.

### disctopia: the black inside the D was plate, not mark (2026-09-14)

The appstore-artwork split cut `glyph.png` out of its black plate with a
HARD mask: every pixel is "mark over black" at alpha 255, including the
plate showing through the D's counters (112,634 pure-black pixels) and
the antialiased edges (an outer-edge pixel read 115,137,164,255 — a
mark colour premultiplied over black). So the counters painted black
in the Dark rendition and in the badge. Fix on the asset: the mark's
genuine colours all have max channel ≥ ~150 (histogram), so any pixel
under 140 is plate or edge; those are unpremultiplied from black
against the brightest mark pixel within 3 px (alpha = maxc/ref, colour
= p/alpha), pure black → transparent. 112,634 knocked out, 6,086 edge
pixels softened, gradient interiors untouched. Badge regenerated from
the same file.

### queue: hand-drawn from Boolean primitives (2026-09-14)

Maintainer's call — no vector exists, so the flat is drawn, but from
MEASURED primitives (1024-space fits, /32):

- disc centre (16,16) R **10.5** (extremes 176..847 → 672 px exactly);
- a CONCENTRIC hole r **3.125** (fit 511.6,510.9, r 99.9);
- a band of width **1.3** leaving the hole to the right (straight part
  y 17.67..18.97, measured 563..604 px) and bending down on a corner
  circle A=(21.25,22.72) r **3.75** — the band's inner edge (fit
  681.8,727 / r 117-120) and the lower-right lobe's rounded corner
  (right tangent 796 px, bottom tangent 847 px) are the SAME circle;
  the band's outer edge is concentric at r 5.05 (fit 5.12);
- the lobe's flat bottom runs along the disc's bottom tangent y 26.47.

The blue silhouette is one loop: corner circle from the band's tip
down to its bottom tangent, flat bottom to the disc's bottom point,
the disc round to where the band's outer edge exits, that edge back to
the straight band, the hole, the straight band, the corner circle out
to the tip (tip = disc ∩ corner circle, (24.85,21.66)). Gradient by
least squares over the blue pixels: #4069D5 → #AFC2F8 along 68.6°
up-right (model rms 17.8 — the artwork has shading beyond a plane).
Plate #F2F2F2 (the artwork's, and the hole colour: a true knockout).
Silhouette IoU vs the artwork **0.986** (first draft as a pure disc:
0.958 — the lobe is not on the circle). Facet drift **17.62** against
the App Store master, all shading (drop shadow, bevel, the darker
lobe; mean channel −0.8/−0.8/−0.9). Badge = the bare mark, viewBox
5.5 5.5 21 21 (knockouts show the pill, as the artwork's own dark
rendition shows its canvas), replacing the raster badge. The bundle
stays on the official artwork.

**Follow-up (same day): band flush with the hole.** The measured band
bottom (18.97) sat 0.155 above the hole's nadir (19.125), leaving a
notch where the band leaves the hole — the artwork has it (7 px at
1024) but the maintainer wants the band to read as a stroke that
continues the hole's outline. Two constraints fix every number: the
band's bottom edge sits ON the nadir (yb 19.125, top 17.825), and the
corner circle's bottom tangent stays ON the disc's bottom (26.5), so
rc = (26.5 − 19.125)/2 = **3.6875**, A = (21.25, 22.8125), outer edge
4.9875, tip (24.78, 21.75). Silhouette IoU 0.986 → **0.991**
(flat-only 734 px, artwork-only 17 at 512²); drift 17.62 → 17.98, the
shading term.

**Follow-up 2: the band's top edge is the artwork's.** With the bottom
edge pinned to the hole's nadir, the 1.3 width (measured on the
artwork's notched band) left the top edge 0.23 too low. The top edge
now sits where the artwork's straight band starts, 563 px → **17.594**,
so the band is **1.531** wide and its outer arc 5.219 (the artwork's
outer-edge fit was 5.12). The corner circle, tip and lobe are
unchanged. Silhouette IoU 0.991 → **0.9967** (253 flat-only px, 14
artwork-only at 512²) — the remaining error is the antialiased rim.
The maintainer's read of the artwork: a plain composition, no Liquid
Glass material; the Liquid Glass bundle keeps the official raster.

**Follow-up 3: the blue is a conic gradient cut by the band.** Ring
samples at r = 250 px read 176,196,249 at 3 o'clock and fall
MONOTONICALLY clockwise — 77 at the bottom, 112 at the left, 145 at the
top, 164 at 11 o'clock — with the only jump (176 → 49) sitting under
the band; the same angles at r = 150 and 320 read the same colours. So
colour is a function of angle, not distance, and the "darker lobe" is
just the dark end of the sweep (conic predicts 60,102,212 where the
lobe reads 62,102,210). Fit on 9,411 blue pixels at least 28 px from
any plate edge (emboss and shadow excluded): colour = a + b·θ, θ the
clockwise angle from a cut at 27° (inside the band's 20–31° angular
span, so the seam is hidden at every radius): **rms 1.37** against
17.78 for the best plane and 17.55 for the best radial; adding a radial
term moves it to 1.36 (slope −0.006/px, nothing); residual by θ decile
within ±1.8. Endpoints θ=0 (just below the band) **#3761D3**, θ=1 (just
above) **#BBCCFC**. SVG has no conic primitive, so the flat is 36
ten-degree wedges, each a linear gradient between its boundary colours
along the chord at r 8, overlapping 0.6° so no seam shows, clipped by
the mark (10 KB). The four spots the maintainer eyedropped, artwork →
ours: top 146,171,240 → 146,170,239; left 111,143,228 → 109,142,228;
right of the hole 175,195,248 → 177,196,250; lobe 60,102,213 →
62,103,213. Facet drift **17.98 → 6.6** (vs artwork 6.56, vs master
6.61); the heat map is now only the plate's emboss and its shadow.

**Follow-up 4: the `_m` id trap.** The conic wedges rendered as a full
unclipped disc on the site while the raw file rendered clipped in
Chrome. Cause: the wedges' clipPath was `id="m"`; build-static's
prefixIds turns that into `queue_m`, which is the generator's OWN
squircle mask id, so `clip-path="url(#queue_m)"` resolved to a `<mask>`
— not a clipPath — and the browser dropped the clip silently. Renamed
to `mark`, and `generateIcon`/`generateBadge` now throw when any
prefixed id equals the mask id, so the next "m" fails the build instead
of shipping unclipped.

**Follow-up 5: the cut must follow the band; the fan must reach the
lobe.** Two defects on the site after the conic landed. (1) A seam at
the hole: the cut was a straight ray at 27°, but the band's angular
span moves with radius — 30–83° at the hole's edge, 15–27° mid-radius,
31–34° at the lobe (table in the session) — so NO ray is hidden at
every radius (the intersection is empty by 5.4°) and the dark/light
seam surfaced just above the band at the hole. The two end wedges now
meet along the band's CENTRELINE (y 18.359 to x 21.25, then the arc of
radius 4.453 about A, then straight down to the fan's edge), which is
white at every radius; the 32 plain sectors run 50° → 370° and the end
wedges are bounded by that curve, colours from the same law (clamped at
the ends). (2) The lobe corner was plate: the fan's radius was 12 and
the lobe's rounded corner sits at r 12.27 from the disc centre. Radius
14. Central RMSE vs master 6.61 → **5.33**; no plate-coloured pixel
inside the mark (3 antialiased ones at 1024).

**Follow-up 6: the inner shadow, searched.** The residual inside the
Q was the plate's downward shadow on the blue (measured at the edges
in Follow-up 3's session: 60,90,167 just under a plate edge vs 74,108,
204 twelve px on). Modelled as an SVG inner shadow on the clipped fan
(flood → composite out of SourceAlpha → blur → offset → composite in →
merge over) and grid-searched in Chrome at 1024, scored as RMSE within
the mark against the artwork (`scratchpad/is/search.mjs`, 108 renders
over three passes). Plain: **6.46**. Coarse pass (dy/σ/opacity ∈
{.25,.5,.75}×{.25,.5,.75}×{.3,.5,.7}) pointed to the small corner
(3.90 at .25/.25/.3); the refined pass (dy .1–.3, σ .1–.3, opacity
.2–.4) bottomed at **dy .3, σ .3, opacity .2 → 3.67**, a flat optimum
(.25/.3/.2 → 3.71, .3/.2/.2 → 3.71); a third pass over shadow colour
(#000 vs #0A1E64 vs #1B3A9C) and opacity .15/.25 kept black and .2 —
every blue tint scored worse. Shipped in icon.svg and badge.svg; the
badge is the same file with the tight viewBox. Central RMSE vs the
master 5.33 → **3.76**; the heat map now shows only the plate's own
emboss, which is outside the Q and out of scope for the flat.

**Follow-up 7: the pillow emboss.** First, the bundle's guts: Queue.icon
holds two separate, fully opaque 1024 rasters (`light.png` 300 KB,
`dark.png` 629 KB) toggled by opacity-specializations — not one asset
re-lit by ictool. The blue Q is the same in both (145,170,239 vs
144,169,238; the same 108,126,175 shadow under the disc's top edge),
while the plate was re-rendered per appearance with its emboss re-lit:
up-facing plate edges read 255 on the 242 light plate (+13, clipped)
and 91 on the 50 dark plate (+41); down-facing edges 222 (−20) and 24
(−26). Vertical edges are symmetric (237 either side), so the light is
straight down. Modelled on the flat as two inner shadows on the
knocked-out plate — white offset DOWN (highlight on up-facing edges)
and black offset UP (shadow on down-facing edges), the plate oversized
to −4..36 so the canvas edge casts nothing — and grid-searched in
Chrome over plate pixels within 40 px of the mark
(`scratchpad/pe/search.mjs`, 90 renders). Plain plate **4.58**; the
shadow term dominates (opacity .1 beats .15/.2 by ~0.7); the highlight
is insensitive (2.06–2.19 across its sweep, opacity 1 always best —
the artwork clips it at 255). Optimum: highlight dy .3 / σ .15 /
opacity 1, shadow dy −.4 / σ .3 / opacity .1 → **1.21**. Flat only —
the badge is the bare mark and has no plate. Whole-icon central RMSE
vs the master 3.76 → **2.67** (vs the artwork 2.59), which is inside
the resampling floor's neighbourhood: the two facets now differ by the
Liquid Glass squircle and antialiasing, not by design.

### rssradio: drawn from the App Store glyph (2026-09-14)

RSSRadio had no flat and a raster badge. The App Store glyph
(`glyph.png`, the mark split from its plate) is four primitives, so
the flat is drawn from measurements rather than traced. Radial scans
about the dot: dot r **95** px at (511.5, 713.5); three concentric
strokes of thickness **50** at radial [181,230] / [316,365] / [450,499]
→ mid-radii **205 / 340 / 474** (pitch ~134.5), identical on both
sides to the pixel. Every arc vanishes at exactly **45.0°** from
vertical with a taper that is no single round cap: the caps ARE round
(zoomed, semicircular) but their tips align on the 45° line, so each
stroke ends at 45° − asin(25/r) — 38.0° / 40.8° / 42.0°. Plate = the
bundle's own canvas gradient #FF8802 → #FF4931 (what the split lifted
from the artwork). Mark silhouette IoU vs the glyph **0.972** with the
first draft's half-pixel radial bias removed (bodies now agree to the
pixel at 0° and 30°; the residual is threshold asymmetry between a
white-level test on ours and an alpha test on the glyph). Badge: the
mark is white, so a self-clipped squircle plate. Facet drift vs the
App Store master **5.23**, mean channel −0.1/−1.0/−1.3 — the
raster's soft edge. The bundle keeps the official artwork; as a bare
white SVG layer the mark would auto-tint in Dark exactly as
glyph-dark.png does, if ever swapped. Vector count 68 → 69, "missing
flat" 3 → 2 (airshow, disctopia).

## The three shapes (named 2026-09-14; renamed 2026-12-08)

Three different "rounded squares" have shipped from this repo. The **iOS**
squircle, the **superellipse** (the 10/11 shape, called the house squircle until 2026-12-08) and the **legacy**
squircle (the rounder one) were named by the maintainer after the
measurement below showed the code and the site disagreeing about
which one was "ours". Measured on 1024-px masks
(the iOS one from an ictool master's alpha, the other two rendered
from their paths): the corner cut is how far along the diagonal the
boundary sits inside the true corner, as a fraction of the side; the
straight run is the part of each side the boundary follows within a
pixel.

| | definition | corner cut | straight run | corner-fit radius | where it is used |
| --- | --- | --- | --- | --- | --- |
| **iOS** | Apple's continuous-corner mask in ictool. The flat fit is `shapes.ios`. | 10.78% | 43.1% | 26.4% | Every Liquid Glass rendition and the optional iOS flat shape |
| **legacy** — handles at 77.2% | `M16 0c12.357 0 16 3.643 16 16 …` | 14.88% | 13.6% | 31.7% | Static flats and badge fallbacks from v0.1.0 until 2026-09-14 |
| **superellipse** — handles at 90.9% (10/11) | `M16 0C30.545 0 32 1.455 32 16 …` (`shapes.superellipse`) | 11.17% | 23.3% | 26.0% | The default for static flats and `<PlatformIcon>` |

Radius profile (boundary distance from the centre, % of side, 0° → 45°):
iOS 49.9 → 59.9, superellipse 49.9 → 59.5, legacy 49.9 → 55.8. The superellipse is the
in-between shape — corners within 0.4% of iOS, sides bowing — and
legacy is the squattest: no straight sides to speak of, the roundest corners. The
facet-drift audit's whole-frame "6.5% mask disagreement" is iOS vs legacy.

In September, React used the superellipse while static flats used the
legacy shape. After the maintainer retired the legacy shape, both
outputs took the superellipse path from `shapes.superellipse.svgPath()`.
On the full drift audit, whole-frame mask disagreement with iOS
fell **6.5% → 1.8%** of the frame on every pair, and `frame` RMSE with
it (antennapod 24.22 → 13.17, podurama 21.01 → 11.34, queue 24.14 →
15.19). Central RMSE stayed the same.

### iOS flat mask refit (2026-12-08)

Icon Composer's `ictool` rendered Apple Podcasts, Spotify, Overcast, and
Pocket Casts with `--platform macOS --rendition Default --width 1024
--height 1024 --scale 1 --design-generation 27`. For each corner, we
linearly interpolated the 50%-coverage crossing between 16-bit alpha
samples at pixel centers. Columns cover the shallow half of each corner
and rows cover the steep half. The scans exclude the tangent row and
column. Each master yielded the same 1,904 contour samples.

The analytic fit minimizes perpendicular distance to flat sides with
superellipse corners. Its corner extent is **334.82 px** and its exponent
is **2.6523**. The shipped path retains the fitted flat-to-corner join.
Four tangent-matched cubics per corner refine the contour fit, with
coordinates rounded to three decimal places on a 32-unit canvas.

| Fit | RMS at 1024 | Max at 1024 |
| --- | ---: | ---: |
| Previous analytic model (R = 311.7, n = 2.450) | 1.011 px | 1.782 px |
| Previous SVG path | 0.791 px | 1.417 px |
| December analytic refit | 0.701 px | 1.225 px |
| Shipped iOS SVG path | 0.096 px | 0.199 px |

`packages/icons/src/core/shapes.ts` defines the path and scales it to any
icon size. Select `shape="ios"` in React, use `<id>-ios.svg` from the
static output, or choose iOS in the Vector shape picker. The house
squircle (`superellipse`) remains the default.

### The dev-only Drift sort (2026-09-14)

The facet-drift audit's ranking now reaches the site: `audit-facet-drift.mjs
--write` refreshes a committed snapshot, `apps/web/lib/facet-drift.json`
(slug → central RMSE, 2 dp, with the generation date and pair count),
the way `op3-popularity.json` feeds the Popular sort — a snapshot, not
a build step, because the audit needs ictool masters and Chrome, which
CI never has. build-data attaches it as `bundle.drift` (null when
unmeasured: no flat, or a bundle newer than the snapshot), and the
directory's sort menu grows a fourth order, **Drift** — worst agreement
first, unmeasured last, ties A-Z — gated to dev exactly like the QA
lenses (`lensesEnabled`): a production build neither lists it nor
honours `?sort=drift`. First snapshot: 69 pairs, top of the list
pandora 105.27 (expected divergence), apple 55.32, downcast 47.09,
pocketcasts 40.83. Re-run `--write` after any facet change you want the
sort to reflect; the audit's own console output remains the ledger's
instrument.

### pandora: the wave fill as a 45 KB vector (2026-09-14)

The 2.7 MB verdict above was wrong about WHY the file was big, and the
maintainer's `<use>` question exposed it. Anatomy of the brand kit's
`Pandora_App_Icon_RBG` as converted (1000-space): a white rounded
plate; the P filled with a base gradient; then 38 ribbon groups, each
`rect(P bbox) fill=gradient` clipped three times — the P outline, the
ribbon shape (~650 bytes: a chain of r 53.3 arcs and lines, i.e. the
wave edge, plus a short return), and a third clip of 40–110 KB. Those
38 third clips are NOT geometry: they are scanline masks — thousands of
0.1-px-tall `h…v.102h…Z` rects — a rasterized soft mask the PDF
converter emitted as vectors. Dropping all 38 moves the Chrome render
by **RMSE 2.23** whole-frame (3.0 MB → 304 KB, invisible in the sheet).
The 39 gradients carry 6,141 stops, median 159 each; a greedy
piecewise-linear pass at 2/255 keeps **287** (median 7; error 2.27
vs the full file). Ribbons then render as plain filled paths inside one
P clip: **44.7 KB**.

**On `<use>`:** the wave edge IS one periodic curve (period ≈ 97.6 ×
75.9 px), 48 ribbon pairs are exact translations (e.g. T → ab → aj → ar
→ az at y steps of 32.1), and each ribbon is "everything below my
edge" in painter's order. But each is cut to its own length — ribbons
that end inside the P taper where the next edge overtakes them (zoomed:
tapers, not caps) — so one referenced shape cannot express them, and at
650 bytes apiece they were never the weight. Not pursued.

Adopted as the flat (`flatSource: official`; the P scaled 0.032 onto a
full-bleed white plate, the site's squircle standing in for the brand
kit's rounded plate). Facet drift **105.27 → 15.67** (frame 17.70,
mean channel −5.1/+3.2/+11.0) — the App Store artwork's wave
arrangement differs from the brand kit's, so this is artwork drift
between two official renditions, not ours. `EXPECTED_DIVERGENCE` is
empty again; the Drift snapshot refreshed (69 pairs, median 5.36). The
badges keep Pandora's black/white P.

**Follow-up: the colours were the brand kit's, not the app's.** The
maintainer saw the new flat as duller than the Liquid Glass rendition.
Measured inside the P at 256: mean saturation 0.752 vs 0.798, mean
value 197 vs 211; the blues carry it — (79,116,194) where the master
reads (51,127,232) — while the reds are slightly MORE saturated in the
vector (233,37,66 vs 234,55,71). Not a colour-space misread: pdftocairo's
own raster of the PDF matches the SVG to the unit, and reinterpreting
the triples as Display P3 or Adobe RGB overshoots the reds (254,0,58)
while still missing the blues. The App Store icon is simply a different
grade of the same art. So the flat is graded to it: an affine RGB map
fitted by least squares over 14,590 matched pixels inside the P
(brand-kit render → master), rms 18.97 → 6.93, applied to all 287
stops — blue (79,116,194) → (53,117,231), red → (231,50,70). Facet
drift **15.67 → 5.18**, mean channel −0.2/−0.1/+0.3; the map is
recorded in icon.svg's header comment. Snapshot refreshed.

### The dev-only Compare segment (2026-09-14)

The detail page's segmented control grows a fourth segment in dev
(`scan-eye`, gated like the QA lenses): **Compare**, the facet-drift
audit's pair on screen — the flat vector blended over the LIGHT Liquid
Glass rendition under a slider (just the blend, sized like the square
heroes; the side-by-side triptych was dropped the same day), so
registration and colour differences read as ghosting — captioned with the bundle's
drift from the committed snapshot. Always the light rendition whatever
the site theme, because that is the pair the audit scores and the flat
has no dark rendition. `?facet=compare` deep-links it; a production
build parses it back to glass and never lists it. Copy/Download on this
segment offer the glass assets. Not a Facet (no route, card or assets
of its own) — a `DetailFacet` union local to the page.

### pocketcasts: the official glyph, sized to the bundle (2026-09-14)

pocketcasts.com/podcast-producers ships "Listen on" badge SVGs (also
`/pocketcasts_badges.zip`); each carries the mark as a group named
"Glyph" inside a red roundel (#F43E37) — Pocket Casts' own vector of the
P-in-circle. The flat now uses that path verbatim on a #F43E37 plate
(the Material #F44336 it had was 1–3/255 off the master's 245,62,55).
Sizing came from the bundle, not the roundel: placed at a guess and
measured with fit-flat-glyph against the decanted master — glass mark
734 × 734 px at 1024, centred, aspectD **0.00%** (same drawing) —
the fit's `translate(-0.6812 -0.6812) scale(1.04261)` composed onto the
guess gives `translate(4.5319) scale(2.1173)`, a 22.94-unit mark; the
re-fit reads 0.00% / 0.0 px. Facet drift **40.83 → 7.56** (the
remainder is the decanted layer's glass material: `0/2+s`, mean channel
−3.7/−4.1/−4.1). Badge: the roundel itself, red disc + glyph as a bare
mark (viewBox 4 4 24 24), replacing the circle-clipped old flat.
`flatSource: official`.

Trap on the way: the badge's header comment quoted the Sketch group
name "Pocket-Casts-Roundel---Red", and `--` inside an XML comment is
invalid XML — Chrome and librsvg reject the whole file, so the site
showed a broken image while validate passed. validate.mjs now refuses
`--` inside any comment of icon.svg / badge.svg / badge-dark.svg.

### tunein: the official vector, placed by the bundle's layer geometry (2026-09-14)

cms.tunein.com ships the primary logo as a Sketch export
(`/wp-content/uploads/2018/02/primary.svg`, 125 × 55: one evenodd path
masking a #14D8CC rect). The flat now uses that path verbatim. Placement
was not fitted, it was read off the bundle: the decanted `Logo -
Full.svg` (viewBox 848 × 376) has no `position`, so ictool draws it at
natural size centred on the 1024 canvas, top-left (88, 324); and the
official 125 × 55 art resampled to 848 × 376 is x 6.784, y 6.836 — the
bundle asset is 0.77% taller than the official aspect (whoever sized it
did not hold the ratio). The flat reproduces that footprint exactly,
`translate(2.75 10.125) scale(.212 .213636)`, so it registers with the
master rather than with the press kit: measured teal bbox on the master
and on the Chrome raster is the same x 88–935, y 324–699 (848 × 376).
Glyph fill = the layer's declared light fill `srgb:0.078,0.847,0.800` =
#14D8CC, the hex the official file paints; the old
`color(display-p3 0 .851 .8039)` left the allowlist with it. Facet drift
**37.58 → 4.97** (frame 28.41 → 11.29, `>40` 10% → 0%); what remains is
the layer's glass material (`0/1+s`) and the automatic-gradient lift,
mean channel +3.2/+4.2/+3.9. Badge: the bare mark, no plate and no
squircle, in a viewBox that is the glyph's own bbox on the 32 canvas
(`2.75 10.125 26.5 11.75`) so it fills the pill's icon slot edge to
edge; #1C203C on the light pill (`badge.svg`), #14D8CC on the dark one
(`badge-dark.svg`). Replaces a #00D9CD mark in a `8 8 24 24` box that
sat bottom-heavy in the pill. `flatSource: official`.

### podcastrepublic: the Liquid Glass constructions as the flat (2026-09-14)

Podcast Republic's flat was a Q-curve trace of the ring — the bundle's
own asset, `app_icon_512.svg`, is that same trace — on a solid
`display-p3 .3608 .5216 .8667` plate, and drawn 6% too small (outer
radius 12.07 against the 12.82 the bundle places): drift 40.74.
Underneath the trace both marks are exact constructions, so the flat is
now REBUILT from them, not traced (`pipeline/podcastrepublic-flat/`,
1.1 KB): ring = annulus outer 10 / inner 8 minus two width-2 slots whose
near edge lies on the two diagonals through the centre (the piece
between them is an exact 90° annular sector, the other a 270° sector
shortened by a slot width at each end); play = equilateral triangle,
corner radius 10, rounded height 89.1, bounding box centred on the layer
origin. Placement was read off the bundle, not fitted: the ring's
`matrix(-0.110203 19.0817 -19.0817 -0.110203 486.1 28.4)` is scale
19.082 at **90.331°** — the 0.33° is shipped artwork and stays (snapped
to 90° the footprint mismatches 953 px in the gap wedges against the
master vs 680 as shipped); the triangle's matrix is an exact 90° at
1.547; icon.json's layer scale 2.15039 with translation −0.5 pt. Every
edge lands within 0.5 px of the 1024 master (triangle base 408.0 vs
407.9, apex 704.4 vs ~704, ring outer 921.2 vs 921). The glass also
paints a ~4 px neutral shadow rim outside every edge (icon.json
`shadow: neutral 0.5`), which a flat does not carry. Background: the
ramp ictool paints for the canvas's automatic-gradient (display-p3
0.322 0.522 0.878), least-squares fitted on the sRGB master's background
pixels (rows 160–870, rms 1.4/255) and extrapolated to the frame,
#569DFF → #3D85E4; the old P3 plate triple left the allowlist with the
declaration. `flatSource: drawn`. Facet drift **40.74 → 14.89** (frame
19.41, mean channel −10.0/−7.4/−3.3, `>40` 8%). What remains is the
mark's material: the glass ramps from white at the top of the ring to
(164,197,242) at its bottom (translucency 0.5 over the plate plus the
lighting ramp). `--glyph ramp` paints that measured ramp (white held
to row ~213, then to #9DC1F3) and scores **7.58** (frame 13.12, mean
channel −0.5/−1.4/−2.3) — not shipped: the brand's flat mark is white
and the tint is material, not artwork. Badge: the same art on a circular
plate, as before (the Play Store icon is a circle), replacing the old
trace on a #5C85DD disc in a `8 8 24 24` box; both files come from the
one generator.

## Overcast: the AppIconDark stack folded into the default bundle (2026-09-17)

The site's dark Overcast Liquid Glass icon was the default stack's own
per-appearance dark (near-black canvas, orange knockout disc). The app
also ships `AppIconDark`, its user-selectable Dark alternate (slate
canvas, teal disc, light-cyan waves), and that is now the bundle's dark
appearance — one `Overcast.icon`, no `-dark` variant slug returns.

- **Source.** `AppIconDark` re-decanted from the installed Overcast
  2026.8 catalog (`/Applications/Overcast.app/Wrapper/Overcast.app/
  Assets.car`, decant host mode); icon.json and all three SVGs are
  byte-identical to the 2026-07-19 extraction except the CoreSVG
  generator comment (361 → 362), the same drift the default stack
  showed on 2026-08-18. The App Store copy is 2026.8.1 but ipatool
  could not fetch it (TLS handshake timeouts on the iTunes lookup);
  the default stack was already byte-identical across 2026.7/2026.8.
- **Why the canvas is a layer.** `AppIconDark`'s own Dark rendition
  proves the tint-law ledger above: ictool forces the gray canvas
  (34→15 8-bit over the declared slate) and tints the near-white
  waves to the canvas default fill (its Default↔Dark RMSE is 41.8).
  So the slate `0.267,0.306,0.341 → 0.169,0.184,0.204` gradient ships
  as a full-canvas SVG layer (`Dark Canvas.svg`, a 1024 rect carrying
  the stack's canvas gradient as its layer fill) in a bottom neutral
  group (no shadow key, no specular, no translucency), opacity 0 in
  Default/tinted and 1 in Dark — the mirror of the audible/spreaker
  background-layer pattern. The fill's dark specialization declares
  the same gradient for intent; ictool paints the layer.
- **Layers.** Group 0 is now the AppIconDark group verbatim (same
  material as the default stack's group 0: neutral 0.5 shadow,
  individual lighting, specular, translucency 0.5): `Negative Circle
  Waves` + `Negative Circle Tower` with opacity/glass specializations
  `[{0,false},{dark 1,true},{tinted 0,false}]` — the dark-keyed
  opacity specialization is what keeps the .92-luma waves untinted —
  and the tinted-only `Negative Circle Combined` disc, which is the
  same layer both stacks declare. The default stack's two dark-only
  Combined layers (5 % plus-lighter white, orange gradient glass) are
  gone; the Waves and Tower/Background Circle groups keep their
  decanted dark specializations verbatim but are already opacity 0 in
  Dark, so they are inert there.
- **Measured.** Default rendition **byte-identical** to the prior GT
  (0 differing bytes at 1024); `build-recipes.mjs --rebake --only
  overcast` re-scores **7.12** and regenerates `recipes/overcast.mjs`
  and `engine.mjs` byte-identical. Dark rendition vs the standalone
  `AppIconDark` Default rendition: **RMSE 0.569**, max channel
  difference 15, 96 % of pixels within ±1 — canvas, disc and wave
  samples match to the byte; the residual is the ±1 material noise
  plus faint glyph-edge structure. `validate.mjs` 71/71;
  `build-assets.mjs --only overcast` keeps `hasDark: true`.

### overcast: the flat facet assembled from the bundle's vector assets (2026-09-17)

The old `overcast/icon.svg` was a drawn hybrid that matched neither
appearance: orange canvas, a white r=12 circle, then the *Dark
alternate's* slate gradient (`.2667 .3059 .3451 → .1333 .1922 .1725`)
as a disc-with-tower knockout, and orange waves — facet drift **30.89**
(the light master shows a cream disc in a near-black ring). Rebuilt per
the icon-to-flat-svg route with zero drawn geometry: every path is a
bundle asset verbatim (`Background Circle.svg`, `Tower.svg`,
`Waves.svg`, all 1024-native, no `position` ⇒ `scale(.03125)`, no
translation), every colour a declared light-appearance value:

- canvas `display-p3 1 .65 .3 → .95 .412 .142`, vertical;
- the Tower/Background Circle group at its declared **group opacity
  0.9** (`<g opacity=".9">`): the white disc reads (255,244,233) over
  the orange on the master and byte-for-byte the same on the flat;
- `Tower.svg` (ring + tower, evenodd) in its declared layer gradient
  `display-p3 .08 .12 .2 → #000`, `userSpaceOnUse` over the layer's
  own bbox in bundle space (y 102.052 → 921.252, since the gradient is
  referenced from inside the path's `scale(.03125)` user space);
- `Waves.svg` in the layer's declared `display-p3 .956 .487 .192`,
  which the master renders as (255,116,0) and the flat as (255,115,0).

Same instrument, `--only overcast`:

| flat | central | frame | meanΔ R/G/B | luma% | >40 |
| --- | --- | --- | --- | --- | --- |
| old (drawn hybrid) | 30.89 | — | — | — | — |
| **bundle assets, declared fills** | **10.99** | 15.25 | −1.0 −2.1 −3.4 | 97% | 3% |

What remains is material: the ring's glass rim and the wave arcs'
specular highlights (the `4x|diff|` sheet is a thin outline of every
edge, nothing displaced or missing), plus the two masks' corner
disagreement in `frame`. None of the four new triples is an exact
n/255, so the four stale `overcast/icon.svg` + `badge.svg` allowlist
entries (the old hybrid's slate and orange) leave
`pipeline/p3-allowlist.json`. `flatSource: "official"`. Badge: the same three
layers as a bare mark, no canvas and no clip — the mark is the circle,
so the badge gets no squircle — fitted to the 24-unit box from the
ring's own bbox (`Tower.svg` 102.052 → 921.252, 819.2 pt ⇒
`translate(5.0102 5.0102) scale(.029296875)`, `viewBox 8 8 24 24` as
spotify). The group's declared opacity 0.9 is not carried: it is a
composite against the orange canvas, which the pill replaces, so the
disc ships at its declared `#fff`. Snapshot: overcast 30.89 → 10.99.

## Parasocial and Podcast Parrot: two sourced from the shipped iOS apps (2026-09-17)

Both IPAs came down via ipatool (the account acquired each $0 license;
ipatool had to move 2.3.2 → 2.6.0 first — the old build gets HTTP 403
"empty or non-plist body" from every store endpoint, owned apps included,
which is Apple's SAP-signed-request change, not stale auth).

### podcastparrot: decanted (`com.wegenerlabs.Podcast-Parrot` 1.6.7, id 1451559709)

`assetutil -I` lists a genuine `IconImageStack` (Light/Dark/Tintable), so
the bundle is decant host mode's assembly, untouched: one 1024 raster
layer (`parrot.png`, alpha bbox 4,138 → 772,1023 — the bird runs off the
left and bottom edges) in a group with specular, translucency 0.5 and a
neutral 0.5 shadow; canvas `gray 1.0 → 0.925` in light with the standard
`0.192 → 0.078` dark pin. The layer is declared **non-glass in light and
glass in dark/tinted** (`glass-specializations`), which is exactly what
the App Store's own rendition shows (a flat parrot on a glass plate). The
three appearance layers dedupe to one PNG (RMSE 0 pairwise). `source:
decanted`, `hasDark: true`. No vector of the mark exists anywhere in the
app, so the first cut shipped a raster `badge.svg` (the light rendition
at 160 px, the queue/rssradio form) and no `icon.svg`.

**Vector flat facet (2026-09-17, `pipeline/podcastparrot-flat/`).** The
maintainer supplied a hand-drawn parrot SVG (`supplied.svg`, 1024
canvas: 25 elements — body, wing, three feather bands, face patch, eye,
two-part beak, plus eleven translucent tints, shades and highlight
overlays). It is *not* used as drawn: every colour and every feature
placement is refit to the bundle's own `parrot.png`, and the toolchain
re-runs byte-stable (`masks → segment → register → masks → fit stage2b
→ overlays stage2b → compose stage3`, work dir `/tmp/podcastparrot-flat-
work`):

- registration: the supplied silhouette already sits within 1 px of the
  raster's (alpha IoU 0.990, bbox 3/137/775 vs 4/138/772). The raster is
  then segmented into colour classes (dark, white, peach, blue/purple,
  warm) and each feature is registered to its class by translate + scale
  about its centre, XOR-minimised: beak s .985 t(−1,0), wing s .99
  t(−2,−2) (its three feather bands ride the same transform — the
  purple-hue fit of the top band alone, s .915 t(9,−14), scored no
  better overall and distorted the lobe), face patch s .975 t(1,−2); the
  eye discs are circle fits to the white ring ∪ dark blob (iris r 55.74
  at (506.01, 302.18), pupil r 35.33 at (506.27, 301.92); the supplied
  59 / 36 at (506, 302));
- colours: every base shape's gradient keeps the supplied geometry and
  offsets and gets its stop colours by least squares over the raster
  pixels visible through that shape (painter's order honoured), in the
  shape's own gradient space; solids are the region mean. Strokes and
  outlines are dropped (nothing in the raster has an outline);
- overlays: three of the eleven are put back with their supplied
  opacities held fixed and their colours refit over the stage-2 render
  (head tint 12.65 → 10.55 in its region, bottom shade 14.55 → 13.45,
  wing-tip glow 19.23 → 17.19); the six thin highlight strokes and
  iris/beak glints never earned their place and stay out. The two chest
  feather accents DID score (18.17 → 5.23 and 14.23 → 3.88 in their
  regions, whole-figure 14.83 → 14.44) but read as too prominent on the
  flat — refit to #FFE614 / #FFC10F at α .34 they are a hard-edged
  yellow feather where the raster has a faint stroke — so they are
  excluded by maintainer call (`OV` in overlays.mjs; ledger 2026-09-17).
  A free per-stop opacity fit was tried and clamps into nonsense
  (#FFFF2A at α 1) — the fixed-α fit is the one that lands.

| stage | RMSE vs `parrot.png` over the overlap (1024, Chrome) |
| --- | --- |
| supplied, as drawn | 18.25 |
| stage 1: overlays off, base colours refit | 15.91 |
| stage 2b: + per-feature registration | 14.86 |
| **stage 3: + three refit overlays (shipped)** | **14.83** |
| stage 3 with the chest accents too | 14.44 (rejected, see above) |

What remains is the raster's painterly shading (feather strokes, the rim
darkening on the chest, soft edges) that no flat gradient carries. Facet
drift central **13.87**, frame 17.10 (`--only podcastparrot`, glass
0/1+s) — mid-table, under every raster-artwork pair. `icon.svg` is the
declared light canvas (`gray 1.0 → 0.925` ⇒ #fff → #ECECEC, vertical)
under the fitted parrot at `scale(.03125)`; `badge.svg` the same under
the superellipse (plated: the bird is cut by the canvas edge), replacing
the raster badge. `flatSource: drawn`.

### parasocial: catalog artwork, flat measured into vectors (`com.supersimple.podcasts` 1.7.2, id 6792017587)

No stack: three 1024 `Icon Image` renditions, and the dark one is a
byte-identical fallback to light (RMSE 0), as is the App Store 1024
(RMSE 0), so the bundle is the single-raster form on the in-car light
PNG (`source: catalog-artwork`, `hasDark: false`; `split-raster-icons`
skips it — "dark glyph with no tintable twin" — and `audit-dark-status`
records `native`, flagged BORDERLINE at meanLuma 0.099).

The flat facet is `pipeline/parasocial-flat/gen.mjs`, every constant a
measurement of that PNG (the supplied `parasocialfm.svg` contributed only
its structure — one bar, dot columns of 2/3/4 — and none of its
geometry or colour):

- shapes: half-coverage crossings of luminance with pixel centres on both
  axes — bar 220.36 → 302.95 × 192.00 → 831.98 (82.6 wide, exactly 640
  tall ⇒ y 6 → 26 in 32 units, x 8.177), ten dots of diameter 82.2–82.6
  (r 41.2 px ⇒ 1.2875) at column x 13.865 / 18.845 / 23.823 and rows
  16 ± 2.847, ± 5.692, ± 8.178 (component centroids, symmetric about
  512 to 0.01 px);
- colour: one horizontal ramp shared by every shape — colour is linear in
  x inside each shape with a different slope per shape, so the gradient
  carries eight stops, the per-shape profiles extrapolated to each
  shape's true edge (#0771FE → #1E61F9 across the bar … #CB49A3 →
  #FC5566 across the pink column); no y dependence (top vs bottom dot at
  the same x agree to 1/255);
- plate: a radial gradient, centre (512, 432) R 750, #141B3D → #050818,
  least-squares over 1614 background samples, rms 0.30/255.

Chrome render vs the in-car PNG at 1024: **RMSE 0.68** overall (bar
1.15, dots 0.88; residual edge crossings within 0.1 px). Same instrument
as everyone else: facet drift central **0.69**, frame 11.42 (the two
masks' corners). `flatSource: drawn` (measured geometry, the downcast
precedent). Badge: the same artwork under the superellipse clip — the
plate is the mark's ground, so it ships plated.

### Lenses: "hand-drawn art" retired, "raster elements" added (2026-09-17)

"hand-drawn art" keyed off `flatSource: "drawn"` — a provenance fact,
not a gap: a flat measured off the master (downcast, parasocial,
podcastparrot) is a finished facet, and `flatSource` stays on the card
as data. The lens that names the actual backlog is **"raster elements"**:
every platform with at least one facet built from pixels.
`build-data.mjs` derives `rasterFacets` per platform — `glass` when any
bundle's `Assets/` holds a non-SVG file, `flat` / `badge` when that SVG
embeds an `<image>` — and the lens fires on a non-empty list. Today 42 of
73 platforms, all through their bundle (79 PNG layers vs 48 SVG across
the catalogue); airshow and disctopia also through their raster badges.
Dev-only like the other QA lenses (`lensesEnabled`); the production
bundle still drops the label (checked: absent from `dist/assets/index-*.js`).

### Temporary lens: "vector-ready raster" (2026-09-17)

Which of the 42 raster bundles could be rebuilt from a vector we already
ship? A raster bundle has no material, so its facet drift against the
flat is artwork drift alone, and the measured floor for "the same mark,
raster re-drawn as a vector" is central ≤ 5 (gaana / yoto / podhome,
"The material's cost" above). `isVectorReady()` in
`apps/web/lib/platforms.ts` therefore selects: raster glass facet, a
vector flat (no `<image>`), drift ≤ 5, and a bundle source that is not
`flat-svg-browser` (tunestr 0.60, gpodder 0.75: their PNG is already a
Chrome render of the flat, made because ictool cannot paint those SVGs'
filters — the fix there is rewriting the SVG, not swapping the asset).
Eleven bundles qualify, in two shapes:

| shape | slugs (drift) | swap |
| --- | --- | --- |
| split: canvas fill + `glyph.png` (+ `glyph-dark.png`) | ivoox 0.56, downcast 1.14, gaana 2.27, yoto 3.84, amazonmusic 4.47, podhome 4.73 | the youtube/podkicker/podcastaddict move: the flat's mark as a bare SVG layer on the already-lifted canvas; the dark twin follows the tint law |
| single plate+mark raster (`light.png` [+ `dark.png`]) | neuecast 0.65, parasocial 0.69, castro 1.57, queue 2.72, siriusxm 3.65 | the `flat-svg` route (build-svg-icons.mjs): icon.svg becomes the layer; a non-vertical plate (parasocial's radial) rides inside the SVG since canvas fills paint vertically only |

The next band (pandora 5.18, rssradio 5.23, youtubemusic 5.36, deezer
5.45, hark 5.73) sits just over the floor and is worth a diff sheet each
before deciding; pocketcasts 7.56 is decanted (developer PNG layers), a
different question. Bundle-level lens, dev-only, to be removed once the
swaps land.

### The vector-ready round: nine raster bundles rebuilt from their flats (2026-09-17)

Worked through the "vector-ready raster" lens (previous entry). Method
per platform: drop the raster bundle and its `liquidGlass` entry, run
`build-svg-icons.mjs --only <id>` (SVG layer, quality gate against a
Chrome reference, dark split), restore `appStoreId`, then
`build-assets --only`, `audit-dark-status --only --write` and
`audit-facet-drift --only`. Old and new renders were compared side by
side in both appearances.

| slug | before → after (source) | drift before → after | dark |
| --- | --- | --- | --- |
| ivoox | appstore-artwork-split → flat-svg-split | 0.56 → 0.76 | auto-tint (was glyph-dark.png) |
| gaana | appstore-artwork-split → flat-svg-split | 2.27 → 0.81 | auto-tint |
| yoto | appstore-artwork-split → flat-svg-split | 3.84 → 1.63 | auto-tint (#FBF6F1 passes the near-white gate) |
| amazonmusic | appstore-artwork-split → flat-svg-split | 4.47 → 1.67 | retint twin `icon-dark.svg` (black mark → the plate's cyan) |
| podhome | appstore-artwork-split → flat-svg-split | 4.73 → 0.97 | white twin over the untintable black plate |
| parasocial | catalog-artwork → flat-svg | 0.69 → 0.85 | native (radial plate is unsplittable; dark = light, as shipped) |
| neuecast | catalog-artwork → flat-svg | 0.65 → 0.41 | native (diagonal plate, unsplittable) |
| siriusxm | appstore-artwork → flat-svg-split | 3.65 → 0.68 | the app's shipped dark art, re-expressed as a vector twin `icon-dark.svg` (measured, next entry); a transient `flat-svg-shipped-dark` label held the PNG twin for an hour and was retired |
| downcast | appstore-artwork-split → flat-svg-split, **hand-built** | 1.14 → 0.79 | auto-tint red (was glyph-dark.png) |

**downcast's plate, and a law with no pre-compensation.** The eased
six-stop red ramp cannot be a canvas fill (ictool: "Linear gradients
require exactly 2 colors", probed) and a two-stop lerp misses it by up
to 15/255 (probe A, 6.26 against the old raster render). Shipping the
ramp as an SVG gradient layer hit the CoreSVG stop law head-on: pure
reds get the green floor `0.0185·R + 0.0320·B`, the plate rendered
(203,54,29) where the raster read (202,42,27), drift 1.14 → **13.31**
with meanΔ G +17.8. A floor cannot be pre-compensated on a stop that is
already at G = 0. The construction that lands (probe E, **2.21** against
the old render, column-for-column within 1/255): a solid `#E60000` rect
under a full-bleed rect whose gradient stops are all `#000` with the
ramp carried in `stop-opacity` (0 → .0043 → .0348 → .0957 → .1826 →
.2174, i.e. 1 − stop/E6). Black stops have no green to floor, and
Chrome's encoded-sRGB lerp of the opacities equals the flat's colour
lerp exactly, so the two facets agree by construction. `plate.svg`
(dark-hidden) + bare `glyph.svg` on the old two-stop red canvas (the
auto-tint samples the canvas, so the dark glyph is unchanged). Drift
0.79. General rule for any saturated ramp that must ride a layer: put
the ramp in the opacity of a black (or white) overlay, never in the
colour stops.

**Not swapped: castro and queue.** Both flats carry `feGaussianBlur`
filters (castro's shadows, queue's inner shadow); the builder's
dropped-filter check diverted each to `flat-svg-browser` (castro rmse
13.63, queue 5.69 — the Chrome raster of the same flat), which is no
vectorisation at all, and castro would also have lost its shipped dark
art. Both reverted to their catalog/App Store bundles; they stay on the
lens as the two remaining candidates, blocked on ictool's filter
support (or on filter-free redraws of those two flats).

Counts: raster elements 42 → **34**; vector-ready 11 → **2** (castro,
queue). Three PNG plates and nine PNG glyphs left the repo.

### siriusxm: the shipped dark art is the light glyph under one gradient (2026-09-17)

The PNG twin kept for precedence turned out to be measurable into a
vector without losing anything. Against the light glyph SVG rendered
by Chrome at 1024, `dark.png`'s silhouette scores IoU 0.9899 (bboxes
125/120/897/904 vs 124/118/898/905 — a pixel or two of edge softness),
and its colour is pure grey (mean R−G and G−B both 0.00), uniform
across x (per-row std ≤ 0.54/255, mid-band left 204.6 vs right 204.1)
and linear in y to a max row residual of 0.43/255: 255 at row 119 →
153.4 at row 904. Mapped into the path's user space that span is
6.5954 → 25.3975 — the artwork's own 18.81-unit clip box (6.595 →
25.405), i.e. the developer drew the same mark with a vertical
white → #999 gradient across its bounding box. `icon-dark.svg` is the
light glyph file with that one `linearGradient` in place of `#fff`,
swapped in as the opacity-specializations twin; `dark.png` is gone and
the source is a plain `flat-svg-split`. Interior samples agree to
1/255 (rows 140 / 512 / 880: 253/204/157 both ways); the whole-frame
residual is the same edge-softness band the light side carries:
old-vs-new at 1024, light 9.96 RMSE with 7,043 px over 24/255 and dark
9.06 with 6,599 — a one-to-two-pixel rim around the mark in both, the
PNG's softer edge against the vector's, nothing in the interior.
Raster elements 34 → **33**.

Rule worth keeping: a shipped dark PNG is not automatically a
different design. Test its silhouette against the light vector and its
colour against a one-gradient model before concluding it needs pixels.

## Two Icon Composer forms we had been hand-rolling (measured 2026-09-17)

The maintainer built two bundles in Icon Composer to show what the
format already does natively (`SiriusXM copy.icon`, `Queue copy.icon`,
scratch copies). Probed with ictool, 1024² unless noted:

**1. `image-name-specializations` — one layer, one asset per
appearance.** `[{"value":"light.png"},{"appearance":"dark","value":
"dark.png"}]` on a single layer renders **pixel-identical** (RMSE 0.000,
max 0) to our two-layer form (twin at `{0, dark 1}` over a light layer
at `{1, dark 0}`), for raster and SVG assets alike — 26 of our 31
twin-pattern bundles collapsed and verified so (castbox/audible with
their background layer left in place; listennotes' twin sits at a
different position and is not a swap). One trap: with SVG assets the
collapsed layer has no opacity-specializations, so a near-white dark
asset falls back under the auto-tint law — curiocaster (max 40),
goodpods (38.4, its white strokes tinted yellow), podengine/podstation
(max 2) all moved until the `{1, dark 1}` pair was added, which is
exactly what Icon Composer writes on such a layer. Rule: an explicit
per-appearance asset always carries the `{1, dark 1}` guard.

**2. Layer `fill` / `fill-specializations` — repaint the silhouette.**
A layer fill repaints EVERY pixel of the asset's alpha with one paint,
mask-style: a red+green two-path SVG under a dark `solid` orange reads
(254,128,2) on both paths. `fill` alone applies in every appearance;
`fill-specializations` with only an unqualified entry applies in every
appearance too (it is the base); a `dark` entry overrides just dark, and
it **beats the auto-tint** with no opacity guard (near-white glyph +
dark fill → the fill, not the canvas colour). The light appearance is
untouched when no light entry exists (the SVG paints itself). This is
what decant emits for App Store stacks (sodes' apostrophe: light
`gray:1`, dark a P3 gradient) and what a monochrome dark twin should
have been all along: one file, no twin. Measured against the five
single-colour twins: podengine and podstation **identical**;
amazonmusic / metacast / curiocaster interior pixels identical (0 px
over 2/255) and only 95–208 edge pixels over 24/255 at 512² — the fill
path's own antialiasing against CoreSVG's. Adopted for all five.

A gradient layer fill has two laws of its own, both unlike the canvas:
it **honours orientation** (a horizontal `orientation` ramps along x;
the canvas ignores orientation, fill-orientation law), and it ramps as
a **smoothstep over the layer's alpha bbox**, not a linear lerp:
white→0.6 grey over a full square reads 251/239/204/168/157 at
t = .125/.25/.5/.75/.875 (3t²−2t³ predicts 251/239/204/169/157), and the
same over a 512-px square and over the SiriusXM S (bbox 120→904) fits
the same curve. Saturated stops additionally carry the CoreSVG stop
law (red→blue midpoint reads 116,20,124). Consequence: SiriusXM's
shipped dark gradient is LINEAR to 0.43/255, so the layer-fill form
would miss it by 10/255 at the quarter points; it keeps its
`icon-dark.svg` (now swapped by image-name-specializations). A linear
shipped ramp needs the SVG; a smoothstep-looking one is a layer fill.

**3. Group `blur-material`.** It is a backdrop blur: the layers of the
groups BEHIND a glass group are blurred as seen through that group's
glass. A glass disc with `translucency 0.5` over a 64-px checkerboard
keeps checker contrast (std) 20.0 at `blur-material 0` and **0.0** at
`1` (RMSE 13.7 between the renders); with translucency 1, 64.0 → 0.0.
With nothing behind the group (a single-group bundle, or an opaque
layer) it does nothing, which is why Queue's copy showed no change.
It is not a filter on the layer's own pixels, so it cannot stand in for
queue's inner-shadow `feGaussianBlur`; Apple's blur only softens what a
glass layer looks THROUGH. Not tried: a two-group construction where
the mark is a glass layer over a blurred copy of itself — a possible
route to a soft inner shadow, but it would change the mark's material.
Also seen in Icon Composer's output: `"lighting": "combined"` (vs the
decanted `"individual"`), default `shadow {kind: neutral, opacity: 0.6}`,
a two-identical-stop `linear-gradient` for a solid canvas, and the
mixed-space pair `display-p3:1,1,1` / `srgb:0.6,…` it writes for a
white→grey gradient.

**Applied.** The 31 twin-pattern bundles: 5 → layer fill
(amazonmusic, curiocaster, metacast, podengine, podstation; their
icon-dark.svg deleted), 22 → one layer with image-name-specializations
+ guard, 3 decanted left as decant emitted them (castamatic, overcast,
pocketcasts — the developer's stack), listennotes left (positioned
twin). `validate.mjs`, `audit-dark-status.mjs`, `translate_icon.py`
and `build_recipe.py` read both forms; `split-raster-icons.mjs` and
`build-svg-icons.mjs` now EMIT them (monochrome glyph → fill
specialization, mixed → asset specialization + guard) so no future
build reintroduces the twin layer.

## The canvas-inset law: a canvas gradient spans rows 105→919, not the height (measured 2026-09-17)

Found while chasing rssradio's ±7/255 plate residual. A canvas
`linear-gradient` white→black (no glyph, single transparent layer)
rendered by ictool at 1024 reads, down the centre column,
64:255 128:247 256:207 384:167 512:127 640:87 768:47 896:7 960:0 —
linear at exactly −0.3133/px between rows **105 and 919** (255 → 0 over
814 px, t = 0.1025 → 0.8975) and clamped to the end stops outside.
Neither a full-height lerp (which predicts 239/223/191/…/16) nor a
smoothstep fits; the ramp is straight, just inset ~10% at each end.
The fill-orientation law stands (direction is always top→bottom); what
it said about "the full canvas height" was wrong by that inset.

Consequences, all applied:

- **Lifted plates**: a full-height 2-stop SVG plate lifted into the
  canvas with its end colours verbatim renders 10% "slower" at each end.
  Resampling the plate's own line at t = 0.1025 / 0.8975 makes the
  canvas reproduce the flat's ramp across the central 80% exactly (the
  outer bands clamp, outside the audit's crop). `resolveGradientFill()`
  now emits `insetStops()`; the five existing lifted canvases were
  resampled and re-rendered: amazonmusic 1.67 → **1.39**, rss 1.29 →
  **0.85**, yoto 1.63 → **1.48**, rssradio 5.23 → **4.90** (over the
  vector-ready line), antennapod 5.76 → 5.77 (its residual is the
  glyph). The tint law is unaffected: the auto-tint samples the canvas
  per pixel, so dark glyphs pick up the same inset ramp the light
  canvas paints.
- **Layer fills** ramp differently again (smoothstep over the alpha
  bbox, previous entry), so the three gradient laws are now: SVG
  gradient = encoded lerp with the stop-transform floor; canvas fill =
  straight lerp between 10.25% and 89.75% of the height; layer fill =
  smoothstep over the layer's bbox. Never assume any of them from
  another.

## The near-floor and mid-band round: flats registered and recoloured against their masters (2026-09-17)

Instrument: `refine.mjs` (scratch, to be adopted): a local grid search
of a similarity transform on the flat's glyph group (everything after
the full-bleed plate; coarse 0.1 unit / 1% → fine 0.008 / 0.1%),
Chrome-rendered at 256 against the P3→sRGB master, the audit's own
central crop; seeded from `fit-flat-glyph.mjs` where it could isolate a
glyph. Plates were refitted separately: per-row MEDIAN colour over the
glyph-free side bands of the shipped raster (48–96 / 928–976 px, rows
4–1019, medians because podbean's outer arc crosses one band), greedy
stops at 2/255, extrapolated to the full height. Every change below is a
measurement applied to existing geometry; no path was redrawn.

| slug | before | what moved | after | outcome |
| --- | --- | --- | --- | --- |
| youtubemusic | 5.36 | the `<mask>` (an alpha circle over a group whose first path IS that circle) was a no-op that double-antialiased the disc rim; dropped, then transform (−.042, −.042, ×1.0025) | **0.92** | vector (flat-svg-split) — the mask had also been diverting the builder to a Chrome raster |
| deezer | 5.45 | transform (.017, .017, ×.9985) | **0.97** | vector (flat-svg, `--no-split`: native-dark black plate stays black) |
| rssradio | 5.23 | canvas resampled at the inset rows (canvas-inset law) | **1.08** | vector (flat-svg-split) |
| truefans | 9.50 | plate refit: 6-stop vertical ramp #4B22A2 → … → #000 off `light.png` (was a 2-stop guess) | **1.06** | vector (flat-svg; 6 stops are unliftable, native dark) |
| audacy | 11.43 | transform (−.1585, −.148, ×1.00906) | **0.61** | vector (flat-svg-split) |
| podimo | 14.31 | transform (.0855, .189, ×.98921) | **0.73** | vector (flat-svg-split) |
| soundcloud | 7.44 | transform (.0585, .0375, ×.9955) | 5.17 | stays raster: the residual is the 0.8% aspect gap the ledger chose not to chase (thin bars bias the height fit) |
| hark | 5.73 | transform (−.042, −.058, ×1.0025) | 5.26 | stays raster: the arcs are a different cut; its shipped `dark.png` is the same glyph (per-path medians identical to light.png) on a darker plate, so a later swap is a canvas dark fill, not a PNG |
| iheartradio | 11.92 | flat plate: the horizontal P3 gradient replaced by the bundle's own two stops full-height; canvas resampled at the inset rows; transform (−.0125, −.0165, ×1.00125) | 6.11 | stays raster: the App Store art carries a radial vignette (left/right Δ 20.8) neither a vertical plate nor the canvas can hold |
| snipd | 13.12 | plate refit; both S-lobe gradients refit by least squares over their own pixels (#7BFFD8→#00E29C, #0ADC9C→#00A370 replacing P3 guesses); transform (−.0978, −.0509, ×1.005) | 8.33 | stays raster: the master's S carries a specular highlight across the centre |
| podbean | 14.66 | plate refit (10 → 5 stops); transform (.1716, .1655, ×.98949) | 12.51 | stays raster: the arcs' thickness/geometry differ — a redraw |
| listennotes | 10.59 | transform gain 12.79 → 10.98 on its own metric, near-identity | not applied | stroke geometry, not placement — a redraw |
| podverse | 13.13 | transform gain 13.44 → 13.24, near-identity | not applied | headphone outline differs everywhere — a redraw |
| pandora | 5.18 | — | 5.18 | the compressed gradient mesh's texture floor (ledger entry above); left |

Trap recorded: `audit-facet-drift.mjs` scores
`packages/icons/static/icons/<id>.svg`, the BUILT flat — edit
`platforms/<id>/icon.svg`, then `pnpm --filter @podlink/icons build`,
or the audit silently re-scores the old file (it did, twice, before
this was noticed). And `git checkout -- platforms/<id>` to revert a
bundle also reverts that platform's icon.svg; revert the bundle dir and
meta.json by path.

Counts: raster elements 33 → **27**; vector-ready still castro, queue.
Skipped by instruction: podcastguru (being regenerated from the
official SVG), and the 18+ band.

### podcastguru: rebuilt from the developer's official SVG; the iOS tile is a 72.93 dp crop of the 108 canvas (2026-09-17)

Podcast Guru sent `podcastguru_app_icon.svg` (viewBox 0 0 108 108: a
diagonal grey plate `#2E2E2E -> #4B4B4B` (0,2.63)->(108,108), the black
petal outline, saturated petals at `fill-opacity .8`, a radial shade
under the mic, a `#DADADA -> #FFFFFF` mic gradient). Sourcing first, per
the ipatool skill in host mode: the installed app is the iOS wrapper
(`/Applications/PodcastGuru.app/Wrapper/PodcastGuru.app/Assets.car`,
1.0.38 build 132, `com.reallybadapps.podcastguru`, App Store id
1535235039 — the same build the 2026-09-14 entry inspected). `assetutil
-I`: **no `IconImageStack`**, three 1024 `Icon Image` renditions (light
`ic_launcher_white_bg.png`, dark `ic_launcher_background-2.png`, tinted),
plus the pale-petal PDF vectors already mined. Dark and tinted are
pixel-identical (RGBA RMSE 0.000; the tinted slot is CoreUI's fallback),
dark is the saturated mark transparent-backed (35.0% coverage), light is
the same mark on a **white** plate and matches the App Store 1024 at RMSE
1.86 (JPEG). So the route is the SVG route: no stack to decant; the
bundle is built from the official vector and the in-app 1024 is the
cross-check.

**Is the SVG the shipped icon?** Chrome-rasterised at 1024 (never
sharp), full canvas against the app: whole-frame RMSE 167.85 — because
it is the wrong FRAMING, not the wrong art. The mark's alpha bbox is
505x514 px in the SVG's 1024 and 749x762 in the app's, both centred at
(517, 523.5): the app tile is a 1.48x centre crop, the Android
adaptive-icon convention (108 dp canvas, launcher shows ~72 dp) carried
onto iOS. Three registrations of the crop, mark-only render vs the app's
dark rendition:

| registered on | f | crop (dp) | centre (dp) |
| --- | --- | --- | --- |
| saturated-petal centroid + RMS radius | 1.4808 | 72.93 | 53.91, 54.16 |
| white mic pixels | 1.4832 | 72.81 | 54.76, 54.92 |
| black outline pixels | 1.4903 | 72.47 | 54.46, 54.68 |
| whole-frame RGBA RMSE walk | 1.4800 | 72.97 | 54.80, 54.94 |

They disagree by up to 0.85 dp because the app's raster is a **different
export of the same design**: its mic sits ~12 px left / 11 px up of the
SVG's (at 1024) and its outline is ~0.6% heavier (the RMSE diff is a
double rim on every edge). At f = 1.4808 the bbox sizes match exactly
(749x762 both) and the bbox-registered centre is (54.19, 54.44) — the
mark's own centre (54.16, 54.38), the radial shade's origin, within a
pixel. Adopted: **72.93 dp centred on (54.16, 54.38)** — silhouette
bboxes identical, alpha disagreement 0.085%, petal colour RMSE 5.09
(saturated in both), whole-mark RGBA 28.25 / interior 55.2 = the mic and
outline divergence above, not registration. Against the app's light
rendition the plate cannot agree (white vs the SVG's grey: whole-frame
156.46; mark-only over white 32.85 vs app, 32.78 vs store) — recorded,
not chased: the maintainer's brief is the official SVG.

**Flat** (`icon-to-flat-svg`): 18 paths and 3 gradients verbatim, one
transform `translate(-7.763001 -7.859527) scale(0.438756)` (= 32/72.93,
origin (17.693, 17.913) dp); the plate is the house `M0 0h32v32H0z`
carrying the official gradient via `gradientTransform`, the glyph a
single transformed `<g>` (userSpaceOnUse gradients resolve inside it).
Hex only — the seven P3 same-triple declarations of the drawn flat left
`p3-allowlist.json`. flatSource drawn -> **official**. Badge = the same
under the superellipse; `badge-dark.svg` deleted — the grey plate
separates from the black pill and the mark reads (sheet). Facet drift
**13.37 -> 1.25** (meanΔ +0.1/+0.3/+0.3, 0% of the crop > 40), the
flat-svg noise floor.

**Bundle** (`build-svg-icons --only`): light passes at central RMSE
4.91; split refused, correctly — `gradient … has a gradientTransform`:
the plate is diagonal, unliftable (fill-orientation law; podurama
precedent). Twin hand-built in the podurama form, now as the format's
own: one layer, `image-name-specializations` icon.svg / icon-dark.svg
(the flat minus the plate) with the `{1, dark 1}` guard, canvas light =
the plate's two stops (hidden under the opaque layer), dark = the gray
pin. Source flat-svg -> **flat-svg-split**, hasDark true. The dark
rendition is what the app ships as dark art (the transparent mark over
the system's dark plate), so shipped dark art and the derived twin
coincide here. ictool (P3->sRGB) vs the Chrome flat: light central
**2.51**, plate and petals within 1–2/255 (the 9.4 whole-frame is the
iOS rim highlight on the mask edge); dark mark 2.50 vs the Chrome twin.
Not lifted into a layer fill or canvas: the mic's grey gradient and the
radial shade stay in the SVG (stop law is a no-op on greys; the render
confirms). No filters, so the dropped-filter gate had nothing to divert.

Traps: (1) `scale(32/108)` would have shipped the mark at 47% of the
tile — a 108 viewBox from an Android developer is the adaptive-icon
canvas, measure the crop against the shipped tile (antennapod rule).
(2) A whole-frame RMSE fit walked 8 px off the true centre because the
export's heavier outline and displaced mic pull it; register on the
element that is symmetric and outline-independent (the petal mass) and
confirm with bbox size, which is scale-exact. (3) `flat-icon-extract`
returns the tinted slot as a copy of dark — dedupe before believing a
third rendition exists. Review sheet (master light | dark | masked flat
| badge | both pills), Chrome renders:
`scratchpad/podcastguru-regen/podcastguru-review.png`.

**Follow-up, white plate adopted (2026-09-18).** Maintainer's call:
the shipped app's appearance outranks the SVG's grey plate. The plate
was measured, not assumed: every glyph-free pixel of the in-app 1024
light `Icon Image` (682,036 px, alpha 0 in the dark rendition) reads
**(255,255,255)** — pure `#FFFFFF`, no other value — so the flat's
plate is `fill="#fff"` and the grey gradient def is gone (nothing else
referenced it; ids renumbered, shade `__a`, mic `__b`). Rebuilt through
`build-svg-icons --only`: light passes at central 5.65 and the split
now **lifts** the solid into the canvas (`srgb:1,1,1` / dark
`gray:0.192 -> 0.078`), as a single bare SVG layer, not the asset-swap
form — the mark is colourful with a black outline, so it fails the
near-white gate and never auto-tints (petal mean dark − light
−0.01/+0.22/+0.25 per channel, measured), which makes one file the
dark art too. ictool vs the Chrome flat 2.89 central; Dark vs the
Chrome mark-only twin 2.50 and vs the app's transparent dark mark 55.34
— identical to the grey-plate build, i.e. the export divergence
recorded above, untouched by the plate. Light vs the app's own 1024:
glyph-free area 1.91, mark 55.51 (same divergence). Badge: **bare
mark**, no plate, no squircle, `viewBox 8 8 24 24`, fitted to the
24-unit box from its rendered bbox (108-space 27.923–81.211 ×
28.160–82.371, so `translate(-4.157606 -4.466843) scale(0.442715)`,
23.59 wide, centred); reads on both pills, `badge-dark.svg` stays
deleted. Facet drift **1.25 -> 1.51** (meanΔ +0.0/+0.1/+0.0; the frame
figure 15.00 is the two masks' corners against a white plate). Sheet:
`scratchpad/podcastguru-regen/podcastguru-review-white.png`.

### rss: rebuilt from the official rssboard mark as glass (2026-09-17)

The RSS bundle and flat had been a drawn glyph lifted into a vertical
canvas (`flat-svg-split`, drift 0.85 against its own flat — but **38.12**
central against the official mark, because the glyph was a different
drawing: rounded-terminal arcs, squircle dot). Rebuilt from rssboard.org's
`rss-icon.svg` (256 box: outer rounded rect rx 55 `#CC5D15`, inner rx 50
`#F49C52`, body rx 47 under a 7-stop DIAGONAL gradient E3702D · EA7D31 ·
F69537 · FB9E3A · EA7C31 · DE642B · D95B29 on the objectBoundingBox line
0.085→0.915, white dot r 24 at (68,189), two white arcs).

Three format facts fixed the design space, all measured on probe bundles:

- **ictool accepts exactly two colours in any `linear-gradient`** — canvas
  and layer fill alike fail with "Linear gradients require exactly 2
  colors". With the fill-orientation law (canvas is always top→bottom) the
  official body can be neither a canvas nor a layer fill; it rides as an
  SVG layer or not at all.
- **A bare white `glass: true` SVG layer auto-tints in Dark** like a flat
  one (the arc reads 255,180,110 on the gray canvas). `glass` is not a
  gate of the tint law.
- **Layer natural size is the viewBox**: a 256-viewBox asset at `scale: 1`
  fills the central quarter; the official box rides at `scale: 4`.

Twelve candidates, scored Default vs the official mark rendered by
headless Chrome at 256 — `central` the gate's central-60% RMSE (ictool
P3→sRGB), `frame` RMSE over pixels opaque in both (so the official rx-55
corners vs the iOS squircle do not dominate, and the ring band counts):

| candidate | central | frame | construction beyond the official paths |
| --- | --- | --- | --- |
| shipped bundle (before) | 38.12 | 37.59 | drawn glyph, vertical canvas |
| 01 faithful: official file as plate layer + bare mark | **2.79** | **8.29** | canvas fill only as the tint source |
| 01b: rings rebuilt on the iOS mask | 2.79 | 12.03 | ring outline = Apple mask path, inset |
| 02a: mark as ONE glass layer, translucency 0.5 | 26.26 | 20.82 | material |
| 02b: mark as THREE glass layers | 26.26 | 20.82 | vs 02a: RMSE 0.070, max 5/255 |
| 02c: 02b with `lighting: combined` | 26.26 | 20.82 | vs 02b: 0.009, max 5 |
| 02d: 02a, Dark translucency 0 | 26.26 | 20.82 | Dark vs 02a: RMSE 14.0, max 106 |
| 02e: 02a at translucency 0.25 | **10.37** | 11.17 | mark still reads white |
| 03: rings as a translucent glass ring, mark flat | 2.79 | 15.88 | the bevel as material |
| 04: no plate layer, 2-stop vertical canvas | 29.11 | 26.08 | the sheen flattened |
| 05: 03's ring + 02a's mark | 26.26 | 24.85 | |
| 06: 03's ring + mark at 0.25 / Dark 0 | 10.37 | 17.57 | recommended |

2.79 is the CoreSVG stop-law floor on the saturated ramp ("SVG gradients
under the flat gate"); 26.26 is the single-glass-layer material band
(icatcher 26.67 at the same 0.5); the material's cost is roughly linear in
translucency here. One layer vs three, and individual vs combined lighting,
are invisible for a mark whose pieces never touch. Dark translucency is what
turns a tinted glass mark copper; zeroing it in Dark (the sodes-decant form)
is the right default. The iOS mask's corner cut (110 px) is deeper than the
official rx-55 rect's (64 px), so verbatim rings thin to nothing on the
corner diagonals — the only place 01 is not the official picture.

**Decision: 06 without the rim.** No glass ring and no trace of the
official outer/inner rings, so nothing outlines the plate in either
appearance. Shipped as `platforms/rss/RSS.icon`, source `official-svg`:

- `Assets/body.svg` — the official 7-stop gradient on a full-bleed 256
  rect, its line rewritten to `userSpaceOnUse` (30.06,30.06)→(225.94,225.94)
  so it paints the body pixel-for-pixel; `glass: false`, `scale: 4`,
  opacity `{1, dark 0}`.
- `Assets/mark.svg` — dot + arcs verbatim, ONE `glass: true` layer,
  `fill-specializations` light `gray:1` / dark a 2-stop gradient along the
  official diagonal (`#e7772f→#db5f2a`, the ramp sampled where the mark's
  bbox meets the line); group `specular`, `shadow {neutral, 0.6}`,
  `translucency-specializations` 0.25 / dark 0, `lighting: individual`.
- Canvas: `#f18a34→#e6742f` vertical — the ramp's centre column resampled
  at the canvas-inset rows — present only as the tint source and the
  dark-status composite's plate; invisible under the opaque body in
  Default.

Flat facet (`flatSource: official`): `icon.svg` is the same gradient with
its line scaled 32/256 (`3.7575→28.2425`) on a full-bleed plate and the
mark verbatim under `scale(.125)`, rings dropped — central RMSE **0.16**
against the official (Chrome vs Chrome); `badge.svg` the same in the house
clip.

**Final drift** (`audit-facet-drift.mjs --only rss`): central **9.59**,
frame 13.36, maskΔ 1.8%, meanΔ −3.4/−6.0/−8.1, glass 1/2+s. The earlier
0.85 was a glass-off pair; this number is the quarter-strength material on
one layer, where the ledger's band starts. hasDark stayed true from
build-assets; dark-status audit not run. Scratch artefacts (all candidate
bundles, sheets, NOTES.md) lived in the session scratchpad `rss-glass/`.

## Drift diagnosis: the worklist split by method (2026-09-18)

`pipeline/audit-drift-diagnosis.mjs` reads the audit's `--json` rows, the
`--sheets` triptychs and `fit-flat-glyph.mjs`'s transforms, and files every
pair above the 5 floor under the method that would move it, into the
committed `apps/web/lib/drift-diagnosis.json` (build-data merges it; six
dev-only lenses `drift: registration | plate | geometry | artwork | shading
| material` read it). Signals and thresholds: glass layers > 0 → material
(and nothing else — the sheen confounds every other signal); ≥ 15% of crop
pixels over 40 → artwork; a channel mean ≥ 3/255 → plate; a fit offset
≥ 0.08 units or scale ≥ 0.8% → registration; ≥ 50% of the residual energy
within 2 px of the flat's own colour edges, with none of the above →
geometry; the rest → shading. A pair can carry several causes; the lens
shows it under each.

Today (73 pairs; 43 at the floor):

| method | pairs | members (central) |
| --- | --- | --- |
| registration | 3 (+4 secondary) | playapod 26.03, podcastparrot 13.87, listennotes 10.59; also globalplayer, playerfm, castbox, spreaker |
| plate | 7 | playerfm 23.28, castbox 22.62, audible 20.68, spreaker 16.42, podbean 12.51, pocketcasts 7.56, antennapod 5.77 |
| geometry | 9 | podcastapp 22.70, anytimeplayer 19.19, fountain 17.95, podverse 13.13, snipd 8.33, iheartradio 6.11, hark 5.26, pandora 5.18, soundcloud 5.17 |
| artwork | 1 | globalplayer 34.65 |
| shading | 0 | — |
| material | 8 | apple 55.32, moonfm 39.10, icatcher 26.67, castamatic 25.67, sodes 24.67, podcastrepublic 14.89, overcast 10.99, rss 9.59 |

Two readings to keep in mind. `fit-flat-glyph` could not isolate a glyph
for audible, anytimeplayer, fountain, podcastrepublic and iheartradio
(their marks touch the plate palette), so their registration is
unmeasured, not zero — run `refine.mjs` on them before trusting
"geometry". And podcastparrot's 1.52-unit fit is the instrument reading
the bird's plate-coloured chest as glyph; its flat is already registered
(ledger, "Vector flat facet").

Priority, by expected drift removed per unit of work: registration first
(a measured transform, minutes each, and it unlocks vector swaps —
playapod alone is 26), then plate (a per-row median refit off the shipped
raster; playerfm/castbox/spreaker carry both), then geometry (primitive
measurement, downcast-style, an hour each), then globalplayer (a redraw
from its glossy artwork), and material last — it is the metric, not the
flats: the right move there is a material-off score, the same bundles
rendered with glass/specular disabled, so the lens measures artwork alone.

### playapod: the maintainer's redrawn reel becomes the bundle (2026-09-18)

**A chosen departure from the App Store raster, not a drift fix.** The
maintainer redrew Playapod's glyph by hand (`icon.svg`: a `#4352B7`
plate, a white disc, three stadium spokes with dots, a hub ring, an axle
and three rim notches — the radially symmetric reel the official raster
only attempts) and wants that glyph in the Liquid Glass bundle. The
raster bundle (`appstore-artwork-split`, `Assets/glyph.png` +
`glyph-dark.png`, drift 26.03, diagnosed "registration" the same
morning) was dropped and the bundle rebuilt from the flat; the flat was
NOT registered to the raster and must not be — the 27.88 (light) /
18.13 (dark) central difference between the old and new renders at 512
is the redraw, by design. `flatSource: "drawn"`.

Builder: `build-svg-icons --only playapod` → `flat-svg` (gate 2.29 vs
Chrome, no dropped-filter diversion), split → `flat-svg-split` (solid
plate lifted into the canvas, single bare `Assets/icon.svg` layer). But
the Dark rendition came out UNTINTED: white reel on the gray canvas
(254,254,254 where the old baked `glyph-dark.png` read 66,81,182). The
flat paints its spokes/hub/axle/notches in the plate colour, so the
layer fails the tint law's near-white gate; and the builder's
`needsWhiteGlyph` (mean luma < 110) sees a mostly-white glyph, so it
emits no twin either — the mixed-tone gap of 2026-09-14 again, from the
white-dominant side. A retint twin cannot fix it: those details must be
HOLES (as the old bake knocked them out), not paint.

Fix in the SVG's feature use, same numbers, no redraw: the
plate-coloured elements moved out of the paint and into `clipPath`s
applied to the white disc (spokes + dots + notches; the hub circle) and
to an uncut white ring circle on top (the axle) — the flat renders
identically and the layer is one white paint, so ictool tints it.
Three probes to get there, each ictool-rendered against the painted
bundle's Light (the pass criterion) and Chrome-rendered against the
original flat:

- clip-rule="evenodd" on a `<clipPath>` with a full rect + hole
  elements: ictool 44.56 (no holes at all), and per spec a clipPath is
  the UNION of its children — librsvg's toggling across children
  (0.09) is the non-standard reading, so this would also have broken
  in browsers. Rejected.
- one `<path clip-rule="evenodd">` per clip (rect + holes as
  subpaths, rotated stadiums converted to absolute path data): Chrome
  0.73 (identity), ictool still 44.56 — **ictool ignores `clip-rule`
  (and `fill-rule`) evenodd inside a clip; it fills nonzero.**
- nonzero with the outer rect wound COUNTER-clockwise and every hole
  clockwise (the maintainer's verbatim notch paths are already
  clockwise, so nothing of theirs was reversed): Chrome 0.73 / max 71 /
  266 px over 8 at 512², ictool Light 0.63 / max 35 / 290 px — edge
  antialiasing only. Adopted; the built bundle is byte-identical to the
  probe (0.00) in both appearances. Law: **a hole in an ictool clip is
  a subpath wound opposite to its outer contour; evenodd is not
  honoured.** (`clip-rule="nonzero"` is written explicitly as a marker.)

Dark now reads 67,81,183 on the reel (the canvas default, per the tint
law) with 22,23,24 through the holes; `build-assets --only playapod`
re-measured `hasDark: true`. Facet drift **26.03 → 0.59** (meanΔ 0.0 /
0.0 / +0.2, 0% over 40); diagnosis moved to the floor (`primary:
floor`, no causes); registration worklist −1 (podcastparrot and
listennotes remain). Files: `platforms/playapod/icon.svg`
(construction only), `Playapod.icon` (two PNGs → one SVG layer),
`meta.json` (`source`, `flatSource`, `hasDark`, `appStoreId` kept),
`facet-drift.json`, `drift-diagnosis.json`. Badge untouched (browser
only, painted form is fine). Review sheet old-light | new-light |
old-dark | new-dark and the retired bundle live in the session scratch
(`playapod-work/`).

### iheartradio: the official heart from the brand EPS (2026-09-18)

Source: iHeartMedia's brand kit (`002—iHeartMedia/EPS/`, March 2025),
`iHeartMedia_Vertical_Logo_red.eps` plus the `_white`, `_black` and
`_color_*` siblings. Converted the pandora way (`gs -sDEVICE=pdfwrite
-dEPSCrop` → `pdftocairo -svg`): a 268.66 × 360 pt box, 17 paths, one
flat fill `rgb(77.734%, 0%, 16.869%)` = **#C6002B** (the plate's own top
stop). Paths 5–15 are the wordmark (y ≥ 206); path 16, under `clip-4`
(x 1–268.32, y 0.227–198), is the heart: ONE compound path, five
subpaths, 3,555 chars, nonzero. The clip is a no-op (rendered bbox
identical with and without it), so the path rides without it. The mark's
`d` is byte-identical across the red, white and black variants (md5
f088cfc2…); the white file adds only the colour, so the red EPS is the
source and `#fff` the fill. Isolation was deletion of paths 5–15, nothing
redrawn.

**Same cut?** The shipped `glyph.png` is not an alpha silhouette of the
mark: it is the white heart with the arcs and dot PAINTED red — a flat
(198,0,43), 58,088 px, the App Store art's brighter centre baked into the
split asset — and its dark twin the red heart with those holes cut out.
Registering on alpha reads IoU 0.83 (the holes); registering on the
WHITE pixels is the mark. Official bbox 1.20–268.30 × 0.20–197.70
(267.1 × 197.5, aspect 1.3524) vs the asset's white bbox 96–928 ×
203–820 at 1024 (833 × 618, 1.3479, bbox-centred (512.5, 512.0)): an
aspect gap of 0.33%, two rows. Seed = bbox centres + geometric-mean
scale (0.097622): IoU 0.9945 against the master's white. Hill-climb on
IoU against `glyph.png`'s white (1/32-unit steps down to 1/128, scale
0.3% → 0.05%): **`translate(2.868916 6.340335) scale(.097573)`**, IoU
**0.9954** against both the asset and the master, 661 official-only /
691 asset-only px of 290,521 — a one-pixel fringe on every edge, no
128-row band above 369 px. Verdict: the same heart. The official path
ships in every facet.

**Flat.** Plate untouched (`#C6002B → #AD0026` full height; the canvas
carries its inset resample from the 09-17 round). The mark verbatim
(pdftocairo's separator spaces removed, no coordinate touched), `#fff`,
the transform above. Hex only; the `p3-allowlist.json` block (two
triples left over from the old badge gradient, no longer declared
anywhere) removed; flatSource → **official**. Chrome vs the OLD master at
1024: central 5.98, and every central row's plate within 1/255 of the
canvas — the whole red residual was the asset's flat-red arcs (199) over
rows where the plate reads 191 → 184. So the 09-17 entry's "radial
vignette" was never in the master; the split asset's arcs were. Audit:
**6.11 → 3.65** (meanΔ +1.7/+0.3/+0.4, 0% > 40), floor.

**Badge.** Bare mark, `viewBox 8 8 24 24`, fitted to the 24-unit box
from the rendered bbox (`translate(7.892175 11.108948)
scale(.089854)`, 17.75 tall, centred), fill `#C6002B` — the EPS's red
replacing the old horizontal `#C90025 → #AA001F` guess. Reads on both
pills; no `badge-dark.svg`.

**Bundle** (3.65 ≤ 5, so the gate opened). `Assets/glyph.svg`: a 1024
viewBox, the same path at the transform × 32 (`translate(91.805327
202.890721) scale(3.122332)`), white. One layer, `image-name`
glyph.svg, `glass: false`, NO opacity- or image-name-specializations;
`glyph.png` / `glyph-dark.png` deleted; canvas untouched; source
`appstore-artwork-split` → **official-svg**. `build-assets --only`: ok
(+dark). Light: white bbox 96–928 × 204–819, IoU 0.9952 against the old
asset. Dark, by the tint law alone: the white mark auto-tints to median
**(188,0,41)** where the App Store's own dark asset read (187,0,41) —
RMSE **1.80** over 264,081 interior px. The developer's dark art is the
tint law's output within 2/255; no dark file needed. Audit **1.19**
(meanΔ +0.1/−0.0/−0.2, edgeShare 0.95), diagnosis geometry → **floor**.
`validate.mjs` green.

Traps: (1) a split asset's alpha is the art's silhouette, not the
mark's — register on the mark's colour, not on alpha (0.83 vs 0.995).
(2) `audit-declared-colors.mjs --only <slug>` on a flat with no
`display-p3` declaration filters every target away and then hangs in
its Chrome swatch step (killed after 6½ minutes; a zero-declaration
early exit is missing). (3) `--sheets` without `--work` writes to the
shared `/tmp/facet-drift-work`; with four sessions auditing at once,
point it at the session scratch.
Review sheet (master light | dark | flat, superellipse @256 | @32 |
old glyph.png | official mark registered; pills; audit triptych):
`scratchpad/iheartradio-work/iheartradio-review.png`.

### listennotes: the maintainer's vector scored against the brand mark (2026-09-18)

The flat (`platforms/listennotes/icon.svg`, the maintainer's own drawing of
the mark, `flatSource: drawn`) was scored against the brand's PNGs and
registered against the bundle's master. Path data untouched throughout.

**Sources.** brand-assets.listennotes.com ships PNG only: "Logo only with
Transparent Background" 610×610 RGBA, "Logo only with White Background"
610×610 RGB, "Logo with Circle" 2520×2520 (white disc in a red ring, the
mark inside at 2.5664× the 610 art — outer ring 636.263/247.915, inner
503.176/196.072 px, agreeing to 0.01%). Every opaque pixel of all three is
#000000 or #B82F00, the brand page's values. The bundle's `glyph.png` IS
the transparent PNG: same 610, same bbox (6,4)–(601,603), same alpha
histogram, silhouette IoU 1.000; today's CDN copy has a different sha256
(1,078 of 1.49 M bytes differ, all sub-LSB on partial-alpha pixels — a
re-encode). The bundle draws it at scale 1.22667 (748.27 pt centred), so
610-px p → 32-unit q = p·0.0383334 + 4.30830.

**The mark measured** (half-coverage crossings, least-squares circles and
5-parameter ellipses, on the 610 art; the 2520 art reproduces every number
within 0.1 px after the registration scale): ring centre (254.002,
252.002), inner r 196.072, outer r 247.915 (thickness 51.843; edge rmse
0.05 px, centres coincident to 0.001 px); handle = a rotated ELLIPSE, not a
capsule (its width runs 191 → 245 → 0 px): centre (495.969, 489.970),
semi-axes 139.972 × 47.519, major axis 43.999°, passing 3.1 px off the ring
centre, inner end under the ring band, tip at r 479.35 (rmse 0.045 px);
shadow: axis-aligned ellipse centre (239.000, 591.001), 122.713 × 13.016
(rmse 0.037); dot (171.000, 337.000) r 31.733; three quarter-annuli with
flat on-axis ends and their OWN centres — (152.45, 351.83) r 74.66/108.75,
(153.09, 355.41) r 135.04/171.38, (156.68, 346.89) r 194.86/231.40, strokes
34.09 / 36.33 / 36.54, none centred on the dot. Integer-valued centres and
radii throughout: the 610 PNG was exported from a vector on that grid. A
primitives-only SVG at these numbers scores silhouette IoU 0.9975 black /
0.9847 red / 0.9947 ink against the PNG (the residual a 1-px antialiased
rim). Instruments and every fit: the session scratchpad `listennotes-work/`
(`lib.mjs`, `fitmark.mjs`, `iou.mjs`, `NOTES.md`).

**The maintainer's drawing vs the brand mark**, same fits on a 2048 Chrome
render of icon.svg, mapped to the 610 frame at the bundle framing (before
registration):

| primitive | quantity | brand PNG (px @610) | maintainer SVG (px @610, bundle framing) | Δ px | Δ 32-units |
| --- | --- | --- | --- | --- | --- |
| ring | centre x | 254.00 | 254.20 | +0.20 | +0.0078 |
| ring | centre y | 252.00 | 252.31 | +0.30 | +0.0117 |
| ring | inner r | 196.07 | 195.80 | -0.27 | -0.0103 |
| ring | outer r | 247.91 | 247.57 | -0.35 | -0.0133 |
| ring | thickness | 51.84 | 51.77 | -0.08 | -0.0030 |
| handle ellipse | centre x | 495.97 | 495.90 | -0.07 | -0.0026 |
| handle ellipse | centre y | 489.97 | 489.94 | -0.03 | -0.0013 |
| handle ellipse | semi-major a | 139.97 | 137.90 | -2.08 | -0.0796 |
| handle ellipse | semi-minor b | 47.52 | 45.94 | -1.58 | -0.0606 |
| handle ellipse | axis angle | 44.00 | 43.97 | -0.03° | — |
| handle ellipse | tip r from ring centre | 479.35 | 476.58 | -2.77 | -0.1060 |
| shadow ellipse | centre x | 239.00 | 238.86 | -0.14 | -0.0052 |
| shadow ellipse | centre y | 591.00 | 591.01 | +0.01 | +0.0004 |
| shadow ellipse | semi-axis a | 122.71 | 123.25 | +0.53 | +0.0204 |
| shadow ellipse | semi-axis b | 13.02 | 12.94 | -0.08 | -0.0030 |
| dot | centre x | 171.00 | 171.34 | +0.34 | +0.0130 |
| dot | centre y | 337.00 | 337.31 | +0.31 | +0.0119 |
| dot | r | 31.73 | 31.72 | -0.01 | -0.0006 |
| arc 0 | centre x | 152.45 | 152.89 | +0.44 | +0.0168 |
| arc 0 | centre y | 351.83 | 352.21 | +0.38 | +0.0147 |
| arc 0 | inner r | 74.66 | 74.89 | +0.23 | +0.0087 |
| arc 0 | outer r | 108.75 | 108.43 | -0.32 | -0.0124 |
| arc 0 | stroke | 34.09 | 33.54 | -0.55 | -0.0211 |
| arc 0 | top end x | 152.02 | 152.50 | +0.48 | +0.0185 |
| arc 0 | right end y | 351.00 | 351.45 | +0.45 | +0.0171 |
| arc 1 | centre x | 153.09 | 153.40 | +0.31 | +0.0117 |
| arc 1 | centre y | 355.41 | 355.93 | +0.52 | +0.0201 |
| arc 1 | inner r | 135.04 | 136.24 | +1.20 | +0.0458 |
| arc 1 | outer r | 171.38 | 170.17 | -1.21 | -0.0465 |
| arc 1 | stroke | 36.33 | 33.93 | -2.40 | -0.0919 |
| arc 1 | top end x | 152.02 | 152.54 | +0.52 | +0.0199 |
| arc 1 | right end y | 353.98 | 354.38 | +0.40 | +0.0155 |
| arc 2 | centre x | 156.68 | 156.74 | +0.06 | +0.0024 |
| arc 2 | centre y | 346.89 | 347.66 | +0.77 | +0.0296 |
| arc 2 | inner r | 194.86 | 194.89 | +0.03 | +0.0011 |
| arc 2 | outer r | 231.40 | 231.83 | +0.43 | +0.0164 |
| arc 2 | stroke | 36.54 | 36.94 | +0.40 | +0.0152 |
| arc 2 | top end x | 158.04 | 158.38 | +0.34 | +0.0130 |
| arc 2 | right end y | 347.95 | 348.26 | +0.31 | +0.0118 |

Silhouette IoU vs the brand PNG 0.9805 black / 0.9624 red / 0.9762 ink
(94,841 vs 95,870 black px, 28,263 vs 29,006 red) — the deficit is a
~0.3 px rim on every edge (the +0.2/+0.3 px centre and the 0.3-px-small
radii), not a shape error, except the handle (2.1 / 1.6 px short on its
semi-axes: tip 2.8 px short, 3.2 px thinner at the widest) and arc 1
(stroke 2.4 px light: inner radius +1.2, outer −1.2).

**Registration** (transform wrapper only, `<g transform="translate(-.034
-.034) scale(1.0015)">` around everything after the plate): local grid
search scored the audit's way (Chrome @1024 → lanczos 256 → central
51..204 RGB RMSE vs the P3→sRGB master), identity 10.593 (= the audit's
10.59, so the instrument agrees), `fit-flat-glyph`'s seed translate(−.0562
−.1033) scale(1.00549) scored WORSE at 16.548 (its width-ratio scale is
biased by the handle), coarse 0.1 / 1% → identity, 0.025 / .25% →
(−.05, −.05, 1.0025) 9.629, 0.008 / .1% → (−.034, −.034, 1.0015) **9.477**.
The +0.15% is the ring's outer radius (247.57 → 247.94 vs the brand's
247.92); the shift is the centre. Facet drift **10.59 → 9.45** (frame
16.37, maskΔ 1.8%, meanΔ −0.8/−1.2/−1.3, 1% of the crop > 40).
`fit-flat-glyph` now reads translate(−.0124 −.0437) scale(1.00274), under
the diagnosis thresholds; the entry moves registration → **geometry**
(edgeShare 1.00).

**What carries the 9.45** (residual energy of the central crop by region,
regions = the brand fits ±1.5 px): arc 1 **47.9%** (region RMSE 30.6),
handle **45.6%** (26.0), ring 4.9% (4.2), arc 2 1.0%, arc 0 0.3%, dot 0.2%,
plate 0.0%. Floors measured alongside: the brand PNG itself placed at the
framing through Chrome scores 0.68 against the ictool master (the master
is the PNG; no raster-softness tax), and a flat drawn at the brand fits
above scores **3.34** (its residual: the three arcs' antialiased edges,
92% of a small number). So the drawing is two primitives away from the
5 gate: the handle ellipse (a → 139.97, b → 47.52 at 610, i.e. +0.080 /
+0.061 units) and arc 1 (inner r 135.04, outer 171.38: −0.046 / +0.047
units). Maintainer's call.

**Bundle left as is** (central > 5): `official-artwork`, the positioned
two-layer twin; Dark rendition byte-identical before/after (RMSE 0.00).
Not touched: badge.svg (its own coordinates, not the audit's subject).
`meta.json` gains `flatSource: "drawn"`. Sheet (master | registered flat
under the superellipse mask | old dark | dark now | the brand-fit flat, not
shipped): scratchpad `listennotes-work/listennotes-review.png`.

### audible: the official Solar chevron (2026-09-18)

Audible's press kit (`Audible_Logos`, Illustrator 27.4, 2023-04-25) ships
the chevron as `8_Chevron/Vectors/Audible_Chevron_Solar_RGB.eps`. Converted
without redrawing — `gs -dEPSCrop -sDEVICE=pdfwrite`, then `pdftocairo
-svg` — it is ONE `evenodd` path of four subpaths (outer arc, chevron band,
middle arc, inner arc), 1.6 KB, artboard 408 × 249.46 pt, on-curve extents
0.4414–407.5586 × 0.0039–248.9219 (407.117 × 248.918, aspect 1.6356; a
10× Chrome render reads 0.4–407.6 × 0–248.9). No gradients, no clips
beyond the artboard rect. The White EPS converts to the same single path
in white. Colour trap: the "RGB" EPS is CMYK inside — its only fill
operator is `0 0.43457 1 0 k` (`%%DocumentProcessColors: Magenta
Yellow`), so pdftocairo's `rgb(96.93%, 58.43%, 6.14%)` ≈ (247,149,16) is
poppler's CMYK→RGB conversion, not a brand number. The kit's RGB rasters
are sRGB-tagged and unanimous: `Audible_Chevron_Solar_RGB.png` modal
(255,159,0) over 555,881 px, SolaronWhite/WhiteonSolar JPGs (255,159,0) /
(254,160,0). **Solar = #FF9F00** (CMYK 0/43/100/0); recorded, and used on
the badge.

**How the shipped artwork places the chevron.** The bundle's Android
foreground `glyph.png` (1024², white, modal 255,255,255) has α≥128 bbox
109–930 × 265–771 (822 × 507, centroid 548.4, 501.8) but α>0 bbox
42–995 × 203–830 (954 × 628): the 60–70 px surplus is a baked drop
shadow (alpha left of the α≥128 edge 146, 66, 43, 24, 12, 5, 1 at
0…60 px; max α 91 anywhere beyond 6 px of the silhouette). The master
`packages/refraction/assets/audible.png` is already build-assets'
P3→sRGB squash (no ICC; `withIccProfile("srgb")` is a no-op on it, pixels
identical), and its white region (α>200, min(r,g,b)>200, rows 100–923;
row 0 carries ictool's rim and pollutes an unbounded read) is 111–927 ×
269–768 = 817 × 500. Threshold-corrected (the B channel crosses 200 at
coverage 0.747, so each edge sits ±0.5 px inside the read) the box is
110.75–928.25 × 268.75–769.25 = 817.5 × 500.5, aspect 1.6334 — 0.13%
from the official path's; the height ratio 1.0013 is the V tip and arc
apex biasing the vertical read and was not chased.

**Registration, not drawing.** Scale from the vertical-edge width,
817.5 / 407.117 = 2.008021 px/pt = 0.062751 per 32-unit; translation from
the bbox centres (519.5, 519.0 px ↔ 204.0, 124.463 pt):
`translate(3.4332 8.4086) scale(0.062751)`, path verbatim. A first pass
took the path's numeric minimum (−0.836, an off-curve control point) as
the top and sat 0.85 px low; the on-curve extents fixed it. The Chrome
render at 1024 under the superellipse mask reads white bbox 111,269,927,768 =
817 × 500, identical to the master's. `refine.mjs` (SMALL) offers 17.93 →
16.03 at `translate(−.0165 .046) scale(.9955)` — a 0.45% shrink against
an exact silhouette match is fitting the shadow's edge darkening, not the
artwork (the soundcloud rule); not applied.

**The plate, refitted from the layer itself.** `background.png` is the
plate alone (α 255 everywhere). It is NOT x-uniform: TL (255,137,9), TR
(255,156,38), BL (255,157,39), BR (255,183,80); the anti-diagonal
(k, 1023−k) is constant at 156–157 / 38–39, so it is a 45° ramp, and the
diagonal profile is a plateau (137,9) from k = 0 to ~152 then linear to
(183,79) at k = 1016 with no far-end clamp. Model over pixel centres,
s = x + y: R 255; G = 128.9886 + 0.026572·s; B = −3.2211 + 0.040517·s;
clamped to the plateau below s0 = 301.6 px — both channels give the same
s0, = 4.7125 per axis at 32. Residual rms 0.31 (3 ch) whole / 0.27 in the
central crop, max 1.23. The best vertical fit (per-row medians 142/17 →
156/38 → 170/59) leaves max 13 and rms 4.88 (3 ch) inside the central
crop, max 21 whole — measured and rejected by the number, so the flat
carries the diagonal: `linearGradient` (4.7125, 4.7125) → (32, 32)
userSpaceOnUse, **#FF8909 → #FFB750** (fit 183.41 / 79.76 at the corner).
The old flat's (3.367,3.367)→(28.633,28.633) #FF8909→#FFC565 was the Play
export's gradient — (255,197,101) at BR where the shipped layer reads
(255,183,80), the "slightly different gradient" the adaptive-icon round
recorded. Master vs `background.png` on shadow-free plate pixels: ≤ 1.5
RMSE in every 128-px cell of the central rows; the 15–23 in the top and
bottom 128-px bands is ictool's rim highlight in rows 0–30 / 1000–1023
(col 512 row 0 reads 255/208 against 142/17), outside the crop. The
canvas solid `srgb:1,0.61255,0.15039` = (255,156.2,38.4) is the field's
mean; `glyph-dark.png`'s tint over α≥128 averages (255.0,156.9,39.3).

**Files.** `icon.svg` (1.6 KB): the plate above plus the chevron in
#fff (the glyph's own colour), no P3 triple — nothing for the allowlist.
`badge.svg`: a bare Solar mark, viewBox `8 8 24 24`, 24 wide
(`translate(7.974 12.6628) scale(.058951)`, mark box y 12.663–27.337);
the kit ships SolaronWhite and SolaronBlack, the brand's own statement
that the Solar chevron reads on both pills (verified on the built
light/dark pills), so no plate. meta `flatSource: "official"`.

**Numbers.** Facet drift 20.68 → **18.23** (frame 16.98; mean
−6.8/−4.9/−2.4; luma 55%; >40 5%). Decomposed at 256 inside the central
crop by `glyph.png`'s alpha: glyph (α≥128, 31% of the crop) zone RMSE
25.7 and 59% of the error energy; halo (0<α<128, 53.5%) 16.2 and 41%;
plate (α=0, 15.4%) **0.78** and 0%. Master − `background.png` in the
halo by α bucket: 16–31 → (−5.3,−4.0,−2.2) … 96–111 → (−26.2,−18.1,−7.7).
The residual is the developer's baked drop shadow, which a flat does not
carry; diagnosis plate → **shading** (the mechanical rule would still
fire "plate" on the −6.8 R mean, but the plate zone measures 0.78 — the
mean is the shadow's).

**Candidate measured, not adopted.** The same chevron as a bare SVG
layer (`position.scale 32`, the flat's transform verbatim,
`fill-specializations` dark solid `srgb:1,0.61517,0.15408` = the
glyph-dark tint mean, `{1, dark 1}` guard) over the existing
`background.png` and canvas, rendered by ictool: central **1.09** (frame
12.27, mean +0.0/−0.3/−0.8, luma 37%, >40 0%) — the same-artwork floor,
and exactly the shadow's cost (18.23 − 1.09). The gate for the swap was
≤ 5 against the shipped master, not met, so the developer's raster
layers stay (`adaptive-icon-split`, dark via `glyph-dark.png`); bundle
and master restored byte-identical. The swap is one `icon.json` edit if
the maintainer prefers the official vector to the shadow.

**Follow-up, same day: shipped as glass (maintainer's decision).** Before
the swap, one more measurement corrected the paragraph above: the
developer's `glyph.png` is not the official cut. White run lengths at
1024 agree on the band (66–68 px in master and flat at every column) but
not on the arcs — at column 700 the middle arc is 56 px thick in the
master and 70 px in the official path; row 400 spans the arcs over
152 vs 178 px, row 330 over 153 vs 166. So the 18.23 was the baked
shadow AND a different arc drawing, which is why the 59% glyph-zone
share could not have been registration. Probed in scratch (`variants/`,
ictool at 512, both appearances, against the developer's raster):
translucency 0.25 turns the white mark cream (252,239,222 at the band;
the developer's and the brand's chevron is 255,255,255) while 0 keeps it
white; shadow 0.5 reads R 238–241 in the first 8 px below the V tip
against the developer's 239–244, 0.6 reads 234–238 — Apple's shadow is
longer (gone by +36 px at 512 vs +20) but 0.5 matches its near-edge
depth, 0.6 overshoots. A bare white glass chevron with no fill
specialization auto-tints in Dark to (255,155,38) — the canvas's own
(255,156,38), and the old `glyph-dark.png` convention (255,163,48) —
so no dark fill is declared (an explicit `srgb:1,0.61517,0.15408` read
255,157,40, indistinguishable). **Chosen: translucency 0, shadow neutral
0.5, group `specular`, `lighting: individual`, auto-tinted Dark.**
Bundle (`Audible.icon`, source `adaptive-icon-split` → `official-svg`):
`Assets/chevron.svg` (the flat's chevron alone on a 32 box, official path
verbatim, `translate(3.4332 8.4086) scale(.062751)`, ONE `glass: true`
layer at `scale: 32`); `Assets/plate.svg` (the measured 45° ramp
(4.7125,4.7125)→(32,32) #FF8909→#FFB750 on a full 32 rect, `glass: false`,
own group, opacity `{1, dark 0}`) over the unchanged canvas
(`srgb:1,0.61255,0.15039` = the plate's mean, the tint source; gray
dark pin); `background.png`, `glyph.png`, `glyph-dark.png` deleted.
build-assets: light + dark rendered, `hasDark` true. Facet drift
18.23 → **5.81** (frame 12.84, meanΔ −4.0/−2.9/−1.8, luma 96%, >40 0%,
glass 1/2+s) — the flat and the bundle now draw the same path, and the
residual is the material (shadow + specular on one layer) at the bottom
of the band where rss sits at 9.59; recorded as `material` in
drift-diagnosis.json. validate ✓, 276 tests ✓. Sheet:
scratch `audible-work/audible-final-review.png` (old raster light | new
glass light | old dark | new dark | flat | badge pills).

**Follow-up, the measured flat shipped (2026-09-18).** Maintainer's
decision: ship the brand-fit drawing instead of theirs (kept as scratchpad
`listennotes-work/icon-maintainer.svg`). Generator
`pipeline/listennotes-flat/gen.mjs` — every fitted constant above with its
provenance, `node pipeline/listennotes-flat/gen.mjs` rewrites icon.svg,
badge.svg and badge-dark.svg (house format, full-bleed `#fff` plate, one
`#000` path + one `#B82F00` path, the 610 frame placed at the bundle's
framing q = p·0.0383334 + 4.30830). Trap recorded in the generator: an
ellipse emitted as two 180° `A` arcs between its major-axis ends rendered
the handle **0.5 px smaller on both semi-axes** at 610 (Chrome; the SVG
centre solve takes a square root of a near-zero radicand there and
amplifies the 3-decimal rounding of the endpoints) — read back by the same
fitter as a 139.47 × 46.93 vs the constants' 139.972 × 47.519; four quarter
arcs read back 140.02 × 47.49 and every other primitive within 0.05 px.
Silhouette IoU vs the brand PNG 0.9979 black / 0.9950 ink. Registration
(same wrapper search): identity is the optimum at all three grid levels
(3.320; nearest 0.008-unit neighbours ≥ 3.83), so `REG` stays zero — the
bundle framing was the registered placement. Facet drift vs the
official-artwork master **9.45 → 3.33** (meanΔ 0.0/0.0/0.0, 0% > 40).

Bundle rebuilt through `build-svg-icons --only` (flat-svg central 4.15,
split lifts the white plate: canvas `srgb:1,1,1`, dark the gray pin).
The builder emitted ONE bare layer — its `needsWhiteGlyph` gate wants
saturation < 0.18 and the red arcs push this black+red mark over it — and
that Dark shows a black magnifier on the dark plate with only the arcs
reading (dark-old-new.png in scratch): a regression against the brand's
own dark treatment (the White Logo the old twin carried). Hand-built the
builder's own mixed-tone form: `gen.mjs --twin` writes
`Assets/icon-dark.svg` (the mark alone, every paint white — what
`retintDark(…, "#ffffff")` would emit), the layer swapped to
`image-name-specializations` icon.svg / icon-dark.svg with the `{1, dark 1}`
guard. Source `flat-svg-split`, `hasDark` true from build-assets; light
rendition unchanged by the guard (RMSE 0.00). New Dark vs the old
positioned `glyph-dark.png` twin (scale 0.88781, translation −30,10): RMSE
36.08 over opaque pixels, white-mark x-extent 146–879 → 146–875 px,
centroid (498.1, 515.7) → (494.1, 508.0) — the old twin had been placed to
coincide with the light framing, so the new Dark keeps the app's dark
placement AND the light placement; the 36 is the White Logo export's own
geometry (a different cut: shorter shadow, fatter handle) against the
measured mark. Final drift against the rebuilt bundle **0.98** (frame
14.98, the flat-svg floor; diagnosis → floor, fit identity). Badge: the
bare-mark form this platform already used, `viewBox 8 8 24 24`, the mark's
analytic ink bbox fitted to the box (k 0.040005, the 599.93-px height →
24, centred), `badge-dark.svg` the same in white (black cannot read on the
dark pill; the brand's dark logo is white). `flatSource: drawn`
(measured). validate green; `@podlink/icons` tests 276/276. Sheet (master
| new flat under the superellipse mask | old dark | new dark | badge on both
pills): scratchpad `listennotes-work/listennotes-review-final.png`.

### soundcloud: the official mark from the brand SVG (2026-09-18)

The maintainer supplied SoundCloud's mark as a real vector
(`soundcloud-logo.svg`, viewBox `0 0 75 33.51`, one compound path — the
cloud and the seven bars — with no fill, so it inherits black). Until
now the flat was a drawn mark registered against the App Store raster
(5.17 after the near-floor round, diagnosed `geometry` with a 0.8%
aspect gap the ledger chose not to chase). The official vector settles
that question: its proportions are the truth, and the gap belongs to the
raster.

**Measured.** The path's `getBBox` is 0.0174→75.0044 × −0.0000→33.5689,
i.e. 74.987 × 33.569 units, centre (37.511, 16.784). The bundle's
`glyph.png` at 1024 (alpha > 127): bbox 113–910 × 344–697 = **798 × 354**,
centre (511.5, 520.5), alpha-weighted centroid (573.1, 551.2); 97.5% of
its fully opaque pixels are exactly (18,18,18) = `#121212`, the rest the
split's orange fringe — so the mark ships near-black, not black.
`glyph-dark.png` is the same silhouette (798 × 352) in pure (255,85,0).
The master (`packages/refraction/assets/soundcloud.png`, P3→sRGB via
`withIccProfile("srgb", {attach: false})`) puts the dark mark at the same
798 × 352 / (511.5, 520.5), and every glyph-free row and side band reads
median (255,84,0) — the declared `#FF5500` within 1/255, so the plate
stays.

**Placed by width** (fit-flat-glyph's rule): s = 24.9375/74.987 =
0.332558, `translate(3.509826 10.683836)`. Chrome-rendered at 1024 that
lands the mark at 797 × 357 @ (511, 520) against the shipped 798 × 354 @
(511.5, 520.5): width within a pixel, height 3 px taller — an aspect gap
of **0.91%** by direct alpha bbox, 1.23% by fit-flat-glyph's palette
method (795 × 356 vs 798 × 353). Under the ~1% bar, and the official
proportions are kept either way. Central RMSE at that placement: 7.16
(refine metric).

**Grid search** (`refine.mjs`, coarse 0.1 unit / 1% → fine 0.008 /
0.1%, 275 renders, central-60% crop at 256 vs the P3→sRGB master):
7.16 → **5.27** at `translate(.058 .042) scale(.9965)` on top of the
width placement, composed into the single shipped transform
`translate(3.555542 10.688443) scale(0.331394)` (795.2 × 356.0 px at
1024; the composed file re-scores 5.27). The search gives up 0.35% of
width to buy height — what a similarity fit does across an aspect
mismatch. Diagnostic only, never shipped: a y-only ×0.99 on the grid
optimum reads **3.91** (×0.995: 4.50; the width placement with y ×0.985:
4.85), so the residual is the App Store raster's mark being ~1% squatter
than the brand's own vector, not the cloud's cut or the bars.

**Flat.** `icon.svg` in the house form: full-bleed `#FF5500` plate, the
official path verbatim in `#121212` under the one transform, no defs, hex
only (no P3 declared; `p3-allowlist.json` has no soundcloud block and
gains none; `audit-declared-colors` not run — it hangs on flats without
P3). `flatSource` → **official**. `badge.svg` keeps the form the old
badge used — the bare mark, no plate, no squircle, `viewBox 8 8 24 24`,
`#FF5500` — fitted to the 24-unit box by width
(`translate(7.994419 14.628052) scale(0.320056)`: x 8→32, 10.74 tall,
centred on y 20); reads on both pills, no `badge-dark.svg`.

**Facet drift** (`audit-facet-drift --only soundcloud --sheets`, on the
built static): 5.17 → **5.45** central, frame 12.87, maskΔ 1.8%, meanΔ
+0.9/+0.1/−0.1, luma 47%, 1% of the crop > 40, 0/1 glass. Diagnosis
stays `geometry` (edgeShare 1.00, struct 0.009; fit-flat-glyph's own
width fit `translate(−.0446 −.0144) scale(1.00377)` is the pure width
placement the grid search already scored worse). Note the instrument
gap: refine renders `platforms/…/icon.svg` at 256 directly (5.27); the
audit scores the house-masked static resampled from a larger render
(5.45) — the audit's number is the one recorded.

**Bundle: left as is.** 5.45 is over the ≤ 5 rebuild gate, so
`Soundcloud.icon` stays `appstore-artwork-split` (`glyph.png` /
`glyph-dark.png`, canvas `#FF5500`, `appStoreId 336353151`) and the
residual is carried by its `glyph.png` — the App Store artwork's
rendition of the mark, 798 × 354 where the official vector at matched
width is 795 × 356. A rebuild from the flat would give the builder's
`fill-specializations` dark solid (the mark recoloured `#FF5500` on the
gray canvas), which is what `glyph-dark.png` already is — a maintainer
call, since it would replace the shipped rendition with the brand
vector and put the glass facet on the official proportions too. Sheet
(master | flat @256 under the superellipse mask | old dark | dark, unchanged |
badge on both pills): `scratchpad/soundcloud-work/soundcloud-review.png`.

**Follow-up, bundle rebuilt from the official flat (2026-09-18).**
Maintainer's position, taken the same day for Playapod and Podcast App:
the brand's own vector outranks the App Store raster's 1% squash. So the
gate above was overruled and `Soundcloud.icon` was rebuilt through
`build-svg-icons --only soundcloud` (old bundle removed, bundles cleared,
`appStoreId 336353151` restored into the bundle entry, where the other
rebuilt `flat-svg-split` bundles keep it). The flat passed as `flat-svg`
at central 2.44 and the split lifted the solid: canvas `srgb:1,.3333,0`
/ dark `gray:0.192 → 0.078`, one bare SVG layer (`Assets/icon.svg`, the
flat minus its plate, scale 32) carrying the predicted
`fill-specializations` dark solid `srgb:1,.3333,0` — the one-file form,
no twin PNG. Source `appstore-artwork-split` → **flat-svg-split**,
hasDark true from build-assets.

Against the old renditions at 512 (both sides P3→sRGB): Dark vs the
`glyph-dark.png` rendition frame RMSE **4.96**, central 6.81, mark median
(254,85,1) vs (255,84,1), plate identical (median 24,25,24; centre
column 28/23/19 at the quarter rows), 2.79% of pixels over 2/255 and
0.84% over 24/255 — the edge band of the mark going 398 × 175 → 397 × 178,
i.e. the raster's aspect residual retired with the raster. Light vs the
old master: frame 5.09, central 7.00, mark (18,18,18) and plate
(255,85,0) in both, bbox 398 × 176 → 397 × 178, same story. Facet drift
after the locked package build: **5.45 → 0.64** central (frame 12.31 is
the two masks' corners, maskΔ 1.8%, meanΔ +0.1/−0.1/−0.0, 0% of the crop
over 40); `fit-flat-glyph` reads identity (795 × 356 @ (511.0, 519.5) on
both sides, 0.00%). Diagnosis entry → `floor`; the `geometry` residual
that the near-floor round declined to chase is gone because both facets
now draw the official proportions. Snapshots patched in place, validate
73/73, tests 276. Sheet (master | flat @256 under the superellipse mask | old
dark from glyph-dark.png | new dark | badge on both pills) regenerated at
the same path.

### pocketcasts: the plate's 4/255 (2026-09-18)

The diagnosis filed pocketcasts (7.56, `glass 0/2+s`, signed
−3.7/−4.1/−4.1) under `plate`. Measured, the plate is not where the
4/255 lives. The bundle's canvas is the untouched default
`srgb:0,0.533,1` blue, fully covered by the opaque `Group 1.png`; that
PNG (untagged, 8-bit) paints 244,62,55 on every plate pixel, which is
`#F43E37` — the flat's declaration, and Pocket Casts' own roundel red.
On glyph-free margins (rows 30–140 / 884–994, cols 250–774, and the
mirror columns) the Chrome render of the flat reads 244.00/62.00/55.00
and the master (P3→sRGB squashed, already untagged, so
`withIccProfile("srgb")` is a no-op) reads 245.0/62.0/55.0, flat from
row 64 to row 940, +1 in red only. The sRGB→P3 8-bit→sRGB round trip
of 244,62,55 lands at 244.04/61.70/55.64 → 244,62,56, so the +1 is not
quantisation and not a wrong-space transcription (a P3-coded 245,62,55
would decode to 255,28,39); it is the layer's material lifting the
plate by one code (specular on, translucency 0.5). The rim brightens
above that only in the outer 32 rows (row 32: 247,65,57; row 16:
255,76,70).

Where the mean comes from — the central crop split by the FLAT's own
pixel class at the audit's 256:

| class | share of crop | glass−flat mean |
| --- | --- | --- |
| plate (red) | 55.8% | **+1.02 / +0.02 / +0.02** |
| glyph (white) | 39.6% | **−10.36 / −9.91 / −9.89** |
| edge (mixed) | 4.6% | −4.70 / −5.57 / −5.60 |

The white P renders as a neutral light gray on the master (235 at the
top of the ring, 239 mid, 246 at the left; the flat paints 255), and
0.40 × −10 ≈ −4 is the whole signed mean; luma share 98% says the same.
That is the layer's material on a non-glass layer (`glass: false`,
`specular: true`, `translucency 0.5`, neutral shadow 0.5), which the
diagnosis's plate gate (`glassLayers === 0 && |signed| ≥ 3`) cannot
tell from a plate offset because it keys material on glass layers only.
Counterfactual, in scratch: a `#F53E37` plate (matching the master's
245) moves central 7.59 → 7.58 and worsens the red mean −3.75 → −4.33.
So the flat is unchanged — `#F43E37` is the developer's own value,
transcribed in the correct function (an sRGB PNG pixel → hex), and the
badge carries the same plate. Facet drift **7.56 → 7.56**; the
diagnosis entry is refiled `primary: material` by hand (the tool's own
definition is "glass layers/specular", and this bundle is specular).
No P3 declaration, so `audit-declared-colors` was not run and the
allowlist is untouched. Rule for the next reader: **before recolouring
a `plate` pair, split the signed mean by the flat's pixel classes — a
mean that lives on the glyph pixels is material, whatever the layer's
`glass` flag says.** Sheet (master | flat @256 under the superellipse mask |
4×|diff|, the plate reads black):
`scratchpad/pocketcasts-work/review-sheet.png`.

### spreaker: the flat assembled from the bundle's own layers (2026-09-18)

The drift diagnosis filed spreaker under plate (+registration) at
**16.42**: glass−flat means +1.2/+9.1/+15.7 and a fit of
`translate(0.1857 0.1638) scale(0.98782)`. The bundle needed nothing —
it is the round's first all-vector Android adoption (`adaptive-icon`,
`Assets/background.svg` + `Assets/star.svg`, the APK's VectorDrawables
path-for-path). The flat was a drawn approximation of both layers: an
11-vertex star under an inner-shadow filter, on a white →
`display-p3 .9059 .8745 .7647` ramp that reached full strength at row
32, with a cream radial (`.9882 .9451 .8627` at .97 → `#EB9A00` at 0,
r 16) for the glow. The developer's plate is a different object: the
launcher tile is a 61.63-dp crop of the 108-dp canvas, so the icon sees
only the middle of a gradient that holds white to 57% of the 448 tile
and, at the icon's bottom edge, is only t = 0.785 of the way to
`#e7dec2` — half the cream the old flat painted there (the +9 G / +16 B
signature). The glow is `#eb9a00` → transparent at `fill-opacity .2`,
r 171.73 of 448, centred on the tile, not on the icon.

Rebuilt per the icon-to-flat-svg route with zero drawn geometry. Both
layers are 1024-native with no `position`, so the placement is
`scale(.03125)` and nothing else:

- **plate** — background.svg's two gradients pushed through its own
  `scale(16.616633) translate(-23.75,-23.1875) scale(0.24107143)` chain
  into the 32 box (448-space → 32-space is k = 0.12518111, origin
  (−12.3327, −12.0406)) and painted on the house full-bleed path:
  linear x 15.7079, y −12.0406 → 44.0406, stops `#fff` / `#fff` @ .57 /
  `#e7dec2`; radial centre (15.7079, 16), r 21.4974, `#eb9a00` →
  `#eb9a00` @ 0, `fill-opacity=".2"`. The white hold ends at row 19.93.
- **mark** — star.svg's fill path (`#cc6e00` → `#ffc107` @ .73 →
  `#f4c73f`, userSpaceOnUse in the path's own space) and its glow
  stroke (`stroke-width 8.53333`, radial `#ffc107` @ .24706 → 0)
  **verbatim**, inside the asset's own nested group chain. The
  VectorDrawable's two non-uniform scales, `scale(0.29110512,0.26470588)`
  × `scale(0.4091912,0.45)`, compose with the 16.616633 crop to a
  uniform 1.979334 in both axes (equal to 1e−7), so the stroke stays
  round and no coordinate was rewritten. The star lands at x 5.11–27.97,
  y 3.39–28.61 — the old drawing was 1.2% larger and 0.19 units off, as
  the fit said.

Same instrument, `--only spreaker`, before and after on the same day:

| flat | central | frame | meanΔ R/G/B | luma% | >40 | fit-flat-glyph |
| --- | --- | --- | --- | --- | --- | --- |
| old (drawn star, drawn plate) | 16.42 | 20.95 | +1.2 +9.1 +15.7 | 50% | 3% | translate(0.1857 0.1638) scale(0.98782) |
| **bundle layers verbatim** | **0.95** | 15.10 | +0.5 +0.4 −0.5 | 45% | 0% | **translate(0 0) scale(1.00000)** |

0.95 is the vector-for-vector floor (the flat-svg family scores
0.47–1.68), so the registration step reduced to a measurement: the
fit returns the identity, and no wrapper transform was applied. The
`4x|diff|` sheet is faint concentric rings on the plate and nothing at
the star — the CoreSVG stop law on the two ramps (ictool transforms the
saturated `#eb9a00` and `#cc6e00` stops before lerping; Chrome lerps the
declared stops), the expected residual, measured and left. `frame`
15.10 is the two masks' corners (maskΔ 1.8%). Diagnosis entry:
plate(+registration) → **floor** (struct 0, edgeShare 0.20). The badge
keeps its form — the bare mark, no plate, no clip — but is now star.svg's
two paths verbatim, fitted by the fill path's bbox (369.56 × 407.6 in
the asset's space) to the 24-unit box: `translate(9.063984 7.988224)
scale(.058881256)`; the drawn star and its inner-shadow filter go.
`flatSource: "official"`. Every colour is now the APK's own hex, so the
four `display-p3` declarations leave with the old file; spreaker never
had a `p3-allowlist.json` block and does not gain one. Snapshot:
spreaker 16.42 → 0.95.

## The canvas lerp and the stop law (measured 2026-09-18)

Chasing antennapod's "plate" diagnosis (5.77, meanΔ −0.9/−2.7/−4.9,
edgeShare 0.13, `flat-svg-split` with the flat's `#0AB2F9 → #2C66F4`
lifted into the canvas and inset-resampled). The canvas-inset law was
measured on a grey ramp, which cannot show a colour transform; the
hypothesis was that ictool's CANVAS gradient carries the CoreSVG stop
law (green floor `0.0185·R + 0.0320·B` in linear light) or lerps in
another space for saturated stops. **It does not. The canvas cell is a
plain encoded-sRGB lerp of the declared stops with NO stop transform
— the stop law lives only in the SVG-layer gradient cell.** And
antennapod's residual is not its plate at all: it is ictool's
shadow-blur kernel, measured below as a dilation + widening law.

Instrument (scratch `antennapod-work/{gen,measure}.mjs`): bundles with
antennapod's `icon.json` structure, one fully transparent SVG layer,
canvas fill under test; ictool at 1024 (`--platform iOS --rendition
Default --scale 1`), P3→sRGB via sharp `withIccProfile("srgb")`, centre
column and central-25% row median at rows 105…919 (t = 0…1 per the
inset law), scored against (1) the encoded-sRGB lerp of the declared
stops and (2) the extended stop law (`gradient_stop_ext`, re-implemented
with its gceil table) lerped in extended encoded sRGB, plus a
linear-light lerp for completeness. Solid endpoints rendered both as
`"solid"` and as identical-stop gradients (the catalogue's form): the
two are byte-identical.

| pair (declared, 0–255) | vs (1) declared lerp | vs (2) stop law | linear-light | mean rend−(1) R/G/B |
| --- | --- | --- | --- | --- |
| (a) antennapod `13.5,170.2,248.5 → 40.5,109.8,244.5` | **1.15** (max 4.9) | 1.15 (floor unbound: identical) | 2.75 | −1.23 / +0.12 / +0.60 |
| (b) red → blue `255,0,0 → 0,0,255` | **0.49** (max 2.2) | 25.23 (max 50.1; G predicted 37→50) | 43.42 | −0.21 / +0.05 / −0.08 |
| (c) `#FF9F00 → #EF006B` (the stop-law pair) | **0.92** (max 4.2) | 13.51 (max 40.9; G predicted 39 at t=1) | 21.95 | +0.58 / −0.52 / −0.88 |

Row for row, (b) renders G = 0 down the whole ramp and (c) reaches
`240,0,107` at t=1 — exactly where the SVG-layer cell ("SVG gradients
under the flat gate") renders `241,54,93` at t=0.875. Same stops, two
cells, one carries the law and one does not. Solids: every endpoint
renders within 1.0/255 of its declaration (worst: red→blue's blue
endpoint R +1.0, antennapod's bottom stop B +0.86), and the ramp's end
rows (105, 919) equal the solids within 1 — so the canvas has neither a
stop transform nor a solid soft-knee for in-gamut sRGB.

**The residual that remains is 8-bit P3 quantization, not a law.**
antennapod's raw 16-bit master steps in exact 1/255 quanta of P3-coded
value, and the P3→sRGB matrix amplifies a quantum into ±2 in a small
channel: the canvas's red wobbles 14, 17, 14, 16 at rows 105/142/179/216
(declared 13.5→17.2), non-monotone. A compensated stop pair (both stops
shifted by the measured mean, +1.23/−0.12/−0.60 per 255) moved the
rendered red by only ~+0.6 — sub-quantum — and read −1.86 against its
own declaration; the full bundle went 5.77 → **5.87**. Rejected; the
canvas cannot be steered below ~1/255 in a small channel, and it does
not need to be.

**Every lifted canvas, measured.** The same probe on each lifted or
split canvas's own light stops, with what the stop law WOULD have
predicted (this is the "predicted plate residual" if the canvas carried
the law; where the floor does not bind the two models coincide):

| bundle | source | stops (0–255) | measured vs declared lerp | mean R/G/B | if the stop law applied |
| --- | --- | --- | --- | --- | --- |
| amazonmusic | flat-svg-split | `65,231,240 → 40,212,221` | 1.14 | −1.44 / +0.88 / +0.57 | 1.14 (unbound) |
| antennapod | flat-svg-split | `14,170,249 → 41,110,245` | 1.15 | −1.23 / +0.12 / +0.60 | 1.15 (unbound) |
| rss | official-svg | `241,138,52 → 230,117,47` | 0.60 | +0.33 / −0.17 / −0.49 | 0.60 (unbound) |
| yoto | flat-svg-split | `252,98,68 → 231,70,37` | 0.81 | +1.08 / −0.30 / −0.46 | 0.81 (unbound) |
| rssradio | flat-svg-split | `255,130,7 → 255,80,44` | 0.78 | −0.02 / −0.35 / −0.96 | 0.78 (unbound) |
| iheartradio | official-svg | `195,0,43 → 176,0,39` | **0.43** | +0.21 / 0.00 / −0.33 | **14.46** (G +25 predicted) |
| castbox | appstore-artwork-split | `255,144,77 → 255,99,45` | 0.47 | 0.00 / +0.12 / −0.50 | 0.47 (unbound) |
| playerfm | appstore-artwork-split | `222,47,73 → 190,13,39` | **0.81** | +0.62 / −0.88 / −0.23 | **4.65** (G +7 at the bottom stop) |
| airshow | appstore-artwork-split | `12,7,21 → 38,20,68` | 0.51 | +0.10 / +0.04 / +0.06 | 0.51 (unbound) |

iheartradio's zero-green plate is the independent refutation: the law
predicts a 25/255 green lift and the canvas renders G = 0.0–0.2. No
lifted canvas needs compensating; `resolveGradientFill()`'s
`insetStops()` output is already what ictool paints, to the
quantization floor. (Solids on the saturated cyan and the near-zero
blue read up to 2–3/255 off for the same quantization reason —
amazonmusic R −1.6/−2.1, rssradio's top stop B −2.9 — not a law.)

**So what IS antennapod's −0.9/−2.7/−4.9?** The signed means are
proportional to the plate colour itself (25:140:247 ≈ 0.10:0.57:1
against the residual's 0.18:0.55:1): a 35% black darkening the plate,
i.e. the official drop shadow. Splitting the audit's central crop by
pixel class read off the FLAT (plate = within 3/255 of the flat's own
ramp; glyph = the white mark and light-blue rings; shadow band = the
rest; `split.mjs` reproduces the audit's 5.77 exactly):

| class | crop share | RMSE | mean master−flat R/G/B | share of central² |
| --- | --- | --- | --- | --- |
| plate | 9.8% | 8.57 | −2.05 / −6.65 / −12.31 | 22% |
| glyph | 41.8% | 0.95 | +0.14 / +0.15 / +0.30 | 1% |
| shadow band | 48.4% | 7.29 | −1.65 / −4.37 / −7.95 | 77% |

And the "plate" class residual is a function of distance to the flat's
nearest shadow pixel (1024 px; the declared σ is 22.6 px): d<4:
−10.1 B; 8–16: −3.8; 24–32: −0.7; 32–64: −0.3…+0.8 — the plate agrees
within 1/255 once past ~1.5σ of any shadow, and the diagnosis lens's
"channel mean ≥ 3 → plate" rule read the shadow's tail as a plate.
Beyond ~64 px (i.e. near the squircle edge, outside the crop) the sign
flips to +2…+4: ictool's edge rim, also not the plate.

**ictool's shadow kernel: dilated by 0.5 units, σ + 0.26 units, and a
plateau clip under a tight filter region (`kernel.mjs`,
`kernel-fit.mjs`).** A white bar (x 4–28, y 12–20 of 32) with a black
`fill-opacity=".35"` copy under `feGaussianBlur stdDeviation=S` +
`feOffset dy=D` on the `<path>`, over a gray-0.8 canvas, rendered by
ictool (bundle) and Chrome (same SVG with the gray painted), 1024. The
darkening profile above and below the bar probit-fitted to
`71.4·Φ(±(y−c)/σ)` (full amplitude 204×0.35; fit RMSE ≤ 0.6/255 on
every row set):

| declared σ, dy (px) | region | Chrome c above / below | Chrome σ | ictool c above / below | ictool σ |
| --- | --- | --- | --- | --- | --- |
| 11.2, 0 | wide | 383.3 / 639.8 | 10.6 / 10.5 | **367.7 / 655.4** | **19.3 / 19.2** |
| 22.6, 0 | wide | 383.2 / 639.8 | 21.4 / 21.4 | **367.8 / 655.1** | **30.5 / 30.7** |
| 44.8, 0 | wide | 383.1 / 639.9 | 42.9 / 42.9 | **367.9 / 655.1** | **53.3 / 53.3** |
| 22.6, 11.3 | wide | 393.6 / 650.5 | 21.0 / 21.8 | 380.3 / 667.6 | 34.9 / 35.7 |
| 22.6, 11.3 | antennapod's (−8.3%/−7.5% bbox) | 390.7 / 650.4 (clipped) | 16.2 / 22.5 | 399.0 / 683.1 | 26.4 / 59.8 (not an erf) |

The bar's edges are rows 384 and 640. Chrome centres the shadow's 50%
crossing on the edge and blurs at the declared σ (−5%, its triple-box
Gaussian). ictool centres it **16 px outside the bar on both sides at
every σ** — a constant dilation of 0.5 root units (1/64 of the icon) —
and blurs at **σ + ~8 px** (19.3/30.5/53.3 for 11.2/22.6/44.8: additive,
not a ratio and not in quadrature). The 35% amplitude is honoured
(edge value 49 ≈ 71.4·Φ(16/30.5) = 50); the offset is honoured (12.5 px
for 11.3), and a horizontal `dx` shifts the row profile the same way,
with the same dilation and widening. Under antennapod's tight
filter region Chrome hard-clips the tail at the region boundary (below:
49, 38, 29, 0) while ictool holds a plateau (57, 52, 47, 42, 41, 40) —
an edge-clamped blur — and clips ~25 px further out. Quantified on the
antennapod bundle itself (scratch renders, audit method): scaling the
declared σ by k with the shipped region gives 5.77 → 5.11 / 4.88 / 4.71
/ **4.66** / 4.67 / 4.72 (k = 0.8…0.35, minimum at 0.5); a wide region
gives 5.74 → 4.98 at best; the shadow band never drops below 6.4 RMSE
because the dilation and the plateau are not σ.

**Verdicts and proposals (measurement only; nothing applied).**

- Canvas lerp ≠ stop law. The three gradient laws stand as written
  in the canvas-inset entry; add: the canvas transforms no stops and
  soft-knees no solids for sRGB declarations. Nothing to compensate on
  any lifted canvas, and a compensating stop shift is sub-quantum
  (rejected on antennapod, 5.77 → 5.87).
- antennapod's 5.77 is `shadow`, a cause the diagnosis lens does not
  have. Its "plate" label is the rule reading a plate-proportional
  shadow tail as a channel mean; `audit-drift-diagnosis.mjs` could add
  a `shadow` signal — the plate-class residual decaying with distance
  to the flat's own shadow pixels — before "plate". Not implemented;
  the committed entry is left as the script wrote it.
- The fix for the shadow is not a filter parameter (the dilation and
  the plateau clip survive any σ/dy/region). Two honest routes, neither
  taken here: (1) bake the shadow alone as a raster layer under the
  vector glyph (Chrome-rendered, exact by the raster-layer law; the
  gpodder precedent), or (2) inset the shadow path by 0.5 root units
  and declare σ − 0.26 units under a wide region — a computed path
  offset, not a redraw, and only worth it if (1)'s raster is unwanted.
  Either should take the pair to the ~2.4 the no-shadow ablation
  measured for the mark itself.
- `platforms/antennapod` untouched; `facet-drift.json` (5.77) and
  `drift-diagnosis.json` (antennapod: plate) unchanged. Scratch:
  `antennapod-work/` (probe bundles, renders, `gen/measure/split/
  shadow/probe-sigma/kernel/kernel-fit.mjs`, diff images).

### podcastapp: the official vector vs the store raster (2026-09-18)

The flat is `flatSource: official`: the mic is subpaths 2–5 of the
`Combined-Shape` path in `https://podcast.app/images/logo.svg` (the
header lockup, `#354FEE`, evenodd; commit 0fe63da dropped the plate
subpath and filled the rest white), byte-identical to the logo's `d`
modulo whitespace, under `translate(-1.5226 -.0746) scale(1.04644)`.
The bundle was `appstore-artwork-split` (`Assets/glyph.png` +
`glyph-dark.png` on the solid canvas), drift 22.70, diagnosed
`geometry` (edgeShare 0.93, fit near identity). The 09-13 diagnosis
"glyph scale, −8%" predates bbfa494/0fe63da and was stale: by the 22.70
reading the scale was already matched.

**Same cut?** No. The split asset is the iheartradio trap again:
`glyph.png` is not an alpha silhouette but the white mic with its holes
painted plate-blue (178,460 opaque px = 95,155 white + 79,196 of
(53,79,238)), so alpha registration reads IoU 0.51 and means nothing;
`glyph-dark.png` is the same mic in (53,79,238), 95,440 px. Registered
on WHITE: the asset's white bbox 220–803 × 218–823 (584 × 606, centre
(512, 521), 97,605 px) is the master's white bbox to the pixel, IoU
**1.0000** (the layer has no position scale, so the asset is safe to
measure here). The official mark in its own units spans 8.000–25.469 ×
6.563–24.688 (17.469 × 18.125, aspect 1.0376 vs the raster's 1.0377:
**aspect gap 0.01%**). Bbox seed: scale 1.044775 (width 1.044723 /
height 1.044828), and it lands on 220 217 803 823 — the shipped
transform's envelope exactly, so placement and scale were never the
residual. IoU seed 0.8870 (the file's transform: 0.8783); hill-climb
(1/32 → 1/128 unit, 0.3 → 0.05% scale) best **0.8937** at
`translate(-1.4602 -0.0824) scale(1.044775)`, bbox 221 216 803 822:
7,262 official-only / 3,887 raster-only px of a 104,867 union. Per
element (official at the best transform | raster, 1024²):

| element | official | raster | IoU | what differs |
| --- | --- | --- | --- | --- |
| capsule ring | 340 × 485 (342–681 × 216–700) | 332 × 480 (346–677 × 218–697) | 0.910 | walls **47/46 px vs 44** on rows 418/458/498; cap 47 vs 44 |
| cradle arc | 583 × 316 (y 507–822) | 584 × 348 (y 476–823) | 0.854 | stroke 47 vs 44 at column 511; the raster's tips rise **31 px higher** |
| dot | 68 × 68 @ (475.8, 344.7) | 64 × 64 @ (479.5, 347.5) | 0.823 | smaller, 3.7 px right / 2.8 px down |

Same design, same envelope, a different drawing: the App Store art's
strokes are ~7% thinner, its cradle arc sweeps further up, its dot is
smaller and sits lower-right (0fe63da's 46 vs 44 wall reading was this,
seen from one scanline). Not the official vector at another scale.

**Decision: the brand's current vector outranks a store raster of an
older cut.** The flat is untouched (no path or transform edit — the
IoU optimum trades placement against the raster's arc tips, which is
not registration). The bundle was rebuilt from it: `PodcastApp.icon`
removed, `liquidGlass.bundles` cleared, `build-svg-icons --only
podcastapp` → `flat-svg` (gate 3.34 vs Chrome) → **`flat-svg-split`**:
the canvas keeps the same `srgb:0.20784,0.30980,0.93333` two-stop solid
and the gray dark gradient the raster bundle declared, one bare
`Assets/icon.svg` layer at scale 32 (the flat verbatim), no fill- or
image-name-specializations, no dark file; the two PNGs are gone. meta:
`source` → `flat-svg-split`, `hasDark: true` re-measured by
`build-assets --only podcastapp` (`ok +dark`); no `appStoreId` existed
to restore.

**Light.** New vs old master central RMSE 25.28 @512 (max 218) — the
cut, by design (playapod's 27.88 is the same kind of number).

**Dark.** By the tint law alone the white mic renders median
**(53,79,239)** over the 74,738-px interior where both silhouettes
agree; `glyph-dark.png` read (53,79,238) and the old dark master
(53,79,238): RMSE 0.92 (max 3) against the asset, 0.81 against the old
master, dark canvas byte-identical at (40,512)/(512,40)/(512,984) =
(22,22,24)/(32,31,32)/(16,17,14). The developer's baked dark twin was
the tint law's output within 1/255; the silhouette IoU old-vs-new dark
is 0.8714, the light cut difference again. New vs old dark master
central 21.63 @512.

**Audit** (`--only podcastapp --sheets`, session `--work`): **22.70 →
1.17** central, frame 11.00, maskΔ 1.8%, cropα 1.00/1.00, meanΔ
+0.2/+0.4/+0.7, luma 100%, 0% > 40, 0/1 glass. `fit-flat-glyph`:
585 × 608 @ (511.0, 519.5) vs 584 × 607 @ (511.5, 520.0), −0.17% /
−0.01%, `translate(0.0429 0.0434) scale(0.99829)`. Diagnosis geometry →
**floor** (no causes, struct 0, edgeShare 0.75); geometry worklist −1.
`validate.mjs` 73/73, 276 tests. Files: `PodcastApp.icon` (icon.json +
`Assets/icon.svg`), `meta.json`, `facet-drift.json`,
`drift-diagnosis.json` (entry in place); `icon.svg`, `badge.svg` and
`p3-allowlist.json` (no block, no P3 declared) untouched.

Trap, restated: a split asset's alpha is the ART's silhouette — holes
painted in the plate colour — so register on the mark's colour (alpha
IoU 0.51 vs white 0.89 here). And a diagnosis line written against one
flat does not survive that flat's rebuild; re-measure before believing
"scale".
Review sheet (old light | new light | old dark | new dark | flat under
the superellipse mask @256 | @32 | xor official/raster; audit triptych):
`scratchpad/podcastapp-work/podcastapp-review.png`.

### hark: vector bundle with the app's own dark plate (2026-09-18)

The maintainer took hark's 5.26 (edgeShare 0.97 — the raster's soft
arcs against the vector's) as within the same-artwork band, so the
`appstore-artwork` bundle (`light.png` + `dark.png` on one
image-name-specializations layer) was swapped for the flat, with the
brief to keep the app's shipped dark look. Three things were measured
before the swap, and two of them overturned the brief's premises.

**The dark plate is a solid.** `dark.png`'s glyph-free side bands
(48–96 / 928–976, rows 4–1019) read per-row median **(34,34,34) =
`#222222`** on every row — std 0.00 in all three channels, left band =
right band, linear slope 0.00000/px over rows 105–919. Not a gradient.
(`light.png`'s bands read (242,232,223), the flat's `#F2E8E0`; that file
also carries a 1-px foreign border — (102,98,93) along the left and top
edges, (157,149,144) on the right, 1024 px each — which any
whole-frame silhouette read must inset past.)

**The dark glyph is the light glyph in two of three colours, and at a
different placement.** Per-path medians through Chrome masks of the
flat's three paths (eroded 4 px): `#D15437` → (209,84,55) and
`#D88E3D` → (216,142,61) in both PNGs; the outer arc `#9A3127` reads
(154,49,39) in `light.png` — the flat's colour exactly — but
**(158,50,24) = `#9E3218`** in `dark.png` (Δ +4/+1/−15). The earlier
"per-path medians identical" line was wrong about that one path. And
the silhouettes (> 40/255 from each plate, 2-px inset): light
346–742 × 230–802 (397 × 573, centroid 535.6/515.8), dark
321–702 × 235–788 (382 × 554, centroid 503.3/511.5), IoU **0.785**. The
developer's dark artwork is the same mark drawn ~4% smaller and ~30 px
further left. A grid search of a similarity transform on the flat's
glyph group (Chrome at 1024, silhouette IoU against `dark.png`, coarse
0.25 unit / 1% → 0.025 / 0.1%) lands at
**`translate(−0.945 −0.125) scale(0.968)`** about the canvas centre:
IoU 0.993, fitted bbox 321/236/704/787 against the PNG's
321/235/702/788. So the shipped dark art is a pure vector similarity of
the light mark — no pixels needed, but not the light placement either.

**The Dark canvas fill cannot be set — at all.** The brief asked for the
plate as the canvas's dark specialization. Probed with the built bundle
at 256: `srgb`/`gray` values 0.078 through 0.30, a solid red, a
two-stop red gradient, and red on the top-level `fill` all render the
identical standard ramp (side-band medians at rows 26/64/128/192/230:
39/28/23/18/21, rim highlights included). The tint-law entry's first
bullet — "canvas darkening is unconditional" — means exactly this: no
declaration reaches the Dark canvas, and the old bundle only showed
`#222` because it was baked into a raster layer, which ictool never
touches. What does work is a **layer**: a full-bleed `#222222` rect on
`plate-dark.svg` at `{0, dark 1}` (the inverse of downcast's
dark-hidden `plate.svg`) renders a flat (34,34,34) body with the rim
rows byte-identical to the old raster rendition's (52: 42,42,41; 64: 37;
448: 36; 460: 38 at 512). One trap on the way: the `layers` array is
**top-to-bottom** (first = topmost — downcast lists `glyph` before
`plate`); with the plate first, Dark rendered nothing but plate.

**Shipped.** `build-svg-icons --only hark`: SVG layer at central 2.33
against the Chrome reference, split lifted the solid plate into the
canvas (two equal `srgb:0.94902,0.90980,0.87843` stops); the mark is
three warm colours, so the builder emitted a bare layer — no twin, no
fill specialization, `flat-svg-split`. Then hand-set to three layers on
**one glyph file**: `icon.svg` at scale 32 `{1, dark 0}`; `icon.svg`
again at scale 30.976, translation (−30.24, −4) pt `{0, dark 1}` (the
fitted transform in points); `plate-dark.svg` `{0, dark 1}` underneath.
The canvas keeps the builder's standard gray pin on its dark
specialization (inert, but it is the form every split carries).
`appStoreId 1540109137` restored; `hasDark` true. `light.png` and
`dark.png` left the repo.

**Measured at 512 against the old ictool renditions** (both sides
ictool, same coding): Dark whole-frame **3.01** RMSE, 674 px over
24/255 (the vector-vs-raster rim), central-60% 4.85; plate (34,34,34)
exact; dark glyph bbox 160/118/352/393 vs 160/117/351/394; the glyph
paints verbatim in Dark — (154,49,39) / (209,84,55) / (216,142,61), no
vibrancy shift. Light whole-frame 4.34 (1,481 px over 24), central
5.98 — the known edge residual. For the record, the literal brief (one
layer at the light placement) scored 22.11 / 16,640 px over 24 against
the old Dark on the same plate that the shipped placement scored
11.68 / 689 on, and a recoloured `icon-dark.svg` twin (outer arc
`#9E3218`, everything else identical) on the dark layer would read
**1.91** / central 3.07 in place of 3.01 / 4.85 — the outer arc's
15/255 is worth 1.1 RMSE frame-wide. Not shipped: it needs a second
glyph file, and the brief asked for one; it is a one-line change if the
shipped colour matters more than the single file.

**Facet drift** (`audit-facet-drift --only hark --sheets`, on the built
static): 5.26 → **1.12** central, frame 14.98, maskΔ 1.8%, meanΔ
+0.8/+0.4/+0.2, luma 90%, 0% of the crop over 40, 0/3 glass.
`fit-flat-glyph`: 398 × 572 @ (543.5,515.5) vs 398 × 571 @ (543.5,515.0),
`translate(0 −0.0156) scale(1.0)`, aspectD 0.18%. Diagnosis → **floor**
(edgeShare 0.30); `facet-drift.json` and `drift-diagnosis.json` updated
in place. `validate.mjs` 73/73; icons suite 276 green. No P3 declared,
no `p3-allowlist` block. Sheet (old light | new light | old dark | new
dark, ictool at 512): `scratchpad/hark-work/hark-review.png`.

Rule worth keeping, alongside siriusxm's: when a shipped dark PNG
passes the same-mark test, fit its **placement** as well as its colour
before assuming the light layer serves both appearances — and put a
shipped dark plate on a dark-only layer, never on the canvas.

### castbox: registered and re-plated (2026-09-18)

Diagnosis had castbox at **22.62** under plate + registration (fit
`translate(−0.588 −0.572) scale(1.037)`, glass−flat means 0/3.7/4.6).
Both were measured and applied to the flat; the bundle
(`appstore-artwork-split`, the App Store artwork's `background.png` +
`glyph.png` + `glyph-dark.png`) is unchanged.

**Registration.** fit-flat-glyph's transform applied verbatim as a
`<g transform="translate(-0.5881 -0.5724) scale(1.03679)">` wrapper
around the glyph path (no path edits). The local search around it —
Chrome at 256 hung on most launches this session (49 headless Chromes
from concurrent sessions on the box), so the coarse-to-fine grid ran on
an analytic twin of the audit's metric: ONE Chrome render of the mark
alone at 2048, box-filtered through a summed-area table for each
candidate similarity, over the plate computed as Chrome's own
encoded-sRGB lerp — identity 22.50 (Chrome reads 22.71), the seed 6.15
(Chrome 6.85), and neither the 0.1-unit/1% nor the 0.025/0.25% grid
finds anything better than the seed; the 0.008/0.1% and 0.002/0.025%
stages move ≤ 0.012 unit / 0.025% for 0.07, noise, not applied. Scale
is sharply determined (±0.1% costs 0.55). A non-uniform (aspect) fit
gains 0.11 — not aspect. fit-flat-glyph re-run on the registered flat:
identity (`translate(0 0.0156) scale(1)`, glyph bbox 620×398 vs the
master's 620×397 at the same centre).

**Plate, measured from `background.png` (1024², α 255 everywhere).**
R is 255 at every pixel. Row means and column means are the same
sequence (144.3/76.7 at 0 → 121.5/60.5 at 512 → 98.8/44.5 at 1023,
G/B), the anti-diagonal (k, 1023−k) is constant at 121–122 / 60 and the
diagonal (k, k) runs 168/93 → 76/28 — a 45° ramp with no plateau at
either end (audible's clamps below s0; this one does not). Least-squares
plane over pixel centres: G = 167.74 − 0.045006·x − 0.045251·y, B =
93.22 − 0.031745·x − 0.031955·y (by/bx 1.005 / 1.007, i.e. 45.0°), rms
0.32, max 1.06; within-diagonal spread ≤ 2/255. Greedy stops along
s = x + y at 2/255: **two** (max err 0.89). Line over s extrapolated to
the box corners (s = 0 and 2048): G 167.70 → 75.14, B 93.19 → 27.81, so
the flat's plate is `linearGradient (0,0) → (32,32) userSpaceOnUse,
#FFA85D → #FF4B1C`. The old plate was the same axis with the wrong
stops: `(−9.267,16) → (16,41.267) #FF9E57 → #FF5321` is t = 0 at
x + y = 6.73 and t = 1 at 57.27, clamped to (255,158,87) at the TL
corner where the layer reads (255,168,93) and to (255,83,33) at BR
against (255,76,28); it agreed only at the centre. Master vs
`background.png` on plate pixels ≥ 24 px from the mark inside the
central crop: rmse 0.44, max 1; master vs the 2-stop model: 0.53, max 2;
no halo or shadow at any distance from the glyph (Δ ≤ 0.5 in every
1–24 px band). The stop law is a no-op on these stops (both greens sit
far above the floor: 0.392 / 0.070 vs 0.022 / 0.019 linear).

**Numbers.** Facet drift 22.62 → **6.19** (frame 11.99; meanΔ
+0.0/+0.7/+1.0; luma 64%; >40 2%; edgeShare 0.99). Diagnosis
plate + registration → **geometry**, and the geometry is measured: the
App Store `glyph.png` is a hard-edged raster (0.04 partial-alpha pixels
per edge over five rows) whose bars are **70 px wide at 1024 where the
flat's path draws 66** (row 420: 312–381 / 422–491 / 532–601 vs
313–378 / 424–489 / 534–599; the wide bar on row 512 181 vs 179), at
the same pitch (346 / 456 / 566) — a 6% stroke-weight gap, not
placement. Decomposed at 256 by the flat's coverage: edge pixels (1.8%
of the crop) carry 62% of the energy at rmse 36 (master +28.7 G /
+41.8 B there — the wider bars), the mark interior 5.1, the plate 3.3
(the pixels one 256-px from the mark; the plate proper is at 0.5).

**Vector candidate measured, not adopted (gate: central ≤ 5, read
6.19).** Hand-built in scratch the audible/downcast way: `plate.svg`
(the measured 45° ramp on a full 32 rect, non-glass, opacity `{1, dark
0}`) + the flat's mark as one bare SVG layer (`position.scale 32`, the
wrapper verbatim, no opacity-specializations so it auto-tints), canvas
default `srgb:1,0.47647,0.23725` (= the plate's mean 255/121.5/60.5,
the tint source) with the gray dark pin. ictool at 512 against the
shipped bundle's own renders (both sides P3→sRGB): Light central
**9.18** (mark zone 17.7, meanΔ −4.1/−5.8 — the thinner bars; plate
zone **0.64**, max 3 — the SVG plate through ictool reproduces the
raster layer, stop law confirmed no-op); Dark central **9.69** (plate
0.02, the same gray pin; mark 18.8). What differs in Dark besides the
bars: the old `glyph-dark.png` carries the field's per-row mean
(interior 255/128/65 at row 160 → 255/114/55 at row 320 of 512, mean
121.7/60.7) while the auto-tint of the solid canvas is a uniform
255/120.7/60.6. A vertical-ramp canvas (the row-mean line resampled at
the inset rows, 139.9/73.5 → 103.0/47.5) was tried for that and reads
WORSE on the mark (19.03 vs 18.75; interior 139 → 105, it overshoots),
so the solid mean is the tint source if the swap is ever taken. The
shipped bundle is byte-identical; source stays `appstore-artwork-split`
(no `appStoreId` in this meta to keep). The swap is one `icon.json` +
two SVGs if the maintainer prefers the flat's cut to the artwork's, and
the flat's bars would need +4 px at 1024 (+0.125 unit) to close the
geometry gap the other way.

**Files.** `platforms/castbox/icon.svg` (plate stops + wrapper; the
badge, its own 5-stop plate and hexagonal frame, untouched);
`apps/web/lib/facet-drift.json` castbox 22.62 → 6.19;
`apps/web/lib/drift-diagnosis.json` castbox → geometry (fit identity);
nothing for the P3 allowlist (no P3 triple). validate ✓ (73/73),
276 tests ✓. Sheet: scratch `castbox-work/castbox-review.png` (old
light | candidate light | old dark | candidate dark | flat under the
superellipse mask); instruments `castbox-work/{plate,stops,fastsearch,zones,
edges,build-bundle,verify512}.mjs`.

### Diagnosis rule: plate is judged on plate pixels; specular is material; filters are their own cause (2026-09-18)

Two of today's investigations were the classifier misfiling, not artwork:
pocketcasts' `plate` was its white glyph's material on a non-glass but
specular group (+1/255 on the plate, −10/255 on the glyph — "pocketcasts:
the plate's 4/255"), and antennapod's `plate` was ictool's shadow-filter
kernel ("The canvas lerp and the stop law"). `audit-drift-diagnosis.mjs`
now: (1) files a pair under **material** when the bundle has glass layers
OR a specular group (the audit's `+s`), and under nothing else; (2) reads
the **plate** verdict off the flat's own plate pixels — the palette of the
flat panel's inset ring (6–10% in), a pixel counting as plate within
24/255 of the nearest palette colour — and fires on a plate-pixel mean
≥ 3/255 OR a plate-pixel RMSE ≥ 5 (a gradient plate can be wrong
antisymmetrically and average to nothing: castbox's old plate was +10 at
one corner and −7 at the other); (3) adds **filter**: the flat carries an
SVG `<filter>` and the bundle is built from it, so the residual is
ictool's kernel against Chrome's, not the drawing. New lens "drift:
filter". On the pre-round audit rows the rule change alone moves
pocketcasts and podcastparrot plate/registration → material, antennapod
plate → plate+filter, and nothing at the floor. The snapshot is
regenerated from a fresh audit once the day's platform work lands (the
agents' in-place entries are authoritative until then).

### playerfm: the supplied "SVG" is a PNG; plate and registration refit (2026-09-18)

**What the maintainer's `playerfm-logo.svg` is.** A Sketch 63.1 export
(420×420 viewBox, `<title>PlayerFM logo</title>`) whose only drawable
element is one `<image>` carrying a base64 PNG — no `<path>`, `<rect>`
or `<circle>` at all (element census: svg, title, desc, g, image). The
embedded PNG is **476×476 RGBA, 36,086 bytes**: the white mark on a
solid `#BC1F29` (188,31,41) disc of 474 px diameter, the round-logo form
rather than the app tile. Bbox-matched against the mark we already hold
(the mark's white pixels, uniform scale on the bbox, 512-box IoU):
supplied vs App Store 1024 **IoU 0.981** (mask RMSE 14.9/255) — the same
mark; supplied vs the bundle's `glyph.png` 0.954 (the split's alpha is
~3 px fatter per side at 1024 than a whiteness threshold, a property of
the split, not a different drawing). Resolution: the supplied mark spans
**365 px** (76.7% of its 476 frame); the App Store 1024 already gives it
at 727 px and `glyph.png` at 733 — the supplied file is **half the
resolution we ship** and adds nothing. Not adopted; the flat stays drawn.

**Plate (was `plate`, +8.2/−0.6/+8.3).** The flat's plate was a solid
`#BD1C24` (189,28,36) plus a same-colour full disc path — a round-logo
leftover, a no-op on the solid plate. The App Store 1024 (iTunes lookup,
id 940568467) has, per-row medians over the glyph-free side columns
48–96/928–976, rows 4–1019, an **exact full-height linear ramp
226,51,77 → 186,9,35** (line-fit RMSE 0.33/255; greedy 2/255 stops
collapse to the two ends) — the bundle's own two canvas colours. The
master, by contrast, read 233/223/217/212/206/200/194/190 at rows
105/160/256/384/512/640/768/864 with `x=` 226→186 verbatim in the
canvas: the canvas-inset law, the ramp squeezed into rows 105–919.
Applied: flat plate = that ramp full-height (`#E2334D → #BA0923`,
userSpaceOnUse 16,0 → 16,32), disc path dropped (it would have painted a
solid disc over the gradient); bundle light canvas resampled at the inset
rows with `insetStops()`'s exact output, `srgb:0.87019,0.18311,0.28507`
→ `srgb:0.74549,0.05218,0.15414` (222,47,73 → 190,13,39), both the
top-level fill and the light specialization; dark canvas and
`glyph-dark.png` untouched. Re-rendered (`build-assets --only`): the
master's side columns now read 221,44,71 / 207,30,56 / 193,15,42 at rows
160/512/864 against the App Store's 220,44,70 / 206,30,56 / 192,16,42 —
within 1/255 across the central band.

**Registration (was `registration`, fit translate(0.101 −0.0729)
scale(0.99863)).** `refine.mjs` (scratch, the near-floor round's
instrument, reproducing the audit's metric: Chrome at 1024, the same
sharp resize to 256, over gray, central 60%; calibrated — the old flat
reads 23.279 through it, the audit says 23.28). Against the old master:
identity on the new plate 19.37, the fit seed 11.67, coarse 0.1/1% →
11.67, fine 0.025/0.25% → 11.04, finest 0.008/0.1% → **10.96** at
`translate(.067 −.0819) scale(1.00013)`. A second search against the
re-rendered master was cut by the coordinator (Chrome launches were
being starved by hung processes from another session); single-render
evals against the new master: identity 19.34, seed 11.60, adopted
transform **10.90**. Residual fit on the new flat: translate(0.0386
0.0051) scale(0.99863) — under the 0.08-unit threshold, so the cause
clears.

**Result** (`audit-facet-drift --only playerfm`, Chrome-only): central
**23.28 → 10.90**, frame 13.45, maskΔ 1.8%, meanΔ **−0.1/−2.2/−1.7**,
luma 100%, 3% of the crop > 40, 0/1 glass. Above the 5 gate, so the
bundle stays `appstore-artwork-split` (no rebuild from the flat).
Diagnosis entry now `geometry` alone (edgeShare 1.00, struct 0.027):
measured at 1024, the flat's C ring is 156 px wide where the App Store's
is 151–152 (row 512: 145 vs 143, ~3% heavier) and its round-cap
terminals sit at different angles (row 512 right run 741–804 vs
752–795; column 512 top 225–276 vs 231–270), while the three arcs match
to a pixel (diagonal runs 42/43/43 vs 43/43/43, positions ±1). The rest
is a redraw of the ring from measured primitives (downcast-style), not a
transform. Badge: same plate + transform under the superellipse clip.
`p3-allowlist.json` has no playerfm block (hex only) — unchanged.
validate ✓ (73/73), icons tests 276 ✓. Review sheet (supplied PNG | App
Store | master | old flat | new flat | badge on white | on black | 4×
|diff|): `scratchpad/playerfm-work/playerfm-review.png`; audit triptych
`scratchpad/playerfm-work/audit-work/sheets/playerfm.png`.

Traps: (1) a "logo.svg" can be a bitmap in a vector envelope — count
`<path>` before trusting the extension; (2) `timeout` does not exist on
macOS (`gtimeout` or none) — two steps silently skipped until re-run;
(3) never run `audit-declared-colors.mjs` on a flat without P3
declarations (it hangs, and its Chromes starve every other session's).

**Follow-up, same day: the bars set to the artwork's width, then the
vector bundle shipped.** The flat is our own drawing (`flatSource`
unattested), so the App Store raster is the reference and a measured
stroke width is registration (the youtubemusic ring precedent). Measured
on `glyph.png` at 1024 by half-coverage crossings in the registered
frame (px = (1.03679·u − 0.5881)·32): six bars, width **70.0 px** (D, E
exact; A/B/C read 70.3–70.9 only where bridge rows contaminate the inner
edge; F 69), centrelines 237.4 / 347.0 / 456.8 / 567.0 / 677.0 / 787.5
— a least-squares **uniform pitch of 110.02 px** (intercept 237.07,
residuals ≤ 0.42 px) against the flat's 110.58, so the 1.037 scale had
been splitting the difference between wider bars and a tighter pitch.
Caps are semicircles of r = w/2 (profile within ±1 px of a 35-px
semicircle on B, C, E); apexes/bottoms A 433/605, B 369/712, C 314/632,
D 342/636.9, E 431/627, F 497/595 — the flat's within a pixel except
A's bottom (+2.4). The three bridges (the bands joining A–B, B–C, C–D)
are all **50 px tall** at the gap centre (valley/arch 493/544, 451/501,
472/522; the flat had 49/40/39) with a semicircular fillet of radius
g/2 across the 40-px gap (rise 1–3 px at ±10 px, 4.5–8 at ±16 vs a
semicircle's 2.7 / 8.0). The old outline (`evenodd`, hand-tweaked r .68
/ .613 arcs and one cubic) was replaced by a generator
(`castbox-work/gen-mark.mjs`): one nonzero path, every subpath
clockwise — six stadiums (w 2.1099 pre-wrapper units = 70/32/1.03679,
pitch 3.3161, first centre 7.7128) and three bridge bands whose top is a
semicircular valley and bottom a semicircular arch of r 0.6031 =
(pitch − w)/2, tangent to the bar edges — the wrapper untouched.
Re-measured with the same instrument on a Chrome 1024 render: bars
70.00, pitches 109.9/110.2/110.0/110.0 (A and F within the ±0.5-px
quantisation the artwork itself shows), apexes within 0.1 px, valleys
and arches within 1 px, row runs identical to ±1 px, silhouette IoU
**0.992** (517 artwork-only / 287 flat-only pixels).

Gate: facet drift vs the shipped raster master **6.19 → 3.57** (frame
11.60; meanΔ +0.0/−0.7/−1.1; >40 0%) — under 5, so the scratch
candidate shipped: `Castbox.icon` = `Assets/plate.svg` (the 45° ramp on
a full 32 rect, `glass: false`, opacity `{1, dark 0}`) + `Assets/icon.svg`
(the flat's mark with its wrapper, one bare `glass: false` layer at
`scale: 32`, no opacity-specializations so it auto-tints) over canvas
`srgb:1,0.47647,0.23725` (the old plate's mean) with the gray dark pin;
`background.png`, `glyph.png`, `glyph-dark.png` deleted; source
`appstore-artwork-split` → `flat-svg-split`, `hasDark` true from
build-assets. ictool at 512 against the old bundle's own renders:
Light central **5.00** (plate 0.91; mark 7.9, edge zone 16.5 — the
raster's hard-aliased edges against the vector's antialiasing), Dark
central **5.75** (plate 0.72, the same pin; mark 9.4 with R +1.9 — the
uniform 255/120.7/60.6 tint against the old twin's 128→114 row ramp).
Final drift against the rebuilt master **0.50** (frame 11.40, the
flat-svg floor; fit identity, bbox 620×398 both sides); diagnosis →
floor. validate ✓ (73/73), 276 tests ✓. Sheet: scratch
`castbox-work/castbox-review-final.png` (old light | new light | old
dark | new dark | flat under the superellipse mask).

**Follow-up, the ring and arcs measured (2026-09-18).** Maintainer's
call: the flat is our own drawing (no `flatSource`), so the App Store
raster is the reference and a measured primitive is registration, not a
redraw (youtubemusic's ring precedent). The C is a simple primitive in
the path — an annulus sector with round caps (inner r 6.078, outer
10.65, cap r 2.286 = half the width, centred on (16,16), terminals at
254.9°/15.1° y-down from +x); the three arcs are the same construction
(width 1.905, cap r .952). Measured on the App Store 1024 by
half-coverage crossings (coverage from the green channel against the
plate ramp 51→9) on radial scans, least-squares circles:

- **Ring**: 86 scans 50°–220°; inner circle r **196.66** (Kåsa rms 0.105
  px), outer **339.47** (0.155), centres agreeing to 0.6 px → centre
  **(513.70, 508.82)**, width 142.81 (the drawing had 146.3 at 1024, 3.5
  px too heavy); terminal extremes on the mid-circle 270.27° / −0.11° →
  cap centres **254.96° / 15.20°** (the drawing's 254.9°/15.1°, already
  right), gap 120.24° bisected at −44.92°; radial width at each cap
  centre 142.75 / 143.00 vs 142.81 for a round cap. The master measures
  identically (196.66/339.47, same centre to 0.01 px): ictool composites
  the split's soft alpha back to the App Store's edges.
- **Arcs**: per-edge circle fits over a 34° span are degenerate between
  centre and radius (six edges scattered ±2 px in centre; on a render of
  KNOWN geometry every radius came back 0.9 px low with the centre 1.1 px
  high, widths exact) — and a first candidate that took each edge's
  radius from its own fit and forced a shared centre scored **worse**
  (7.49 vs 5.99; arcs region 14.11 vs 9.36), because a radius is only
  valid with the centre it was fitted with. The arcs are also not
  concentric to the instrument's floor (one centre for all six edges:
  rms 0.165; per arc: 0.064/0.068/0.205). Adopted: **per-arc concentric
  fits**, each arc with its own centre and radii, caps about that centre:
  arc 1 c(489.95, 528.78) r 164.67/226.48, caps −63.73°/−25.35°; arc 2
  c(489.16, 529.68) r 267.54/329.33, −69.42°/−20.06°; arc 3 c(489.44,
  531.10) r 370.00/431.83, −72.08°/−17.52°; widths 61.81/61.79/61.83.
  The drawing's arc 1 was centred 11 px away (500.9, 520.0) with r
  152.1/213.1; arcs 2–3 were within 1–4 px.

All numbers ÷32 and unwrapped through the registration wrapper
(p = (p₃₂ − t)/s) so the wrapper stays; the arc subpath's relative
`m2.159-2.835` became absolute `M18.184 4.495` since it chained off the
ring's start point. Cap sweep flags verified on the render (coverage 0
beyond each tip, 1 two degrees inside). Ring-only: 5.99 at the old
wrapper, small grid 5.16 (its floor; a re-centred pass returned the
same). Ring + arcs: 4.62, small grid **2.46** at `translate(.083 −.0659)
scale(1.00013)`; audit vs the raster master **2.46**, frame 11.48, meanΔ
+0.4/−0.1/+0.2, 0% > 40 — under the gate, so the bundle was rebuilt from
the flat: `build-svg-icons --only` passed at 4.01 and **split** it
(source `appstore-artwork-split` → **flat-svg-split**, `glyph.png` /
`glyph-dark.png` gone, one bare `Assets/icon.svg` at scale 32; the
lifted canvas stops are byte-identical to the hand-resampled pair above,
dark canvas gray 0.192→0.078 as before; appStoreId restored, hasDark
true from build-assets). The white mark auto-tints in Dark: new Dark vs
the old glyph-dark.png rendition central 3.19, whole-frame RGBA 1.90
(plate 30,30,30 / 16,16,15 identical; mark 205,29,54 vs 206,32,56) —
the same picture, now derived. Final drift vs the rebuilt master:
central **0.88**, frame 11.31, meanΔ +0.3/−0.4/−0.1; fit identity;
diagnosis `floor`. validate ✓ 73/73, icons tests 276 ✓. Sheet
(supplied | App Store | master | old flat | new flat | badge light/dark
| 4× diff | Dark new | Dark old):
`scratchpad/playerfm-work/playerfm-review.png`. Rule recorded: measure
arcs with a concentric fit per primitive and never mix a radius with a
centre it was not fitted with; validate the instrument on a render of
known geometry before believing a decomposition.

## Rule: a raster layer may be replaced by a vector when the loss is not measurable (2026-09-18)

Amends the precedence "shipped dark art > derived split > official vector
rebuild" and the raster-elements lens's reading of decanted bundles. The
developer's shipped layers are the reference, not the deliverable: when
a vector reproduces a shipped raster layer with no measurable loss, the
vector ships and the raster stays in git history. "No measurable loss"
is a bar, not a judgement — render both bundles through ictool at 512 in
Default and Dark (same group material, same canvas), score the central
60% crop RMSE and the share of pixels over 24/255, and the vector passes
when it sits inside the same-artwork band the ledger measured for
raster-recreated marks (central ≤ 5) with an edge-only residual (the
>24 pixels confined to a 1–2 px rim, no interior region). Colour is read
per pixel class (plate / mark / highlight) before deciding, so a gloss or
a painterly texture that the vector cannot carry is a measured fail, not
an assumption. Applies to decanted PNG layers (pocketcasts, castamatic,
moonfm, podcastparrot) as much as to store artwork; official vectors and
measured drawings both qualify as the replacement, tracing by eye does
not. Dark is scored against the developer's dark rendition, whatever
form the vector needs to reach it (auto-tint, layer fill, dark-only
plate layer).


### pocketcasts: PNG layers vs the official vector under the loss bar (2026-09-18)

First application of the rule above. The decanted `PocketCasts.icon`
carried two rasters in two identical groups (specular on, translucency
0.5, neutral shadow 0.5, `glass: false`, opacity-specialized `{1, dark
0}` / `{0, dark 1}`), over the untouched default `srgb:0,0.533,1` canvas.
Measured before anything was built:

**What the PNGs hold.** `Group 1.png` (1024², RGBA, untagged) is plate
AND mark in one raster: every plate pixel outside the mark (dilated
2–6 px) is exactly 244,62,55 = `#F43E37` (0 off-colour pixels of
817,747); the silhouette is a rounded square, corner radius 95.75 px
(r = 3 at 32, circle fit rms 1.9 px), 0.71% of the frame transparent at
the corners — all of it outside ictool's 311-px superellipse mask.
`dark 3.png` (gray+alpha) is the SAME mark on a solid `#000000` plate:
alpha channels byte-identical, mark pixels byte-identical (max |Δ| 0 over
188,019 core pixels), plate 0 on every pixel outside the mark's own
antialiasing. Bbox-registered silhouette IoU light-mark vs dark-mark is
therefore 1.0 by construction; the earlier per-plate-colour read of
0.39 was the instrument reading alpha on a file whose plate is opaque
black. **The mark is not white.** Through a Chrome mask of the flat's
glyph (eroded 3 px) it reads median 242, min 235, max 255, only 1% of
pixels at 255 — and the shading is a single vertical line,
`gray = 230.93 + 0.02779·y` at 1024 (least squares over 188k pixels,
rms residual 0.47 against a raw std of 5.39; the x coefficient is
−0.00002). 235 at the top of the mark (row 145), 255 from row 866 down.
So the 4/255 entry's "neutral light gray on the master (235 at the top
of the ring, 239 mid, 246 left)" was the PNG's own ramp, not the
material's doing; the material's whole contribution on the mark is the
+1 it also lifts the plate by.

**Two official vectors, one drawing.** The flat's glyph (the tiny badge's
"Glyph" group, 10.8333 box) and the web player's large badge
(`https://static.pocketcasts.com/webplayer/assets/pocketcasts_large_light-CWxmettN.svg`,
220 × 80, roundel `Fill-23` #F43E37 + `Glyph---White`, 37 box) are the
same path at scale 3.41538: every ratio matches (outer inner-radius
0.875, disc 0.8, hole 0.6909, stroke 0.125, inner-ring hole 0.3818) and
the two rendered at the flat's placement by Chrome at 1024 differ by
**0 pixels** (XOR). Both score silhouette IoU **0.9943** against
`Group 1.png`'s mark (bbox 145–878 on both, the flat's placement
`translate(4.5319 4.5319) scale(2.11730)` already the fit), so the
badge adds provenance, not geometry: the flat and `badge.svg` are
unchanged.

**The candidate.** `Assets/icon.svg` = the r-3 rounded square in
`#F43E37` + the official path at the flat's placement, filled with
`linearGradient` objectBoundingBox `#EBEBEB → #FFFFFF @ .9839` (the fitted
line sampled at the mark's bbox: 234.96 at row 145, 255 at row 866;
neutral stops are untouched by the CoreSVG stop law, whose floor and
span act on green relative to R and B). `Assets/icon-dark.svg` = the
same with a `#000000` plate — the shipped dark plate is not a canvas
value (hark: the Dark canvas cannot be set) and not the standard ramp,
so it rides the dark layer. One layer, image-name-specializations +
the `{1, dark 1}` guard, in the decanted group with its material
verbatim; the canvas is untouched (still covered). The two-group
decanted form with the same SVGs renders **byte-identical** to it in
both appearances (A1 vs A2, 512²), so the house form ships.

**Scored at 512, ictool vs ictool, both sides the same coding** (central
= rows/cols 102–409 over gray, classes from a Chrome mask of the flat's
glyph: mark = eroded 2 px, edge = ±2 px band, plate = the rest):

| appearance | central | frame | px > 24 in crop | plate RMSE | mark RMSE (max) | edge±2 RMSE | >24 beyond ±1 px |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | **1.70** | 1.31 | 132 (0.14%) | **0.00** | 0.67 (2) | 5.25 | **0** |
| Dark | **2.72** | 2.12 | 334 (0.35%) | **0.00** | 0.72 (3) | 8.54 | **0** |

Signed means 0.00/0.01/0.02 (Default) and −0.03 ×3 (Dark); plate exact
to the byte, mark within 3/255 everywhere, every pixel over 24 inside
one pixel of the mark's boundary (CoreSVG's antialiasing against the
PNG's). PASS on both appearances. For the record, the coordinator's
literal form (plate lifted into the canvas as `srgb:.95686,.24314,.21569`,
mark on its own layer, black plate on a dark-only layer) also passes —
central **1.79** / 2.72 — with the same mark and edge, but its light
plate loses the material's +1 (plate RMSE 0.74, signed −0.93 R) where
the full-bleed layer is exact: that layer IS the PNG's silhouette, so
the group's material lands on it identically. Dark is the same render
either way (the black plate is a layer in both).

**Trap on the way (measured, not to be redone).** A `userSpaceOnUse`
gradient's coordinates live in the user space of the element that
references it — under the glyph's `<g transform="translate(4.5319
4.5319) scale(2.1173)">`, root-space `y1=0 y2=27.069` is read as glyph
space, and the mark rendered a uniform **−8.6/255** (RMSE 8.99, central
6.10 / 6.54 — an interior fail, not an edge one). CoreSVG and Chrome
agree on this; it is the spec. Divide root coordinates through the
placement (`y1=−2.1404 y2=10.6444`) or use objectBoundingBox — both
score 0.67 on the mark. A solid `#F2F2F2` mark scores 5.18 (max 12), a
`#fff` one 12.06 (+10.9 signed): the ramp is the difference between
passing and not, and only the measured line passes.

**Shipped.** `Group 1.png` and `dark 3.png` left the repo; source
`decanted` → `official-svg` (the layer is the official vector; the
decanted stack is this bundle's git history). `build-assets --only
pocketcasts` (+dark), icons build, `validate.mjs` 73/73.
`audit-facet-drift --only pocketcasts --sheets`: **7.56 → 7.41**
central, frame 12.33, maskΔ 1.8%, meanΔ −3.8/−4.2/−4.2, luma 99%, 0%
over 40, `0/1+s`; `fit-flat-glyph` 734 × 734 @ (511.5, 511.5) on both
sides, `translate(0 0) scale(1.0)`, aspectD 0.00%. The 4/255 remains
the flat's `#fff` against the ramp the app paints (mean 243.5) plus the
material's +1 on the plate; diagnosis stays `material` (the tool now
derives it itself: edgeShare 0.31, plateRmse 0.58). `facet-drift.json`
and `drift-diagnosis.json` updated in place; icons suite green on every
pocketcasts case. Sheet (current light | candidate light | 4×diff |
current dark | candidate dark | 4×diff, ictool at 512):
`scratchpad/pocketcasts-vector/review-sheet.png`.

The other three decanted PNG bundles (castamatic, moonfm, podcastparrot)
were assessed the same way; their verdicts are in "castamatic and
moonfm: decanted PNG layers replaced under the loss bar" below.

### globalplayer: the official mark from the site sprite (2026-09-18)

The 2026-09-14 line above ("globalplayer.com's sprite is loaded
externally — no vector to swap in") was wrong on both counts: the sprite
is inline, and the maintainer extracted two marks from it —
`global-player-icon-white.svg` (viewBox 0 0 38 40, three white paths:
the body with the g knocked out of the play triangle, the g's counter
dot, the right wedge — the App Store form) and `global-player-icon.svg`
(30×30, a Sketch export: the triangle in `#19C6FC → #1D69F1` with a
white g, the colour reference). And the line's other premise, the
"glossy triangle", was a misreading: **`light.png`'s mark is
(255,255,255) at every pixel** (p1/p10/p50/p90/max = 255 in all three
channels over 50,698 sampled mark pixels; rmse vs pure white 0.00). The
34.65 was the plate — the old flat's `display-p3 .098 .894 .992` cyan
converts to sRGB with R clipped to 0 against a raster whose R runs
15–55 (`plateSigned` +34.3) — plus registration. The master is
`light.png` pixel for pixel in the central crop (rmse 0.51, max 3): the
layer sat at scale 1.

**Same cut.** The sprite Chrome-rendered at 2560 in a 40-unit frame and
box-filtered (summed-area table) against the raster's silhouette at
1024 (R ≥ 128 on `light.png`): bbox seed `scale 0.60057`, aspectD
**0.01%**; IoU hill-climb (0.1/1% → 0.002/0.025%) **0.9989** (soft
0.9953) at **`translate(4.649 4.014) scale(0.60057)`**, 249 raster-only
/ 11 mark-only pixels (the raster's half-covered edge pixels along the
left and top edges — 3×3 cells 60/32/1, 40/57/5, 33/21/0); a
non-uniform fit moves nothing (aspectD 0.00%). `dark.png`'s alpha
silhouette: IoU **0.9996** at `translate(4.647 4.014) scale(0.60057)` —
the same mark at the same placement (56 / 30 px). So the official vector
IS the App Store cut, to the pixel.

**Plate: a two-lobe vignette, not a ramp.** `light.png` has B = 255
everywhere; R and G are a cyan plateau (55,175,255) over the top-left
quadrant (rows 4–256 of the left band, cols 4–256 of the top band are
constant), deep blue at the top-right (15,120,255, constant down rows
4–256 of the right band), a second, smaller cyan lobe at the
bottom-right (42,159 at col 864 of the bottom band, the right band
rising to 36,158 by row 919) and a dark trough at bottom-centre-left
(37,94 at col 384 of the bottom band). Per-row medians, left band
48–96 / right band 928–976: rows 4/512/1019 read 55,175 / 45,151 /
38,107 and 15,120 / 21,132 / 35,154 — the two sides move in OPPOSITE
directions, so no vertical model exists. Least-squares planes: R rms
8.3, G rms 21.3; the 1-D profile along the plane's own direction has a
within-iso-line sd of up to 27/255. Best 1-D models (LS K-stop on the
hat basis, angle search 0–180°, scored on the audit's central-crop
plate pixels; "all" = every plate pixel):

| model | central | all |
| --- | --- | --- |
| solid mean `#258CFF` | 10.70 | 14.91 |
| vertical 2-stop `#229AFF → #277DFF` (greedy@2: 20 stops, 9.10) | 10.72 | 13.89 |
| horizontal 2-stop / 45° 2-stop | 10.49 / 11.15 | 13.99 / 13.77 |
| best 2-stop at any angle (142°) `#1496FF → #3985FF` | 9.72 | 14.17 |
| K = 3 at 126° | 5.55 | 9.40 |
| **K = 5 at 127°** | **4.59** | 9.04 |
| K = 8 at 131° | 4.32 | 8.82 |
| greedy@2 on bin medians at 134° (16 zig-zag stops) | 3.78 | 9.54 |

Adopted the K = 5 fit — `#096EFF → #1987FF → #2FA9FF → #266CFF →
#276CFF` on `userSpaceOnUse (11.59,−15.38) → (−15.38,20.41)` (the
corner-to-corner extent along 127°; the iso-lines run TL → BR, so the
two cyan lobes become one diagonal band with deep blue in the TR and BL
corners). The greedy stops were not taken: they chase the lobes'
projection through the g's holes (`#2662FF | #2762FF | #2776FF` within
16 px). Stop law: no-op (green floor ≈ 50/255 against G 108–169). What
would close the rest is a two-centre radial, which is neither vertical
nor diagonal — recorded, not built.

**`dark.png` is a different composition.** Transparent canvas (820,308
px α = 0, 224,682 α = 255, 3,586 partial) with the same silhouette
painted by a 2-D glow: per-path medians through Chrome masks (eroded
4 px) body **(117,192,255)**, counter (124,192,254), wedge
**(86,176,250)** — against (255,255,255) for all three in `light.png`.
The paint is not a gradient: best 1-D line at 108° rms 16.3 (max 73),
K = 3 at 39° 13.4, within-bin sd 18–31; it runs 63,113,255 at the
top-left of the mark to 169,233,254 at the bottom-right tip, which is
not the brand file's `#19C6FC → #1D69F1` either. No vector carries it.

**Flat.** `icon.svg` in the house format, hex only: the 5-stop plate and
the sprite's three paths verbatim under one
`<g fill="#fff" fill-rule="evenodd" clip-rule="evenodd"
transform="translate(4.649 4.014) scale(0.60057)">`; `flatSource:
"official"`; the `globalplayer/icon.svg` block left `p3-allowlist.json`
(no P3 triple remains). `fit-flat-glyph`: identity — 709 × 760 @
(512.0, 511.5) on both sides, aspectD 0.00%. Drift against the App
Store master: **34.65 → 3.50** (frame 14.35, meanΔ −1.1/−2.2/+0.0, luma
100%, 0% > 40). Decomposed at 256 by the flat's mark coverage: mark
45.1% of the crop, rmse **0.12**, 0% of the energy; edge 3.6%, 3.64, 4%;
plate 51.3%, **4.80, 96%** (quadrants TL 4.4 mean +2.4/+0.6, TR 5.1
−4.4/−4.4, BL 5.1 −1.4/−7.0, BR 4.4 −2.9/−4.8). The residual above the
floor is entirely the vignette against the diagonal; there is no gloss
term.

**Badge.** The old badge was bare (a hand-drawn gradient triangle +
white g on nothing, viewBox `8 8 24 24` — the colour file's form). Kept
bare, now the colour file's two paths verbatim with its own
objectBoundingBox gradient (`#19C6FC → #1D69F1`), registered to the
icon's mark: the colour triangle against the white mark's OUTER
silhouette (a 44-px morphological closing fills the knock-out, which
opens to the triangle's edge and leaks a flood fill — IoU read 0.73
before the closing) gives **IoU 0.9726**, aspectD 2.02%, at
`translate(.726 .879) scale(1.00644)` around its own `translate(4 3)`;
its white g vs the sprite's knock-out IoU 0.845 — a coarser
two-decimal cut of the same mark, fine for a 24-px pill, not for the
icon. viewBox = bbox + 2% = `4.515 3.532 22.792 24.925`; the def id is
`globalplayer-unmasked__a` (the parity test re-prefixes on that pattern
— `-badge__a` failed it).

**Bundle.** `build-svg-icons --only globalplayer`: `flat-svg` at 2.40
against Chrome, split refused ("5 stops (need 2)"). Hand-built in the
castbox form with the shipped dark kept the hark way: `Assets/plate.svg`
(the 5-stop diagonal on a full 32 rect, scale 32, `glass: false`,
opacity `{1, dark 0}`) under `Assets/icon.svg` — the bare white mark
authored in a **1024 viewBox** (`<g transform="scale(32)">` around the
flat's wrapper) so that it shares `dark.png`'s natural size on ONE layer:
`image-name-specializations [{icon.svg}, {dark: dark.png}]` with the
`{1, dark 1}` guard, no position; canvas default
`srgb:0.14510,0.54902,1.00000` (the raster plate's mean 37,140,255) with
the gray dark pin; `appStoreId 1142951331` restored, `hasDark` true;
`light.png` gone. Source **`flat-svg-split+appstore-dark`**: the
validator's `SVG_LAYER_SOURCES` rule rightly refuses `flat-svg-split` on
a bundle holding a PNG, and the label keeps `--split-existing` from
regenerating it (which would drop the dark asset). Probed at 512 against
the old bundle's own ictool renders:

| form | Light vs old Default | Dark vs old Dark |
| --- | --- | --- |
| **A** one layer, SVG@1024 + dark.png specialization | central 3.28 (plate 4.03, mark 0.10; frame 6.69, 88 px > 24) | **0.00** (byte-identical) |
| B twin layers, `icon.svg`@32 `{1, dark 0}` + `dark.png` `{0, dark 1}` | identical to A (0.00) | identical to A (0.00) |
| C no dark asset (the castbox form verbatim, auto-tint) | as A | central **32.21** (mark 47.1): a solid `#258CFF` mark where the app ships a glow |

A ≡ B settles a small law: an SVG whose viewBox equals the raster's
pixel size renders at natural size exactly as the scale-32 form, so
mixed SVG/PNG per-appearance assets can share a layer.

**After `build-assets --only globalplayer`.** Drift vs the rebuilt
master **0.78** (frame 11.69, meanΔ −0.4/+0.1/+0.0, luma 60%, 0% > 40,
0/2 glass); zones: mark 0.11, edge 3.16 (59% of the energy — the
flat-svg floor's antialiasing term), plate 0.69; fit identity;
diagnosis **floor** (edgeShare 0.70, plateRmse 0.66). `facet-drift.json`
34.65 → 0.78 and the `drift-diagnosis.json` entry replaced in place
(another session's concurrent pocketcasts edits in both files left
untouched). validate ✓ 73/73; icons suite 276 ✓. Files:
`platforms/globalplayer/{icon.svg, badge.svg, meta.json,
GlobalPlayer.icon/{icon.json, Assets/{plate.svg, icon.svg, dark.png}}}`,
`pipeline/p3-allowlist.json`. Sheet (old light | new light | old dark |
new dark | flat under the superellipse mask | badge pills):
`scratchpad/globalplayer-work/globalplayer-review.png`; instruments
`globalplayer-work/{samecut,plate,platemodel,kstops,darkpaint,badgereg,
gen-flat,zones,build-bundle,sheet}.mjs`.

Rules worth keeping: (1) measure the mark's own pixels before filing a
residual under material — a "gloss" that is 255 everywhere is a plate
problem; (2) a white official mark still satisfies a bare badge form
when the developer also publishes the coloured form — use that file,
not a plate; (3) an "outer silhouette" flood fill leaks through any
knock-out that reaches the edge — close it morphologically (exact on a
convex mark); (4) a plate that reads differently at the two sides of
the same row is a vignette, and the best 1-D model is a K-stop least
squares at a fitted angle, never greedy stops on projected medians.

**Follow-up, same day: fully vector, Dark included.** The maintainer's
reading — both appearances are the one knocked-out play mark, Dark
paints it with a blue glow instead of white — was taken to the loss bar
("a raster layer may be replaced by a vector when the loss is not
measurable"): `dark.png`'s 224,682 opaque mark pixels at 1024 (2×2
subsample, 56,224) fitted by least squares over stop colours with the
geometry searched, each model then written as an `icon-dark.svg` twin
(image-name-specializations on the mark layer, `{1, dark 1}` guard,
the canvas's gray dark pin), rendered by ictool at 512 and scored
against the shipped `dark.png` rendition (both ictool, same coding):

| model | fit rms (mark px) | central | frame | >24 px | ictool vs Chrome on the twin |
| --- | --- | --- | --- | --- | --- |
| (a) linear 2-stop, 107.5° `#4080FD → #AFFFFE` | 16.27 (max 73) | 12.18 | 7.77 | 7,987 | 1.03 |
| (a) linear 3-stop, 31.5° | 14.55 | 10.19 | 7.01 | 5,818 | 0.96 |
| (b) radial 2-stop, c (324,818) R 691 | 13.31 | 10.26 | 6.46 | 3,814 | 1.02 |
| (b) radial 3-stop, c (330,835) R 686 | 13.05 | 10.13 | 6.34 | 3,772 | 1.02 |
| (c) linear + one radial highlight | 6.97 (max 32) | 11.91 | 7.64 | 9,851 | **3.28** (Δ G +2.7: its `#0000E9` stop hits the CoreSVG green floor) |
| (c) linear + two lobes (seeded BL corner / right tip) | 7.00 (max 31) | 6.18 | 4.09 | 676 (all edge) | 1.03 |
| **(c) linear + three lobes** | **3.80 (max 23)** | **4.58** | **3.05** | 819 (**all edge**, 0 interior) | 1.06 |

The paint is not one glow: a deep-blue band across the top of the body,
a cyan lobe at the triangle's bottom-left corner, a second bright lobe
at the right tip and a darker pocket right of the g — which is why the
single-family models sit at 13–16 and a single highlight degenerates
into a darkening blob (the (c) row: the LS put its "highlight" at
(1143,883) in `#0000E9`). Adopted **linear 73.5° `#4969FF → #3ABFFA`
+ lobe `#C1F6FF` c (326,906) R 694 + lobe `#2A88F5` c (853,489) R 386
+ lobe `#9FD6FF` c (572,374) R 200** (each lobe a `radialGradient`
with the same colour at both stops, `stop-opacity` 1 → 0, the mark
painted four times in that order; all coordinates ÷32 and unwrapped
through the registration into path units). Bar: central **4.58 ≤ 5**;
the 819 px over 24 are every one within 2 px of the mark's silhouette —
the raster's soft alpha against the vector edge, the same edge term
castbox recorded — and on the interior paint the residual is rmse
3.82, max 15.4, 96% of pixels within 8/255. ictool reproduces the SVG
(1.06 vs Chrome on the mark, Δ 0.0/0.1/0.2): the stop law is a no-op on
these stops (lowest green `#2A88F5` = 0.24 linear against a floor of
0.03), which the single-highlight row confirms by contrast. A layer
`fill-specializations` gradient was not used: it ramps as a smoothstep
over the alpha bbox and could not hold the three lobes; the SVG
gradient is the orientation-true form. Visually the new Dark is the
old Dark (4× |diff| faint, edge-only).

Shipped: `GlobalPlayer.icon` = `plate.svg` `{1, dark 0}` + one mark
layer `icon.svg` (the bare white mark, 32 viewBox at scale 32) /
dark `icon-dark.svg` with the guard; `dark.png` deleted; source
**`flat-svg-split`**; `appStoreId` and `hasDark` kept. `badge-dark.svg`
= the same knocked-out mark with the same four paints on `badge.svg`'s
viewBox (`4.515 3.532 22.792 24.925`), so the dark pill shows the g
open onto the black pill; `badge.svg` stays bare with the official
light gradient; both pills render through the static generator and the
parity test (276 ✓). `build-assets --only`, audit vs the rebuilt master
**0.78** (Light unchanged; frame 11.69, fit identity), diagnosis
**floor**, both JSON entries replaced in place again; validate ✓ 73/73.
Sheet (old dark | new dark | 4× |diff| | badge light | badge dark):
`scratchpad/globalplayer-work/globalplayer-review-dark.png`;
instruments `globalplayer-work/{darkfit,render-cands,ship-vector,
sheet-dark}.mjs`, candidates `cand-*.svg` / `cand-*-Dark-512.png`.

### castamatic and moonfm: decanted PNG layers replaced under the loss bar (2026-09-18)

Second and third applications of the rule; podcastparrot measured in the
same pass and refused. Method as for pocketcasts: ictool at 512 of the
decanted bundle (the reference) and the candidate, Default and Dark,
same groups / materials / specializations / canvas, both composited over
128 gray; central = rows/cols 102–409; classes from Chrome masks of the
REGISTERED layer paths (mark = eroded 2 px, edge = ±2 px, plate = the
rest), per-layer cores eroded 2 px; ">24 beyond ±k" counts residual
pixels outside a ±k band around EVERY layer's own boundary, because a
seam where one layer overlaps another is a layer edge the union mask
does not see. The two decanted references re-rendered here are
byte-identical (max |Δ| 0) to the earlier pass's, and the installed
bundles render byte-identical to the scored candidates.

**Registration** (`masks/registration.json`, the flat's paths against
each PNG's silhouette at 1024, IoU hill-climb; px are 1024ths): castamatic
top +2,+2; bottom +5,−4; center scale 1.005 with +4,−2 about (389.5,
511.5) — carried as `translate(.0625 .0625)`, `translate(.15625 −.125)`
and `translate(12.29688 15.92188) scale(1.005) translate(−12.17188
−15.98438)` on a 32 viewBox at layer scale 32. moonfm Vector1 −1,−1;
Vector2 +2,−2; the M 0,0.

**castamatic — form R, shipped.** Six SVG layers in the decanted stack's
three groups, every group material (specular, translucency 0.3,
`blur-material 0.5`, neutral shadow 1 / 0.5), every opacity / glass /
fill specialization and the canvas exactly as decant emitted them; only
`image-name` and `position` changed (checked structurally before the
copy). What each PNG measured as, and what replaced it:

| layer | the PNG | the vector | core RMSE Default (max) | core RMSE Dark (max) |
| --- | --- | --- | ---: | ---: |
| top | flat (230,230,230) | `#E6E6E6` | 0.29 (2) | 0.67 (3) |
| bottom | one plane, 255 clipping at the top-left to 231 at the tip | 2-stop `#FFFFFF → #E7E7E7` on the fitted line (10.5854,20.365) → (19.8144,28.5938) | 0.69 (6) | 0.69 (8) |
| center | a horizontal ramp with a vertical darkening at both ends | 9-stop horizontal base `#FFFFFF F2 E7 E0 DD DD E1 E9 → #F5F5F5` over x 7.2745 → 17.7844 under a black overlay whose opacity ramps .2616 → .0004 (mid) → .2226 over y 9.1591 → 22.8096 | 1.85 (6) | 0.56 (3) |
| top_red / bottom_red / middle_red | the dark twins, `#FFC2C4` / `#FFC2C4` / `#F7C2C5` | the same paths in those flats — decant's `fill-specializations` repaint them in Dark anyway | (in the Dark column) | |

Whole-frame verdict, candidate vs decanted (px counts inside the crop):

| appearance | central | frame | plate | mark | edge±2 | > 24 in crop | > 24 beyond ±2 / ±3 of any layer edge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | **4.71** | 3.62 | 0.40 | 3.04 | 16.31 | 866 (0.91%) | 3 / **0** |
| Dark | **4.26** | 3.51 | 0.32 | 2.40 | 15.26 | 977 (1.03%) | 1 / **0** |

Signed means −0.06/−0.13/−0.13 and −0.13/−0.06/−0.10. PASS. Form L — the
same bundle with the centre as ONE least-squares plane (`#EEEEEE →
#9D9D9D` along (6.5535,9.2196) → (16.5829,8.3784)) — FAILS in Default at
**7.34**: mark 8.06 (max 109), centre-only core **12.79** (max 32, 507 px
over 24 — an interior fail, not a rim): the PNG's crescent brightens
again toward its right tip and darkens toward both cusps, a gloss one
linear gradient cannot hold. Dark passes either way (L 4.38, centre-only
core 2.34, max 7, 0 px over 24: the centre layer sits at opacity 0.2
under the red twin). Rule: a measured
layer is a measured layer — fit the ramp the PNG actually carries, not
the first plane that looks close.

**moonfm — form C, shipped.** `Vector1.svg` (`#0000DA`) and `Vector2.svg`
(`#FE1A86`) replace the two rasters in the glass group (material,
`blend-mode-specializations` with the tinted `soft-light`, shadow 0.5
verbatim); **`Layer_M_Template.png` stays a PNG** in its own group
(`shadow kind: none`). Central **2.22 / 2.22**, frame 1.34 / 1.33, plate
0.27 / 0.08, mark 1.06 / 1.10, edge±2 8.65 / 8.57, 344 / 356 px > 24 in
the crop and **0 beyond ±2** of either vector's boundary; regions
blue-only 0.21 / 0.21, pink-only 0.61 / 0.21, overlap 0.25 / 0.22. PASS.

**The moonfm Dark law (measured, all-vector forms refused).** Four
all-vector forms were rendered against the same references: A (the M as
an SVG, no specializations), B (A + the `{1, dark 1}` opacity guard), D
(rasters kept for the vectors, the M alone as a guarded SVG), E (B + a
white `fill-specializations` pair). Default is fine in every form (A
2.29; the M core reads −0.3 signed). Dark fails in every form — A
**9.10**, B 6.65, D 6.22, E 7.41 — and the failure is the same object
each time: over the M's core (eroded 3 px), the SVG M minus the PNG M in
Dark is a straight vertical ramp, 32-row bands reading 0.0 / +0.2 / +0.6
/ +0.7 / −0.1 / −2.2 / −6.1 / −12.5 / **−18.1** from the top of the M
(row 133) to its bottom (row 394) at 512 — least squares luma Δ =
15.45 − 0.0682·y, rms residual 3.0 against a raw std of 5.5 (form D; E
reads 17.03 − 0.0711·y). Form C reads 0.0 in every band (rms 0.64). So
ictool applies a top-to-bottom darkening to a near-white SVG layer in
Dark that a raster layer never receives — it is not the auto-tint (the
guard is on in B/D/E and the tint would recolour, not shade; the
tint-law gate 2 says a guarded layer is exempt), and a white layer fill
does not remove it (E) — a per-appearance shading on SVG content the
tint law did not cover. Until that ramp is modelled, an M-style
near-white SVG layer cannot replace its decanted raster under the bar,
and the rule's "whatever form the vector needs to reach Dark" stops at a
PNG for it.

**podcastparrot — refused.** The flat's mark as an SVG layer in the
decanted group: central **15.18 / 14.06**, mark core 12.90 / 11.85 with
5,382 / 3,031 mark pixels over 24 (max 240 / 230) and edge±2 56 / 52 —
an interior fail, not a rim: `parrot.png` is painterly (the ledger's
decant entry), and no vector carries it. Stays `decanted` with its PNG.

**Labels.** castamatic → `source: "flat-svg"`: every layer is an SVG and
the validator's `SVG_LAYER_SOURCES` rule accepts it (✓ 73/73); the canvas
and stack are decant's, not `build-svg-icons`'s, so read the label as
"all-vector bundle" only. A plain `build-svg-icons` run skips it (it
only builds platforms with no bundle), but **`--split-existing` would
regenerate it from icon.svg and drop the six-layer stack** — do not run
that flag over castamatic. moonfm keeps `decanted` (a PNG layer remains;
the SVG-source labels would be refused). No P3 declaration touched;
`audit-declared-colors` not run.

**castamatic flat.** The centre ribbon carried `#FCFCFC → #8C8C8C`
horizontal (x 7.28 → 17.387), which against the PNG's crescent reads
+12.8 R at the left third and 165 at the far right where the master
plateaus at 179. `icon.svg` and `badge.svg` now carry the bundle's own
two-gradient stack on the same path (the 9-stop base as `#e`, the
opacity overlay as `#h`, coordinates verbatim since the flat's path is
the bundle's inner user space). Crescent core (Chrome at 1024, eroded 3
px, against the rebuilt master): **27.92 → 15.99**; left / mid / right
thirds 31.50 / 24.49 / 21.91 → 16.66 / 14.57 / 20.89; signed R +12.8 /
+2.9 / +5.2 → +1.3 / +0.2 / +5.7. What remains is the glass's red tint
(G/B −14 to −24 on a neutral ribbon: the layer is `glass: true` over the
red plate, material) and the far-right end, where the master flattens
at 179 under the glass while the base ramp rises to 190 (old −14 under,
new +11 over). `fit-flat-glyph`: translate(0.1130 −0.8873) scale(1.00166),
aspectD −4.36% — the outer C's cut, unchanged by this round.

**After the builds** (`build-assets --only castamatic|moonfm`, icons
build, both under the lock): facet drift castamatic **25.67 → 24.18**
(frame 22.62, meanΔ −9.6/−16.1/−11.0, luma 100%, 5% > 40, `3/6+s`),
moonfm **39.10 → 38.91** (meanΔ +10.5/+26.2/+6.5, 36% > 40, `3/3+s`);
both diagnoses stay `material` (castamatic edgeShare 0.34, plateRmse
12.75, filter true; moonfm 0.24, 12.52) — these are glass-material
pairs and the swap was never going to move them: the vectors reproduce
the rasters, and the rasters were never the drift. `facet-drift.json`
and `drift-diagnosis.json` entries replaced in place (other sessions'
concurrent globalplayer / pocketcasts edits untouched). validate ✓
73/73; icons suite 276 ✓. Files: `platforms/castamatic/{icon.svg,
badge.svg, meta.json, Castamatic.icon/{icon.json, Assets/{top, top_red,
bottom, bottom_red, center, middle_red}.svg}}` (six PNGs gone),
`platforms/moonfm/MoonFM.icon/{icon.json, Assets/{Vector1, Vector2}.svg}`
(two PNGs gone, `Layer_M_Template.png` kept). Sheets (current light |
new light | current dark | new dark, ictool at 512):
`scratchpad/cm-vector/review-castamatic.png`,
`scratchpad/cm-vector/review-moonfm.png`; instruments
`scratchpad/cm-vector/{seam.py, sheet.py, perlayer.py, diag.mjs}` over
`scratchpad/pocketcasts-vector/{score512.py, others/{build.py, masks/}}`.

### moonfm: the M template as a vector, and the backing that reaches Dark (2026-09-18)

The "moonfm Dark law" entry above refused every all-vector form because
the SVG M rendered darker than `Layer_M_Template.png` along a bottom
ramp in Dark. Re-measured from the PNG outward, both halves of that
refusal turned out to be a misreading, and the bundle is now all vector.

**What the template is.** Gray+alpha 1024², 198,151 pixels at alpha 255
and 75,082 at 128–254, all of them interior: alpha is 255 over the blue
chevron's area and ~214 over the pink-only region (an 8×8 cell mean
grid shows the diagonal), so the developer built it from the design's
own two layers, not as a flat white shape. Its silhouette is the UNION
of the two chevron vectors, but not at the offsets our decanted
`Vector1/2.svg` carry: fitted per chevron against the alpha (coordinate
descent on scale/dx/dy, librsvg silhouettes at 1024), the blue chevron
sits at identity and the pink one at **scale 0.996, +1 px x, −1 px y**;
mismatch **2,433 → 78 px**. The unfitted union was a half-pixel outside
the template along the notch edge and one row short at the bottom, and
in Dark the glass edge highlight turned that into a 22-RMSE rim. An
RGBA copy of the template renders byte-identical to it (the gray+alpha
encoding is irrelevant), and an opaque raster of the SVG silhouette has
a flat interior in Dark (+0.9), so the ramp is SVG-vs-raster, not
alpha: ictool's glass material reads alpha as a mask (an SVG carrying
the 214 region at fill-opacity .84 rendered identically to the opaque
one, in both appearances).

**The ramp, characterised.** Glass SVG M minus glass PNG M, Dark, 8×8
over the M's bbox: 0 everywhere except the bottom two row-bands, −8 and
−18, uniform across x. It survives the `{1, dark 1}` guard, a dark
solid or gradient white fill-specialization, over-white fills
(`gray:1.15` clamps: byte-identical to white), the alpha structure, and
native resolutions of 64/512/1024 units (all byte-identical to the
32-unit form). A non-glass white M in the same slot reads +28 at the
bottom instead, and a full-opacity non-glass white M in a group BENEATH
the glass M reads the same +33 — the glass layer passes its backdrop
through with a bottom-weighted weight, and the response to a backing is
linear in its opacity. So the form is: the fitted union as a glass SVG
layer with the guard, over a dark-only (`{0, dark 1}`) non-glass copy
of the same path filled white with a stop-opacity ramp, 0 to 59% of the
M's height then 0.032 / 0.089 / 0.125 / 0.149 / 0.169 / 0.183 at
65.6 / 71.9 / 78.1 / 84.4 / 90.6 / 96.9% (`userSpaceOnUse` on the M's
bbox rows 259–794; two Newton passes from the bare/full-backing band
pair). Bands after: 0.0 / 0.0 / 0.0 / 0.1 / 0.1 / 0.2 where the bare
form read −0.9 … −17.4.

**Scored at 512, ictool vs ictool, against the shipped PNG form:**

| appearance | central | frame | px > 24 | M interior | rim ±3 | mask Δ |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | **0.53** | 0.32 | 0 | 0.59 | 0.69 | 0 |
| Dark | **2.04** | 1.22 | 1 (rim) | 2.20 | 3.17 | 0 |

The residual left is +2 over the pink-only region (the 214-alpha area,
where the raster form also reads +5–9). PASS on both appearances.

**Shipped.** `Assets/M.svg` (fitted union, glass, guard) and
`Assets/M-back.svg` (dark-only ramp backing, own non-glass group,
shadow none) replace `Layer_M_Template.png`; source `decanted` →
`flat-svg` (all-SVG bundle; as for castamatic, the stack is decant's —
never `--split-existing` over it). Drift **38.91 → 38.62**, `3/4+s`,
meanΔ +10.4/+26.1/+6.4, 36% > 40, diagnosis material (the glass
chevrons against a solid flat; the M was never the drift). Raster-element
platforms 14 → 13. The Dark-law paragraph stands as a measurement of
SVG glass layers in Dark; its conclusion ("cannot replace its decanted
raster under the bar") is withdrawn — the rule's "whatever form the
vector needs to reach Dark" gains a fourth form: a dark-only
opacity-ramp backing beneath an SVG glass layer. Sheet:
`scratchpad/moon-q/review-F20.png`; candidates `moon-q/f/F*.icon`.

## Material-off drift: the artwork-only figure of a material pair (2026-09-18)

The drift audit scores the flat against the light Liquid Glass master,
and for a bundle with material (a glass layer or a specular group) that
score is the material's cost plus whatever the flat gets wrong, with no
way to tell the two apart: the diagnosis filed every such pair under
`material` and stopped. moonfm made the problem concrete. Its 38.6 is
the glass chevrons' sheen (the blue runs 3,2,219 at the top to
155,155,245 at the bottom in the glass; the flat paints it solid), and
the only flat that scores low against that master is one with the sheen
painted in (a per-row gradient refit: 12.8 against the glass, **50.5**
against the developer's own layer stack — a glass icon pretending to be
a flat). Meanwhile the flat's actual defect — blue at 85% opacity, a
podlink-era drawing choice, where the developer's stack is opaque blue
over pink — is invisible to the metric, and correcting it makes the
glass figure WORSE (38.6 → 46.3) because the lighter 85% blue happens to
sit nearer the sheen's mean.

**The instrument.** `audit-facet-drift.mjs --material-off` renders every
material bundle a second time through ictool with the material disabled
(`disableMaterial()`: every layer `glass: false`, every group specular
off, translucency off, shadow none, `blur-material` dropped; canvas,
artwork, positions, blend modes and appearance specializations
untouched), squashes it P3→sRGB like a shipped master, and scores the
flat against that too — the `off` column, `materialOff` on the row and
in `facet-drift.json`, `driftMaterialOff` on the site's bundle (a second
dev-only chip on the card, `off 20.38`). Pairs without material get no
figure: their master is already the flat stack (ictool passes rasters
through unchanged). Renders cache under `<work>/material-off` by a hash
of icon.json and the assets; sheets go to `<work>/sheets-off`.
`audit-drift-diagnosis.mjs` then classifies a material pair a SECOND
time on those figures, with the same gates on the material-off sheet:
at the floor, the entry stays `material` alone; above it, the
artwork-level causes follow `material` in `causes` and the bundle joins
those lenses. A new cause came with it, **colour**: the flat's glyph
pixels (not plate, not edge) agree in shape (< 15% structural) but read
≥ 8/255 off in some channel — a brand-colour declaration, an opacity the
stack does not have, a wrong-space transcription; it also fires on
non-material pairs (podbean: −11 on the glyph, filed `plate` alone
before).

**The 13 material pairs, glass master vs material-off master:**

| slug | glass | off | second pass | what the off sheet shows |
| --- | ---: | ---: | --- | --- |
| apple | 55.32 | 53.41 | artwork, plate | a different generation of the art: the decanted rings are translucent lavender, the flat's are solid white; struct 0.54 |
| moonfm | 38.62 | 20.38 | colour, plate | the 85% blue (glyph −27 red); plate 248 vs 255 |
| icatcher | 26.67 | 0.73 | — | its layer IS the flat; 26.67 was all material |
| sodes | 24.67 | 6.06 | colour, plate | glyph −11 green; plate 4.7 |
| castamatic | 24.18 | 19.55 | colour, plate, filter | plate 10.9; the crescent's ramp; glyph −8.7 |
| podcastrepublic | 14.89 | 4.42 | — | at the floor with the material off |
| podcastparrot | 13.87 | 13.87 | geometry | no material effect (specular on a non-glass group does nothing measurable); the vector's edges vs the painterly PNG |
| overcast | 10.99 | 2.92 | — | floor |
| rss | 9.59 | 0.73 | — | floor |
| pocketcasts | 7.41 | 7.41 | colour | no material effect; the app's 235→255 ramp vs the flat's #fff, −10.6 uniform |
| audible | 5.81 | 0.89 | — | floor |
| tunein | 4.97 | 4.97 | (floor) | no material effect |
| jiosaavn | 3.89 | 0.81 | (floor) | |

Two corrections fall out. pocketcasts' 7.41 and podcastparrot's 13.87 do
not move with the material off, so "specular + translucency on a
non-glass layer lifts the plate" (the 4/255 entry) was wrong at the
diagnosis level: on a group with no glass layer the material has no
measurable effect, and pocketcasts' figure is the ramp the developer
paints. And six of the eleven material verdicts hid a real artwork
finding (apple, moonfm, sodes, castamatic, podcastparrot, pocketcasts)
that the second pass now names. `facet-drift.json` and
`drift-diagnosis.json` regenerated from a fresh full audit (71 pairs;
only moonfm's glass figure moved, 38.91 → 38.62, from the section
above); validate ✓ 73/73, icons tests 276 ✓, `tsc` clean.

### apple: the flat assembled from the bundle's own layers, scored material-off (2026-09-18)

The material-off pass filed apple's 55.32 as artwork + plate (off 53.41,
struct 0.54): the flat was the previous generation of the mark — the
`#F452FF → #832BC1` plate and a solid white ring-with-gap glyph — while
the decanted `ApplePodcasts.icon` is three translucent layers (circle1
at opacity .17 and circle2 at .18, both `plus-lighter`; the person under
a white .881 → .86 layer fill at .95) over the `srgb:.573,.225,.760 →
.478,.187,.634` canvas. First flat built against the material-off
master rather than the glass one.

**Measured, not composited.** The three layer paths are Apple's own
(1024-unit CoreSVG, used verbatim under `scale(.03125)`); the colours
are the material-off render read per region and per row, regions from
the paths themselves (plate / circle1-only / circle2-only / person,
interior pixels only). Every region but the person is linear in y to
the row (rms 0.08–0.37/255, within-row sd ≤ 0.6), so each carries a
two-stop gradient evaluated at the canvas law's rows 105 and 919:

| region | @105 | @919 |
| --- | --- | --- |
| plate (fit over rows 130–900, away from the rim) | 147,58,194 | 122,47,162 |
| circle1 | 190,101,237 | 165,91,205 |
| circle2 | 236,147,255 | 212,137,255 (blue pinned: plus-lighter saturates) |

The plate reads the declared canvas +1–3/255. The person is not linear
(its own smoothstep layer fill over its bbox: 251,237,255 flat from row
369 to 620, then down to 231,217,239 at 920; linear rms 2.9) and takes
an 8-stop gradient of 9-row means over its bbox. Trap hit on the way,
the Pocket Casts one again: a `userSpaceOnUse` gradient referenced from
inside the `scale(.03125)` group is read in that group's 1024-unit
space — with 32-unit y's the rings painted their end stop everywhere
(central 12.6, ring1 −14/−6/−19 signed); the ring and person gradients
carry 1024-unit y's, the plate's 32-unit ones.

**Scored.** librsvg candidate vs material-off at 256: central **1.01**,
0 px > 24; per region at 1024, plate 0.84, circle1 0.75, circle2 0.53,
person 2.22, edge 4.68. The audit (Chrome, --material-off):
**55.32 → 12.03** against the glass master, **53.41 → 0.93** with the
material off; diagnosis material alone (the 12.03 is now entirely the
three glass layers' sheen — the same construction as icatcher's 26.67
/ 0.73). `flatSource` set to `official` (spreaker's reading: the
developer's own layer artwork, measured). `fit-flat-glyph` reads
−40% scale on this pair — its colour-isolated "glyph" is the disc
stack, not a mark — and is not a registration finding; the second
pass never consults it at the floor. `badge.svg` followed: the same
plate and three layer paths with the same gradients (ids `apple-badge-*`)
under the superellipse `clipPath`, the plate-badge form the file already
had (viewBox 0 0 32 32 + its own clip; ledger "PlatformBadge vs the
static badge generator"). Both generated badges re-rendered; icons tests
276 ✓.

### castamatic: three layers, and the flat assembled from them material-off (2026-09-18)

**The bundle.** The decanted six layers were three shapes twice over —
`top` / `bottom` / `center` for Light at opacity {1, dark 0}, and
`top_red` / `bottom_red` / `middle_red` for Dark and Tinted at {0, dark 1,
tinted 1}, the twins repainted by `fill-specializations` (two dark
gradients and a dark solid). Collapsed to one layer per group with
`image-name-specializations`, measured against the six-layer form
through ictool at 1024, all six renditions:

| form | Default | Dark | TintedLight | TintedDark | ClearLight | ClearDark |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| plain collapse (twin for dark + tinted) | identical | 4.27, max 35 | 4.95 | 4.07 | 4.86 | 7.59 |
| + Dark centre baked | identical | **0.12, max 9** | 4.95 | 4.07 | 4.86 | 7.59 |
| + tinted → the Light file | identical | 0.12, max 9 | 1.73, max 29 | 0.84 | 1.74 | 2.18 |

Two things the plain collapse lost. The centre's Light layer does not
switch off in Dark — it sits at 0.2 over the red twin — so one file
cannot carry Dark by swapping alone: `center-dark.svg` is the
`middle_red` silhouette in the dark solid (`color(display-p3 .839 .188
.192)`, the fill-specialization moved into the file) with center.svg's
own art at `opacity=".2"` on top, and the layer's dark fill
specialization dropped so the format does not repaint it; Dark then
reads 0.12 RMSE, max 9. And in Tinted the developer's stack shows BOTH
layers — the Light file at 1 on top, the twin at 1 beneath — so the
tinted specialization points at the Light file; what remains (1.7–2.2
RMSE, max 29–37) is the twin showing through the Light layer's 30%
translucency, which two files in one layer cannot express. Tinted and
Clear renditions are neither shipped nor scored (build-assets renders
Default and Dark); the residual is recorded, not hidden. `middle_red.svg`
left the repo; the shipped light master is byte-identical to the
six-layer form and dark within 10/255.

**The flat.** Assembled like apple's: the plate a two-stop gradient
from the material-off render's per-row means (fit over rows 130–900,
rms ≤ 0.43; `rgb(255,85,92)` at row 105 → `rgb(231,19,49)` at 919 —
the declared display-p3 canvas as ictool paints it), and the three
Light layer files verbatim, ids prefixed. Two measured corrections on
the way: (1) the group order — top is the topmost group and center the
lowest, so the crescents paint OVER the centre's tips; drawn the other
way round the centre region read 9.6 RMSE and the edge 8.3; (2) an
attempt to refit the centre's vertical overlay from the render was
chasing that same error (the "brightening toward the bottom" was the
bottom crescent), and center.svg's own `vy` overlay is right as it
stands. Candidate vs material-off at 256: central **0.72**, 0 px > 24;
per region plate 0.70, top 0.11, centre 0.85, bottom 0.76. The audit:
**24.18 → 11.73** against the glass master, **19.55 → 0.76** with the
material off; diagnosis material alone (the 11.73 is the centre's glass
and the groups' specular). The previous flat's plate (`#FF5960 .964 →
#FF3A42 → #E51231`) and the refit crescent are gone with it. Badge
regenerated from the flat under the superellipse clip; `flatSource`
official.

### fountain: the official Android VectorDrawable becomes the flat; the bundle's raster stays (2026-09-18)

The four `geometry` pairs (anytimeplayer, fountain, podverse, snipd)
were not in the Android adaptive-icon round, so their official APKs
were opened this time (apkeep `-d google-play`, Aurora anonymous
token; Play package ids read off the developers' own sites where they
link them, else the Play search page).

**fountain (`fm.fountain.apps` 1.5.6, versionCode 1826, Play signing
cert SHA-256 `ff9bda989a899f4caf997ec2484db0fbfe6a7ab1202bbdfbb72ee753c468aa0e`).**
Adaptive icon: background a VectorDrawable black square, foreground a
VectorDrawable of the two-drop mark — a solid `#f8a025` lower drop and
an upper drop under an inlined `<gradient>` (`#fcb70c → #fba422`,
vertical, y 25.01 → 41.01 in path space) in a group at scale .58,
translate 22.68 on the 108 viewport. Converted path-for-path. Against
the iOS `glyph.png` (the store raster the bundle carries), bbox aspect
0.4480 on both sides and bbox-normalised silhouette IoU **0.990**: the
same cut of the mark. The colours are not the same: the lower drop
agrees (248,160,37 vs 248,160,38) but the raster's upper drop starts at
255,195,2 where the vector declares an sRGB `#fcb70c` (252,183,12) —
the iOS art carries a yellow the Android vector does not. So the flat
takes the vector's GEOMETRY and the shipped master's COLOURS: lower
drop `rgb(251,161,38)` (interior mean, flat to the row), upper drop a
16-stop vertical gradient of the master's per-row means over the
drop's eroded interior (255,195,2 at row 94 → 251,165,34 at row 440),
registration a coordinate descent on the audit's own scorer:
**scale 1.905 about (511.25, 511.75)** from the bbox start of 1.914.
Read the colours from the MASTER, not from the asset PNG — the first
pass read `glyph.png` and scored 12.5 on the glyph interior; the
master reads 1.15. Also measured: a silhouette-mismatch fit at 1024
(mismatch 2,567 → 1,442 px at scale 1.913, +0.5/+0.75) scores WORSE on
pixels (flat 6.40, bundle probe 8.13) — the raster's edge is soft, and
minimising binary mismatch is not minimising RMSE; the RMSE fit stands.

Audit: **17.95 → 5.53** (Chrome; librsvg candidate 5.58), residual by
class at 1024: glyph interior 1.15, plate 2.78, rim 50.5 on 2.7% of the
crop — every pixel over 24 is the raster edge band. Diagnosis stays
`geometry` (edgeShare 0.98) at the floor's doorstep. `flatSource`
official; badge regenerated from the same paths to the previous
badge's measured ink box (14.625–25.4 × 8–32, h 24, scale 0.9121).

**The bundle's raster replaced, by decision.** The same vector as a
`glyph.svg` layer in place of `glyph.png`, ictool vs ictool at 512:
central **7.15 / 7.09** (Default / Dark), glyph interior 0.83, plate
0.00, every >24 pixel inside the 2-px rim (1,277 / 1,299), rim RMSE
29.8 — the loss bar's rim clause met, its central clause not: the store
raster's edge is ~1 px softer than a CoreSVG edge and nothing legitimate
sharpens or blurs the other side. The maintainer chose the vector
anyway (2026-09-18): the residual is entirely the raster's own
antialiasing, and the developer's VectorDrawable is the more
authoritative artwork. Recorded as the first waiver of the central
clause; the rule stays as written for cases where the residual is not
the edge alone. Source `appstore-artwork-split` → `flat-svg-split`
(canvas plus the flat's mark as an SVG layer, with the `{1, dark 1}`
guard). Drift after: **1.01**, floor — the flat and the bundle now
share the glyph. Raster-element platforms 13 → 12.

**podverse (`com.podverse`).** Play download refused (silent); the
source is open (podverse-rn): the adaptive icon is
`@color/ic_launcher_background` plus a RASTER foreground
(`mipmap-*/ic_launcher_foreground.png`), and podverse-ios's
`AppIcon.appiconset` is PNGs only. podverse-web publishes Illustrator
wordmarks (`podverse-logo-*.svg`, `podverse-brand-blue.svg`) whose
"O" is the headphones — a real vector of a RELATED drawing, not of the
icon: bbox-normalised IoU 0.9815 against `glyph.png`, but as a flat at
the bbox registration it scores 19.33 against the master (the traced
flat scores 13.13), 17.98 after an RMSE fit, and **13.83 with the band
and each cup fitted separately** (silhouette IoU 0.9418): the band's
thickness and the cups' set differ, so no placement of the wordmark's
parts reproduces the icon. `safari-pinned-tab.svg` is a potrace
square. The maintainer's caution stands: the raster is the better
reference here, and the flat is unchanged.

**snipd (`ai.topicfinder.podcastdiscovery` 4.1.21, cert
`58bd20a10aebf39f4623e5f303498e0b8f95cac48c6dd1117ff7b39061732b9a`).**
Degenerate adaptive icon (`<background>@null` / `<foreground>@null`,
the playerfm pattern); the launcher is a 192-px `ic_launcher.png`, and
no drawable with `pathData` beyond Material and Intercom UI vectors.
Nothing to adopt.

**anytimeplayer.** Already answered in "registered off the inner
features": the open repo's only VectorDrawable is the launcher
background. Not re-opened.

### moonfm: the flat as the developer's opaque stack, material-off (2026-09-18)

The material-off pass filed moonfm's 38.62 as colour + plate (off 20.38):
the flat painted `#0000DA` at opacity .85 over `#FE1A86` on a white
square, a podlink-era drawing, where `MoonFM.icon` is opaque blue over
pink on the declared gray 1.0 → 0.925 canvas. The apple/castamatic
method again: the bundle's own layer paths verbatim, colours and plate
read from the material-off render, scored against that render.

**Measured.** Region masks from the layer files themselves (librsvg at
1024; no P3 fills in these assets), interior pixels eroded 3 px. The
two chevrons are perfectly flat with the material off — blue
**1,0,218** and pink-only **255,25,134**, sd 0.00 on every row (the
declared `#0000DA` / `#FE1A86` after ictool's P3→sRGB squash, ±1). The
plate, fitted linearly over rows 130–900 on opaque pixels only (the
first fit swept the transparent squircle corners in and read rms 3.9),
is **255.45 → 236.06** at the canvas law's rows 105/919, rms 0.22–0.24
per channel — the declared 255 → 236 to within half a level, with a
within-row sd of ~1 that is ictool's own plate noise. The M template
(`Assets/M.svg`, white, beneath the chevrons in the material-off stack)
DOES show: 596 px where M > .5 and the chevron union < .5, 478 of them
on row 794 — the M's fitted pink chevron sits −1 px in y, so the
union's bottom edge is one row lower than the blue chevron's, and that
row reads 250 against the plate's 239. Nothing else of the M is visible
(666 px at > 0.2 coverage in total).

**What the 20.38 was**, one change at a time, librsvg candidate vs the
material-off render at 256 (per-region RMSE at 1024 in brackets):

| candidate | central | plate | blue | pink | M rim | edge |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| shipped flat (85% blue, white plate, no offsets) | 20.38 | 11.06 | 25.94 | 0.82 | 170 | 40.7 |
| opaque declared colours, white plate, no offsets | 8.51 | 11.06 | 0.58 | 0.82 | 200 | 37.8 |
| + fitted plate | 0.83 | 2.56 | 0.58 | 0.82 | 16.1 | 6.3 |
| + measured colours (1,0,218 / 255,25,134) | 0.62 | 2.56 | 0.00 | 0.00 | 16.1 | 6.3 |
| + the M layer beneath | **0.51** | 2.56 | 0.00 | 0.00 | 4.8 | 6.2 |
| the same with the two layer translates stripped | 7.39 | 2.56 | 0.00 | 0.00 | 200 | 35.6 |

So the "about 8" that the estimate could not place was the two layer
offsets — Vector1 at `translate(-0.03125 -0.03125)`, Vector2 at
`translate(0.0625 -0.0625)` (1 and 2 px at 1024): the blue's edge
against the pink and the union's edge against the plate are each a
pixel or two off without them, and that alone costs 7.4 central and
35 on the edge band. The M's one white row is worth 0.1 central; the
plate's 2.56 is the rows outside the crop (band 960+ reads 2.9 where
the clamp and the resize meet) plus the ~1 within-row noise — inside
the crop every 64-row band reads 0.6–1.05. The edge's remaining 6.2 is
librsvg vs CoreSVG antialiasing on a 1–2 px band and does not reach the
256 figure. Trap not hit this time but checked for: the plate gradient
is `userSpaceOnUse` on the ROOT (32-unit y 3.28125 → 28.71875), and the
layer groups carry only translates, so nothing scales the gradient
space (the apple/pocketcasts trap).

**Shipped.** `icon.svg`: full-bleed plate under the fitted two-stop
gradient (`rgb(255,255,255)` → `rgb(236,236,236)`, id `moonfm-plate`),
then in the bundle's draw order (groups and layers list top-to-bottom
in icon.json, so drawn last-first): `M.svg`'s two fitted paths in
white, `Vector2.svg`'s group and path verbatim in `rgb(255,25,134)`,
`Vector1.svg`'s verbatim in `rgb(1,0,218)`. The audit (Chrome,
--material-off): **38.62 → 44.36** against the glass master, **20.38 →
0.49** with the material off — the glass figure rises, as the
material-off entry predicted, because the opaque blue sits further from
the sheen's mean than the 85% blue did, and the 44.36 is now entirely
the three glass layers' sheen (signed +31/+37/+6, the same construction
as apple's 12.03 / 0.93 and icatcher's 26.67 / 0.73). `flatSource`
official (the developer's own layer artwork, measured). `badge.svg`
stays the bare-mark form it had (viewBox 8 8 24 24, no clip, no plate)
with the same three layers under one `translate(20 20.35)
scale(1.3036) translate(-16.0125 -16.45)`, sized to the previous
badge's measured ink box at 960 px: 8–32 × 9.4–31.3 (h 21.9) before and
after, to the pixel. Validate ✓ 73/73, icons tests 276 ✓.
`facet-drift.json` / `drift-diagnosis.json` not regenerated here; the
material row will read `off 0.49` on the next full audit. Candidates
and scorer in `scratchpad/agent-moonfm/` (`build.mjs`, `badge.mjs`,
`cand-*.svg`).

### podbean: recoloured from the store raster (2026-09-18)

Diagnosis had podbean at **12.51** under colour + plate (glyph −11/−11/−10,
plate RMSE 11.7, struct 0.6%). The bundle is `appstore-artwork` — one
raster layer, `Assets/light.png` 1024² RGB — and the master
(`packages/refraction/assets/podbean.png`) IS that raster inside the
squircle: master − artwork on the central crop reads 0.03/0.03/−0.03 mean,
rmse 0.64 on plate, 0.79 on glyph. The only thing ictool adds is a rim
light within 24 px of the mask edge (+16.6/255 mean there, rmse 31.6;
nothing beyond 48 px), all outside the crop. So the whole 12.51 was
artwork drift, and every number below was read off the master with masks
rendered from the flat's own paths (librsvg at 1024, hex fills so no P3
trap; eroded 3 px; the two-subpath green path split into ring and outer
arc — exact split, 0 differing alpha pixels).

**Glyph (was one `#8DC742` = 141,199,66 for all three greens, `#fff`
dot).** The artwork paints a fading wifi: three greens, each flat to
< 1/255 across its rows and columns — outer arc **119.1/165.6/54.9**
(`#77A637`), inner arc **129.1/180.4/58.4** (`#81B43A`), ring
**141.5/198.2/63.1** (`#8EC63F`; the old green was the ring's colour applied
to all), dot **243.6/243.6/244.3** (`#F4F4F4`, not white). All in sRGB
gamut; no P3 declaration, and the stale `podbean/icon.svg` allowlist key
(`0.1451 0.1255 0.1529`, a plate triple from a flat that no longer
exists) was removed.

**Plate (was a 5-stop vertical `#29222C → #1D181F`, plate RMSE 6.72 in
the crop at 256).** Not a vertical gradient: per-32-px-cell medians show
an ambient ramp plus a broad glow around the mark. Decomposed at 1024:
(1) ambient = per-row medians of plate pixels ≥ 120 px from the glyph
and ≥ 48 px from the rim (read from the artwork, which has no rim):
46/39/49 at row 0 falling ~1/255 per 16 rows to 31/26/33 at row 288,
**29/24/31** from row ~330 to the bottom (rows 256–544 have no ambient
pixel — the mark spans the width — and were interpolated linearly);
greedy 1.5/255 stops → five: `#2E2731` (0) · `#2D2530` (.046) · `#251F27`
(.157) · `#1F1A21` (.319) · `#1D181F` (1). (2) glow = residual over the
ambient as a function of distance to the mark (chamfer transform of the
flat's own coverage): on pixels outside the mark's convex parts it is one
clean kernel — 12.3/17.1/6.4 at 4 px, 8.9/12.2/4.6 at 16, 3.7/5.4/1.9 at
40, 0 by 72 px, and the same curve above the arc, beside and below the
ring; between the arcs it reads the SUM of the two nearest bands
(5.9/8.3/2.8 at 44 px ≈ 2 × 2.9/4.4/1.4) — an additive outer glow. Plate
model ambient + glow(d) scores 2.95 on the crop's plate pixels at 1024
(per-row medians alone 5.0; the old gradient 7.0).

**The glow without a filter.** House format allows no `<filter>`, so the
distance function is built from stroke dilations: `<g id="podbean-mark">`
(the three parts via `<use>`) stroked nine times beneath the fills,
widths 0.5 … 4.5 units in 0.5 steps (= 8 px bands at 1024, out to 72 px),
`stroke-linejoin="round"` (a round-joined stroke of a closed outline is
the exact Minkowski dilation, so each band IS a distance shell), one
colour `#3E4631` = ambient 31/26/33 + 2.5 × the 0–8 px residual, and
per-band `stroke-opacity` solved sequentially from the outside in so the
composited stack reproduces the band means (0.015 at 4.5 → 0.12 at 0.5).
The three parts' stacks overlap between the arcs and compose
normal-over, which at these alphas is nearly additive — the analytic
alphas still underpaint (plate signed +2.8/+3.0 at gain 1), and a global
gain on the alphas swept on the audit-method scorer is flat between 1.2
and 1.3 (3.64 / 3.65); **1.25** adopted (plate signed 0/−0.2/+0.9).
Colour λ 1.8 / 2.5 / 4 and 6-px bands change nothing beyond 0.1.

**Registration.** Untouched: the wrapper
`translate(0.1716 0.1655) scale(0.98949)` stays. fit-flat-glyph isolates
only the white dot here (168 × 168 at 511.5,705.5 both sides) and reads
`translate(0 −0.0156) scale(1)`; a coarse-to-fine grid on the librsvg
scorer (0.1 unit / 0.5% then 0.025 / 0.125%) finds 3.46 vs 3.64 at
translate(0.1466 0.1405) scale(0.99074) — −0.025 unit and +0.125%, under
the 0.08 / 0.8% thresholds, not applied. Band widths at 1024: the
master's arcs are 102 px on column 512 where the flat's are 100–101, 180
vs 176 on row 300 — the raster's ~1-px soft edge (one 126-valued pixel
between 165 and 40 on column 512), not placement.

**Numbers** (`audit-facet-drift --only podbean`, Chrome): central
**12.51 → 3.92**, frame 14.25 → 10.90, meanΔ −2.1/−4.2/−1.8 →
+1.2/+1.0/+1.3, struct 0.6% → 0.4%, maskΔ 1.8% (unchanged, the superellipse vs
iOS squircle). Per region on the Chrome raster at 256 (old → new): green
15.97 → **0.77** (signed −11.3/−18.1/−7.0 → +0.4/+0.5/+0.6); white 10.69 →
**0.59**; plate 6.72 → **2.62** (far plate 4.02 → 2.06, plate within 30 px
of the mark 9.11 → 3.21); edge 16.37 → 9.91 on 2,916 px, now 79% of the
remaining energy and all of it the raster's soft edge over the glow.
librsvg reads the same flat at 3.66 (Chrome vs librsvg 1.3 rmse on this
flat, edge antialiasing). Diagnosis colour + plate → floor.

**Badge.** Bare mark (viewBox `8 8 24 24`, no clip) kept in that form;
the compound path split the same way and the three greens + `#F4F4F4`
applied; no glow (there is no plate to glow over). Geometry 0 differing
pixels; ink box 8.000–31.977 × 10.227–29.938 before and after.
`flatSource` unchanged (no key in this meta).

**Traps.** Read the plate from the master, not `light.png`, only inside
48 px of the rim — beyond that they are the same pixels and the artwork
is the cleaner read for the ambient rows (no rim light). A stroke stack
is a max-of-distance model; the artwork's glow is a sum — per-part
stacks composited normally recover most of it, the rest is the gain. The
gap rows' ambient is an interpolation (nothing in the master measures
it), so the between-arc profile carries that assumption; its ≈ 2 ×
outside reading is the check that it holds. Codegen prefixes `<use
href>` ids (`podbean_podbean-mark`) and keeps `stroke-opacity`; the
static flat under the superellipse mask renders the stack as written.

**Files.** `platforms/podbean/icon.svg` (gradient stops, part colours,
glow stack — paths and wrapper verbatim), `platforms/podbean/badge.svg`
(colours, split path), `pipeline/p3-allowlist.json` (stale key
removed). Not touched: `facet-drift.json`, `drift-diagnosis.json`,
README, meta.json, the bundle. validate ✓ 73/73, icons tests 276 ✓.
Instruments in the session scratch `agent-podbean/`: `measure.mjs`,
`plate2d.mjs`, `platemodel.mjs`, `ambient.mjs`, `glowprofile.mjs`,
`build.mjs` (OPT gain/step/kmax/lam), `score.mjs`, `chrome-score.mjs`,
`grid.mjs`, `region-chrome.mjs`, `verify-geom.mjs`, `audit0/1.json`.

### sodes: the flat assembled from the bundle's layer, material-off (2026-09-18)

The material-off pass filed sodes' 24.67 as colour + plate (off 6.06;
glyph −2.5/−11.1/−0.6 material-off minus flat, plate 4.7, structural
0): the shapes agreed and the colours did not. Two declarations were
wrong, neither of them a transcription error. The plate carried the
canvas's own `display-p3 .82,.229,.949 → .514,.102,.78` verbatim but
spanned `y1=0 → y2=32` — the canvas-inset law again (rows 105 → 919,
clamped outside), so the flat's ramp ran 10% slower at each end. And
the mark was `#fff`, where the bundle paints `gray:1` inside a group at
**opacity .95** — the 5% of purple showing through is the −11 green.
Nothing in the flat was off by more than the format's own laws.

**Measured.** One layer, `1.apostrophe.svg` (1024-unit CoreSVG, one
path), position scale .95996 with a −0.5 pt translation: the path is
used verbatim under `translate(.625015) scale(.02999875)` — the same
placement the previous flat already had (structural 0). Mask from that
path at 1024; the material-off render read per region and per row:

| region | reads | @105 | @919 |
| --- | --- | --- | --- |
| plate (outside the mark dilated 3 px, cols 130–894; fit over rows 130–900, rms 0.35/0.27/0.11, within-row sd ≤ 1, left band = right band to 0.03) | linear in y | 227,36,251 | 144,3,207 |
| mark (eroded 3 px, rows 161–867) | within-row sd 0.00 on almost every row; a 4/255 ramp in red, 1/255 in green and blue | 255,244,255 | 250,243,253 |

The plate is the declared P3 canvas as the shipped master squashes it
to sRGB — every channel inside sRGB, so the flat declares `rgb()` and
needs no allowlist entry (the previous flat's `color(display-p3 …)`
triples leave with it). The mark's ramp is white at .95 over the
plate's line (predicted 253.3/243.9/254.7 at row 161 and
249.7/242.5/252.7 at 867 from the plate fit; measured 254/245/255 and
250/243/253 — ictool composites the opacity ≈ 0.5/255 brighter than
straight sRGB math). Three encodings of the mark were scored against
the material-off render (librsvg at 1024 → 256 lanczos3, over gray,
rows/cols 51..204): the bundle's own `#fff opacity=".95"` **0.79**, a
two-stop gradient of the fit evaluated at the canvas law's rows **0.72**,
a flat `rgb(252,244,254)` 0.85. The gradient ships; the verbatim
opacity form is within 0.07 of it and is the same thing said twice.
The gradient is referenced from inside the scaled path, so its y's are
in the path's 1024-unit space: rows 105 / 919 of the canvas are
`(105 − 20.0005) / .95996 = 88.54` and `936.50` there (the
`userSpaceOnUse`-inside-a-scaled-group trap, apple's ledger).

**Scored.** Candidate vs material-off, per region at 1024 inside the
audit's crop (rows/cols 204–816): plate **0.75** (signed
+0.20/+0.01/+0.04), mark **0.63** (+0.20/−0.28/−0.28), the 3-px edge
band 4.38 (1.9% of the crop; the 468 pixels > 24 are all the mark's
antialiased outline, CoreSVG vs librsvg). Outside the crop the render
carries a bright ~20-px band inside the iOS squircle's edge (row 8
reads 255,91,255; row 20 239,47,255; row 40 is the plate) that no
full-bleed flat reproduces and the audit's crop never sees — reported
so nobody chases it. The audit (Chrome, --material-off):
**24.67 → 20.14** against the glass master, **6.06 → 0.70** with the
material off. The 20.14 that remains is the layer's glass, the group's
specular and its .45 translucency — the icatcher construction (26.67 /
0.73). `flatSource` set to `official` (the developer's own layer
artwork, measured). `badge.svg` followed in the form it already had —
plate badge, viewBox 0 0 32 32 under the superellipse `clipPath` —
with the same two gradients (ids `sodes-badge-*`); generated badges
re-rendered by the build. validate ✓ 73/73, icons tests 276 ✓.

Trap, small but real: a 1-channel mask PNG read back through sharp
`.raw()` without `toColourspace("b-w")` comes back with three channels,
and every index into it is off by 3× — the first per-region pass read
plate 8.4 and 18,700 pixels > 24 on artwork whose rows all read ~1/255.
Check `info.channels` before indexing a mask.

### pocketcasts: the flat takes the app's ramp (2026-09-18)

The material-off pass filed pocketcasts' 7.41 as `colour` (glyph −10.6
uniform, material-off figure identical to the glass one: the group's
specular and translucency do nothing measurable on a non-glass layer,
which retires the 4/255 entry's "material lifts the plate" reading).
The flat painted the official glyph `#fff`; the app paints it under a
vertical ramp, `gray = 230.93 + 0.02779·y` at 1024 in the shipped PNG,
and the bundle's `Assets/icon.svg` already carries that ramp as an
objectBoundingBox gradient (`#EBEBEB → #fff @ .9839`, measured in
"pocketcasts: PNG layers vs the official vector under the loss bar").
Re-read from the material-off render: `gray = 231.44 + 0.02775·y`, rms
0.11, 235.6 at row 149 to 255.7 at row 874 — the same line. The flat
now carries the same gradient on the same path; plate stays the brand's
`#F43E37` (the render reads 245,62,55, ictool's +1 on the red channel
through the P3 round trip, not a declaration to copy). Candidate vs
material-off at 256: **0.99**, 0 px > 24, mark interior 0.75. Audit:
glass **7.41 → 1.12**, material-off 1.12; diagnosis floor. The badge
(the brand's own roundel artwork, white glyph) is untouched: it is
their badge, not our reading of their icon.

### snipd: the S measured as two circles (2026-09-18)

Diagnosed `geometry` at 8.33 after the 2026-09-17 plate and gradient
refit, with a "specular highlight across the centre" as the stated
remainder. At the audit's 256 the residual split as: the edge band 55%
of the energy (RMSE 42, +36 green — the master greener just OUTSIDE
the flat's S), its 1–2 px outer ring 30%, the top lobe 9%, the bottom
lobe 3%, plate 1%. Not a highlight problem; a shape one. Two false
leads, measured and dropped: the master's edge is a ~5-px ramp at 1024
(G 33 → 236 over five pixels where a vector edge is one), but blurring
the candidate by σ 1–4 px only worsened the score (5.80 → 6.09 →
14.81), so the audit's resampling already absorbs the ramp; and a
per-lobe RMSE descent on scale/offset (shared 8.41 → 6.11, per lobe
5.90) kept enlarging the discs without closing the edge.

**What the S is.** With the mask confined to the crop (the first pass
took the squircle's rim light for S pixels and fitted nonsense), rays
from each lobe's centre over its outer arc give least-squares circles:
top lobe centre (550.5, 471.9) px, r **240.8**; bottom (471.6, 551.0),
r **240.4**; rms 0.35 / 0.37 on the G > 110 boundary. The half-disc
model's centres were within 0.3 px; the seam direction (−1, 1)/√2
passes through both centres to 0.14 px; the centres sit 111.7 px apart
along it where the shipped path had 110.8. The tips retract 2–4 px
from the sharp corner. So the mark is the two half-discs at scale
1.003, 0.9 px further apart, with the boundary at the raster's 50%
level one pixel inside the G > 110 contour: r **239.8 / 239.4** px
(scored 5.62 → 4.71 for that pixel; −1.5 px 5.15, −2 px 6.06). The
tips are SHARP: a scored fillet (r 0.2, worth 0.65 on the figure) was
shipped for a day and withdrawn on 2026-09-19 — it was mimicking the
raster's antialiasing at the corners, not the developer's mark, and
the maintainer knows the mark. Lobe colours
are the master's per-row means over each lobe's eroded interior as
two-stop gradients: top 123,255,216 → 0,227,158 (rows 237–627, rms
5.2 in red — the highlight lives here, a diagonal component the row
model does not carry), bottom 10,218,154 → 0,163,112 (rows 396–785,
rms ≤ 1.4). Plate gradient unchanged.

**Shipped.** `icon.svg` built from those parameters (no path traced:
the geometry is the circle fits and the seam, the corners sharp).
Audit **8.33 → 5.43** (4.78 with the withdrawn fillet); what remains is
the raster's ~5-px edge ramp and the corners' antialiasing, and the
diagnosis reads `geometry` at the floor's doorstep. The store raster
stays in the bundle. Badge in its bare-mark form, the same two paths
and gradients to the previous ink box (w 18.15 → 17.97, h 24 both).
validate ✓ 73/73, icons tests 276 ✓.

## Translucency and shadow in the flats (measured 2026-09-19)

The material pairs' whole figure was the glass material, and the vector
facet stayed flat by decision. The maintainer reversed that decision on
2026-09-19: the material's vector-expressible parts go INTO the flats.
What those parts are, measured by ablation through ictool (central RMSE
of the flat against the render with one part removed):

| pair | full | no translucency | no shadow | no specular | no refraction | all off |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| icatcher | 26.8 | 3.5 | 25.4 | 26.8 | 26.8 | 1.3 |
| moonfm | 44.3 | 5.8 | 44.3 | 43.3 | 44.3 | 1.1 |
| apple | 12.3 | 6.6 | 9.8 | 10.9 | 12.4 | 1.1 |

Translucency is nearly the whole material; shadow ~4; specular 0–5;
refraction nothing at 256.

**The translucency law.** Per row, a glass layer blends toward the
backdrop with a weight that rises from 0 at the top of its bounding box
to about the group's `translucency.value` at the bottom — read exactly
against the render with the layer hidden (the true backdrop), per row
decile: icatcher T .5 → 0.01 0.02 0.05 0.09 0.13 0.19 0.26 0.33 0.39
0.47; sodes T .45 → 0.02 … 0.40; castamatic T .3 → 0.02 … 0.20; rss
T .25 → 0.01 … 0.14; audible T 0 → 0 throughout; roughly T·f² over
the box. Two things the per-layer read got wrong before the law was
right: (1) a lower layer must not read pixels where a layer above it
paints (each layer's footprint is what its hiding changes with
translucency off, minus the footprints of the layers above); (2) the
blend is toward what lies beneath the layer's GROUP, not toward
sibling layers in the same group — moonfm's blue chevron fades to the
white M beneath the group, not to the pink chevron under it inside the
group (per-layer masks scored 23.8; the group mask 6.8). So the weight
curve is read over the union footprint of a group's glass layers and
applied to the group. Layers whose visible footprint is under 0.5% of
the canvas (moonfm's M, a one-row rim) carry no material.

**The shadow.** luma(no-shadow − full) outside every footprint, fitted
jointly as Σ a_k·blur_σ(silhouette_k shifted down by dy) with one (dy,
σ) per bundle and an opacity per group: icatcher dy 32 σ 32 a .043
(peak 10/255 measured, 5 modelled — the real shadow is denser near the
edge than a gaussian of the silhouette), moonfm dy 48 σ 32 a .084
(20.7 / 20.6), apple dy 40 σ 32 a .052/.018/.004, sodes dy 32 σ 32 a
.075, rss dy 40 σ 32 a .046, audible dy 32 σ 26 a .057. An absent
shadow key is Icon Composer's DEFAULT shadow, not none (icatcher).

**The SVG form** (`pipeline/material-flat.mjs`: `measure` renders the
ablations and hides through ictool, cached under /tmp/material-flat-
work; `apply` rewrites icon.svg through jsdom, one `--map
"<layer file>=<css selector>"` per glass layer file). Per glass group:
the matched elements move into `<g id="<id>-material-n-layer">` under
`<g mask="url(#…-mask)">`, the mask a white rect under a userSpaceOnUse
vertical gradient from the group's top row to its bottom row with
stop-opacity 1 − weight(decile); before it, `<use href="#…-layer"
filter="url(#…-shadow)">` where the filter is feGaussianBlur(SourceAlpha,
σ/32) → feOffset(dy/32) → feFlood(#000, a) composited `in` — a shadow
of the layer's full silhouette, never merged with the source. Root
units throughout: an element nested under transformed groups is LIFTED
to the top level under a replica of its ancestor transforms (the
userSpaceOnUse trap, again) — in the flat's own paint order, since the
bundle's group order put apple's person beneath its rings once (35.4)
and the pink chevron over the blue once (58.6). The plate and every
non-glass element are untouched; a flat already carrying the material
is refused.

**Results** (audit, glass master, before → after; badges unchanged —
they are bare marks or brand plates, not renditions):

| pair | before | after | left |
| --- | ---: | ---: | --- |
| icatcher | 26.67 | 2.56 | |
| moonfm | 44.36 | 6.80 | specular (no-specular ablation 43.3 → the ~5 it is worth) |
| sodes | 24.67 | 3.63 | |
| castamatic | 11.73 | 9.94 | top/bottom crescents are not glass layers: specular only |
| apple | 12.03 | 5.72 | specular on three groups |
| podcastrepublic | 14.89 | 6.52 | specular |
| rss | 9.59 | 4.71 | |
| audible | 5.81 | 3.79 | shadow only (T 0) |

overcast (T .1, weights ≤ 0.03) and pocketcasts/tunein/jiosaavn (no
glass layer) were left as they are.

**The instrument, adjusted.** A flat that carries the material (ids
`<id>-material-…`) is scored against the glass master only:
`audit-facet-drift.mjs --material-off` skips its material-off figure
(that render is no longer the flat's reference — scored against it the
materialised flats read 7–41, which is the material they now carry, not
a defect), and the diagnosis's `filter` cause ignores a material
shadow filter. Catalogue after: 60 of 71 pairs at the floor against the
glass master; the material lens holds six (podcastparrot, overcast,
castamatic, moonfm, podcastrepublic, apple), every one of them the
specular the vector cannot carry, or a raster.

## The Raster facet: the App Store's own artwork, dev-only (2026-09-19)

A fourth dev-only grid facet, "Raster": for every bundle with an
`appStoreId` in meta.json, the App Store's 1024 marketing icon
(`itunes.apple.com/lookup` → the 512 artwork URL rewritten to
1024x1024bb.png, as the 2026-09-13 store cross-checks did), fetched by
`pipeline/fetch-appstore-artwork.mjs` into `apps/web/public/raster/`
(generated, gitignored, cached; `pnpm dev` runs it and tolerates being
offline). Routed at /raster behind the lens gate, a tile per card under
the iOS corner radius, a detail segment, and menus that copy or
download the store PNG (no Finder row: the file is a cache, not a
source). 26 ids added to meta this round from an iTunes search by name,
accepted only where seller and bundle id name the platform: amazonmusic
510855668, anytimeplayer 1582300839, apple 525463029, audible 379693831,
castamatic 966632553, castbox 1243410543, castro 1080840241, disctopia
1162011563, fountain 1576394424, goodpods 1483407582, icatcher 414419105,
moonfm 1243771413, netflix 363590051, neuecast 6446780219, overcast
888422857, pocketcasts 414834813, podcastapp 1199070742, podcastguru
1535235039, podcastrepublic 6443981281, podhome 6736411073, podurama
1497491520, rssradio 386600664, sodes 1321953436, spotify 324684580,
spreaker 388449677, yoto 1412039719. Not identified: antennapod,
podcastaddict, podkicker (Android only), curiocaster, listennotes,
podcastindex, podnews, rss, subscribebyemail, subscribeonandroid (web
or no app), gpodder, greatpods, podchaser, podengine, podfriend, podlp,
podstation, rephonic, stenofm, tunestr (the search returned other
apps). 53 artworks fetched.

**Android-only platforms (2026-09-19).** The same facet takes Google
Play's icon where there is no iOS app: a `playStoreId` (the Play
package name) on the bundle, the listing's `og:image` requested at
`=s512` (the largest Play serves; WebP or PNG by negotiation,
normalised to PNG on disk). antennapod `de.danoeh.antennapod`,
podcastaddict `com.bambuna.podcastaddict`, podkicker `ait.podka` (its
site url). 56 artworks in the facet; captions and menus say which
store.

## The store raster as a drift reference (tested 2026-09-19)

iOS 26 and iOS 27 do not render Liquid Glass alike, and neither is the
App Store's own render, so the question was what the vector measures
against the STORE's raster rather than one ictool build.
`audit-facet-drift.mjs --reference store` scores the flat against
apps/web/public/raster/<slug>.png (the fetched store artwork), writes
facet-drift.json's `store` map and leaves `central` alone; the site
shows it as a third chip ("store 3.42") and the Compare facet takes
`?ref=store` (a "vs glass / vs store" switch on the grid toolbar and
under the detail's compare hero) to diff against it. 54 pairs have a
store raster; 23 sit at the floor against it where 43 of the same 54
do against the ictool master.

**What the store reference measures, three things at once:**

1. *Marketing artwork that is not the shipped icon.* The largest gaps
   are different images: metacast 145.7 (the store shows the dark
   variant, red mark on a near-black plate), deezer 106 (the wordmark
   variant with "DEEZER" set under the heart), podurama 71 (the iOS
   store icon; the bundle is the Android adaptive icon, as the ledger
   already says), podcastguru 50 (the store shows the uncropped 108
   canvas where the bundle carries the iOS tile's 72.93 dp crop),
   netflix 30, playapod 26 (the developer's flat marketing icon, no
   glass), pocketcasts 55 (the store's glyph is drawn markedly larger
   than the shipped .icon's 734 px — Apple's store render frames the
   canvas differently). None of these is a defect in the vector.
2. *Apple's render of the same .icon.* For the vector bundles the store
   image agrees with the ictool master on plate and glyph colour to
   within a point and differs only at edges: castbox 3.57 (plate 0.5,
   edge 12.7), siriusxm 3.92 (plate 0.7, glyph 0.2, edge 13.9),
   globalplayer 3.42, hark 5.37, soundcloud 5.29, fountain 5.57 — a
   softer, slightly shifted edge and, on some, a different glyph
   scale (youtube 13.7 with edge 59.9, goodpods 16.9 with edge 47.1).
   That is the iOS-version question, measured: the colours are the
   same, the antialiasing and framing are Apple's own, and it puts a
   3–5 floor under every pair that no vector can pass.
3. *Google Play's framing.* podkicker 14.4 and podcastaddict 14.0 are
   the flat registered to the iOS/our framing against the Play
   listing's crop of the adaptive icon; antennapod, whose flat came
   from the adaptive icon, reads 1.01.

**Verdict.** As the ranking metric the store raster is a worse
instrument than the ictool master: it mixes artwork variants and the
store's framing into the number and floors at 3–5 on antialiasing. It
stays as a second figure and as a Compare reference, where it is useful
for exactly the first kind of finding — a bundle whose shipped icon is
not what the store shows. Not swapped in as `central`.

### netflix: the shipped Liquid Glass stack, decanted (2026-09-19)

The store-reference test put netflix at 30.5 against the App Store
artwork with the glass figure at 0.60 — because the bundle had been
BUILT from our flat (`flat-svg`) and never measured against the app.
Netflix 18.49.0 (`com.netflix.Netflix`, ipatool) ships a genuine
`IconImageStack` "AppIcon": three SVG layers — `top-layer.svg` (the
diagonal, fill `srgb:.898,.035,.078`), `Shadow Mid Layer 4.svg` (the
diagonal's shadow gradient), `bottom-layer.svg` (the stems, fill
`srgb:.698,.027,.063`), 220×400 natural at scale 1.76432 / 1.78568,
translation −1 / −0.5 pt — over an `automatic-gradient` display-p3
0.043 canvas, glass on the two colour layers, translucency 0 and shadow
0 on every group. Decanted with the recipe (decant host mode,
build-icon.py), rendered: against the store artwork 13.0 (the store
renders the near-black automatic-gradient canvas flat at 11,11,11 where
ictool lightens it to 20 → 10 per row — the renderer difference the
store test recorded), against our former master 27.3. Dark differs from
Default by 4.7 (the tinted fills), so hasDark is true. Installed as the
bundle (`source: decanted`; the EPS-built stack leaves).

**The flat** is those three layers verbatim at the bundle's placement
over the plate as ictool paints the canvas (per-row fit of the master:
20,20,20 at row 105 → 10,10,10 at 919, rms 0.2). No translucency or
shadow to carry (material-flat.mjs measure: T 0, shadow none). Against
the master **4.16** (the red N's bbox within 2–4 px of the render's, the
rest its specular edge), material-off 3.71, against the store 30.5 →
**13.7**. The badge keeps the brand's divided-N EPS mark, untouched.

### spreaker: the iOS icon measured into the Android layers (2026-09-19)

Spreaker 7.59.1's `Assets.car` holds no stack, and its 1024 `AppIcon`
is byte-identical to the fetched App Store artwork (central 0.00): the
store raster IS the shipped iOS icon. The bundle is the Android
adaptive-icon's two vector layers (2026-08-18); the store test read
10.0 against the iOS icon. Measured from it into the same two files:

- Plate (columns 24–96 and 928–1000, per row): white to row 512, then
  252,251,248 / 245,241,230 / 238,232,212 / 232,224,197 at rows 640 /
  768 / 896 / 1000 — 17 stops. Trap: the background layer's 448-unit
  square maps to the canvas as y_px = 4.0058·y − 385, bleeding 385 px
  past both edges; stops written at row/1024 landed 9.2 (the first
  pass); at (y_px + 385)/4.0058 they land.
- Glow: opacity toward #eb9a00 by radius, outside the star: 0.129 at
  128 px, 0.102 at 192, 0.069 at 256, 0.037 at 320, 0.004 at 384, 0 by
  400. The Android layer's radial ran to 688 px (171.73 units) with a
  linear 0.2 → 0 — right at 256 px, 0.088 too strong at 384. Now r
  99.855 units (400 px) with the measured stops.
- Star: the iOS star is 737×814 px to the Android layer's 730×806 (IoU
  0.979) — scaled 1.0096/1.0099 about its centre; its gradient re-read
  per row of the eroded interior (231,161,24 at row 139 → 240,186,50 →
  252,188,8 at 512 → 234,158,5 → 222,139,4 at 884; the Android
  gradient read 245,200,63 at the top).

Flat reassembled from the two layers over the white canvas: against
the iOS icon **10.03 → 3.99** (117 px > 24, the star's edge); the
bundle's own render against it 3.73 (was 10.04); flat vs glass 0.92.
Source label stays `adaptive-icon` (the geometry is the Android
layers'; the colours are now the iOS icon's). Badge: the star's
gradient carried over, ink box unchanged.

### pocketcasts: the glyph sized to the iOS app (2026-09-19)

The bundle was decanted from Pocket Casts' native Mac app, which ships
outside the App Store; the maintainer wants the iOS app's sizing. Pocket
Casts 8.20 for iOS (`au.com.shiftyjelly.podcasts`, ipatool) ships no
stack — a flat 1024 `AppIcon`, byte-identical to the fetched App Store
artwork — with the official glyph **690 px** wide, centred (rows/cols
167–856), where the Mac decant draws it at 734. The layer placement in
`Assets/icon.svg`, `icon-dark.svg` and the flat moved from
`translate(4.5319 4.5319) scale(2.11730)` to `translate(5.2188 5.2188)
scale(1.99039)` (690/32 ÷ the glyph's 10.8333 box); the flat's white
bbox now reads 167–856 exactly. Against the store artwork **55.21 →
7.96**; against the glass master 1.17 (the bundle and the flat moved
together). Then, "iOS app all the way down" (same day): the glyph is flat white,
as the iOS icon paints it (the Mac layer's 235 → 255 ramp left with the
Mac sizing), and the dark variant is gone — `icon-dark.svg` deleted,
one `image-name` layer with the `{1, dark 1}` guard (without it the
white glyph would auto-tint to the untouched default canvas's blue in
Dark; the red plate is a layer and stays), `hasDark` false; the Dark
render is byte-identical to Default, which is what iOS shows for an
app without a dark icon. Against the store artwork **7.96 → 2.13**
(signed 0.0/0.0/0.0), against the glass master 1.12. The badge (the
brand's roundel) is untouched.

### audible: the plate from the iOS icon, the shadow from Liquid Glass (2026-09-19)

Three shadows measured around the chevron (luma darkening vs the plate,
by distance): ictool's, 5.8/255 at the edge holding to 20 px and gone
by 55, none above the top edge; the store artwork's baked one, 13 at
9 px below, and 18 → 3 ABOVE the top edge over 64 px — the older
icon's all-round drop shadow; and the flat's filter as the material
tool had fitted it (dy 32 σ 26 a .057 from a joint least squares that
undershot: 2.8–3.2 at the edge, half of ictool's). The vector wants the
Liquid Glass shadow, not the raster's, so the filter was refit directly
against ictool's ring profile by rendering variants: **σ 36 px, dy 24,
opacity .112**, rms 0.36 over 2–72 px (the flat now reads 6.4 → 0 where
ictool reads 5.8 → 0).

The plate we carried was the Android export's diagonal (`#FF8909 →
#FFB750`, from the adaptive-icon round). The iOS icon's plate, read
away from the chevron and its baked shadow (96 px dilation, inside rows
105–919, 47,215 samples), runs the same 45° diagonal (G slope 36.0/px
in x, 38.5 in y) with a wider ramp: **255,131,0 → 255,195,98**, rms
0/2.0/3.1 with a residual of ±3 by decile (a slight curve the two-stop
form does not carry). Written into `plate.svg` and the flat.

Against the glass master **3.79 → 3.10**; against the store artwork
18.27 → 17.81 — by design: the 17 is the store's baked shadow and the
plate's difference under it, which the vector is not meant to chase.
Badge (the official mark on its plate) untouched.

### Four plates against the iOS icon: yoto, podurama, iheartradio, globalplayer (2026-09-19)

Plates read away from each glyph in the store artwork (the shipped iOS
icon), our ictool master and the flat. Row bands hide a diagonal, so
each was also fitted as a plane in x and y.

**podurama.** Both are 45° diagonals (store 42°, ours 47° from
vertical) with the same kink: solid 239,43,122 to the diagonal's
midpoint, then a ramp — but the ramps differ: the store's ends at
≈244,80,98 (per-decile 239,45,120 → 243,68,105 at t .85), ours ran to
a display-p3 pink (252,55,100 at t .85). End stop moved to
`rgb(244,80,98)` in the flat and the bundle's layer; the P3 allowlist
entry left with it. Against the store 71.21 → 71.06 — the glyph is that
figure, as recorded; the plate is now right.

**iheartradio.** The 4×|store − vector| showed a diagonal band. The
store's plate is G = 0 everywhere, flat 198,0,43 over the top ~60%, then
darkening toward the bottom-right corner (6×6 cell means: 198 across the
top rows; bottom row 187 183 178 176 173 171; B 43 → 38 in step) — a
vignette, not a plane (plane rms 4.3). Ours was a vertical two-stop
canvas, 195 → 178 straight down. A bilinear plate layer (two vertical
gradients under a horizontal luminance mask) rendered through ictool
carried the mask correctly but hit the CoreSVG stop law: pure-red stops
came back with G 23–28. So the construct avoids colour stops: the
canvas is the store's flat 198,0,43 solid, and a light-only layer
`vignette.svg` carries a black radial gradient with stop-OPACITY only —
centre (1.0, 2.2) in canvas units, radius 1.75, opacity .628 at the
centre → 0 at the radius (grid fit on the store's darkening factor,
rms 1.07/255) — which multiplies R and B alike, as the store does.
ictool renders it with G 0–2. Plate rmse vs the store 5.50 → 3.25 on
the first fit; the wide-grid fit shipped. Against the store **4.29 →
2.81**, against the glass master 1.19 → 1.21.

**yoto.** The iOS plate is a gentler, non-monotonic vertical ramp than
ours: side columns per 32 rows read 254,101,70 at the top, 240,89,59 at
row 576, back up to 247,93,62 at 704, then 230,67,35 at 992, where the
two-stop canvas ran 252,97,66 → 233,70,37 and darkened too fast through
the middle (10–17 off in G/B over the lower half). A two-stop canvas
cannot carry the bump, so the plate is now a light-only layer
`plate.svg` with 30 stops from the side columns (rows 64–928 valid,
ends held), the flat's gradient the same stops. The raster also has a
dark dip at the bottom centre (218 vs 238 at the sides on row 880), the
face's baked shadow — not chased, as with audible. Against the store
3.74 → 3.31, against the glass master 1.48 → 1.45; the crop is mostly
the face, so the number moves less than the plate did.

**globalplayer.** Within 9 by row band and the same vignette shape;
the only gap is the top-left lobe, 15–20 brighter in the store over a
small region. Left as it is (store figure 3.42).

### The Yoto shadow, recreated (2026-09-19)

The iOS icon's dark band under the face (row 880: 218 at the centre
against 238 at the sides) is the developer's own drop shadow, baked
into the artwork. It was left out of the plate refit above; this
section puts it back, in the bundle and the flat, from measurement.

**Measured.** Store raster minus the side-column plate model, outside
the face: an offset copy of the face's OUTER silhouette (the eye and
smile holes show the plate at full brightness — 249,94,63 in the
smile against 246,92,61 on the plate beside it — so the shadow is
knocked out by the face, not seen through it), offset **−8 / +96 px**
at 1024, gaussian edge **σ 18 px**, plateau **12.1/255** in luma
(fit rms 2.08). Per channel the store darkens 21,9,8 where a black
multiply on that plate gives 23,8,5 — black it is. The opacity is the
plateau over the plate's luma under the band (121), **0.0996**; the
first build divided by 255 and came out at half strength.

**Bundle.** `Assets/shadow.svg`, a non-glass light-only layer between
the face and the plate: the face's outer subpath with its own
transform baked in, under a `<mask>` knockout of the same shape
(ictool honours it). ictool drops filters, and stroke shells cannot
soften the INSIDE of an edge (the fill is full right up to the
outline: 12.0 at 8 px inside the silhouette where the store reads
8.0), so the blur is **twelve copies of the silhouette scaled about
its centre** from +2.5σ to −2.5σ, opacities stacking to the gaussian
CDF (the face is round to 1.3%, so the scale is an offset). Edge
profile below the face per 8 px, store `11.3 10.3 8.0 6.3 5.0 3.7`
against ictool `11.0 9.0 7.3 6.3 3.7 3.3`.

**Flat.** One `feGaussianBlur` filter (`yoto-baked-shadow`, σ .5625,
dx −.25, dy 3, flood .0996) on the outer face path, under the same
knockout mask. A shell stack was tried first and Chrome over-darkened
it by half: each faint layer rounds up on composite (a 0.0178 shell
reads 6/255 over white, not 4.5; the six layers summed to 31 against
25.4 expected) while librsvg rounds down — a filter composites once.
The diagnosis' filter cause now also ignores `-baked-` filters.

**Numbers.** Shadow field rmse against the store outside the face, no
shadow 5.81 → ictool **1.31**, flat **1.18**, flat vs ictool 0.60.
Against the store artwork **3.31 → 1.28** (signed +0.4/0.0/−0.1);
against the glass master 1.45 → 1.56 (the two blurs differ by 0.6 in
the band). The face itself is unchanged.

### The JioSaavn halo, recreated (2026-09-19)

The bundle carried the halo as a native `layer-color` shadow at
opacity 4 on the glass glyph group — ictool draws that as a dark drop
shadow below the disc, which is not what the App Store artwork has,
and the flat had nothing. Both facets now carry the halo the Yoto way:
measured from the store, built without filters in the bundle.

**Measured.** Store minus its canvas (38,41,52) outside the disc,
40k pixels, fitted as two blurred offset copies of the disc with a
joint least squares on the amplitudes (blurred-disc profiles from a
real blur, not the CDF — σ is a third of the radius, so curvature
counts): a **glow in the disc's own colour** (30,204,175) offset
**+60/+60 px** at 1024, σ 120, opacity **0.261**, over a **black
shadow** offset **−40/−50**, σ 60, opacity **0.382**. Field rms 8.49
→ **0.67**. By angle at 10 px out, store against model: bottom-right
−3/30/22 vs −2/29/21, top-left −12/−7/−11 vs −12/−6/−11. The glow is
the disc's hue exactly (least squares on the colour difference gives
α .18 with residual under 1.5), which is what `layer-color` means —
Apple's live compositor would draw this; ictool never will.

**Bundle.** `Assets/glow.svg`, a non-glass group under the glyph, in
both appearances: each lobe is one radial gradient in the lobe's
colour whose 49 stop-opacities sample the blurred-disc profile × α
(ictool honours opacity stops, as iheartradio's vignette showed).
The first build stacked fourteen concentric circles per lobe instead,
which is exact for a circle in principle but banded visibly on the
dark canvas — the steps sit ~37 px apart for the wide lobe, and each
is a whole opacity increment. The gradient renders smooth and scores
better (halo field 1.45 → 1.21). The glyph group's shadow is `none`;
the glyph stays glass. In Dark the black lobe vanishes into
the dark canvas and the teal glow remains, as the layer-color shadow
at 0.8 used to look.

**Flat.** Two shadow-only filters on a `<circle>` of the disc
(`jiosaavn-baked-shadow`, `jiosaavn-baked-glow`), under the artwork.

**Numbers.** Halo field rmse vs the store: ictool **1.21**, flat
**1.44**. Against the glass master **3.89 → 1.02** (material-off
0.81 → 1.02 — the two facets now agree with or without the material);
against the store **7.47 → 5.89**. What remains in the store sheet is
the glyph's outline and a thin ring at the disc rim, neither of them
the halo — and not a tracing gap either: the four paths in the glyph,
the flat and the badge are byte-identical to the logo on jiosaavn.com
(`flatSource: official`, recorded now). The store's white reads
389×407 px at 1024 against our 386×406, centroids 1 px apart, so the
outline is the store's own edge rendering of the same vector. 5.89
is that figure's floor.

### pocketcasts: the developer's own dark variant (2026-09-19)

"Missing dark" was right to list pocketcasts after all. The premise
behind dropping the variant ("what iOS shows for an app without a
dark icon" is the light icon) was wrong: since iOS 18 beta 3 the
system generates a dark icon for such apps — background darkened,
glyph re-tinted with the plate colour, or a plain dimming when the
two cannot be separated — so a red-plate icon is never shown
unchanged in Dark. For pocketcasts that automatic treatment is what
ictool produces with the plate as the canvas fill and the glyph free
to tint (red mark on the default dark gradient, rendered as a
control). Maintainer's call: adopt the developer's OWN dark icon
instead. Pocket Casts 8.20 for iOS ships it as the in-app alternate
`AppIcon-Dark` (a plain catalog image, 324 px, pulled with a
`CUICatalog imageWithName:` variant of flat-icon-extract): the same
white glyph at the same size (218/324 = .673 against the light icon's
690/1024 = .674) on a solid **22,23,24** plate (98.5% of plate pixels,
the rest antialiasing). The Mac app's dark variant is the same idea on
#000000; the iOS one is the reference here.

`Assets/icon-dark.svg` is the light layer with the plate at #161718,
wired as `image-name-specializations` — REPLACING `image-name`, not
beside it: with both keys present ictool reads the plain one and the
Dark rendition came out byte-identical to Default (build-assets duly
kept `hasDark` false). Rendered: plate 22,23,24, glyph 254–255,
`hasDark` true from build-assets; the dark-status audit lists 8
native, 0 missing. A "shipped" status that would have excused the
identical renditions was written and reverted the same hour, on the
evidence above.
### antennapod: the official shadow without a filter, and a nested-opacity law (2026-09-19)

The 5.77 was ictool's filter kernel (dilated 0.5 units, σ + 8 px,
edge-clamped — "ictool's shadow kernel", 2026-09-14) rendering the
official `feGaussianBlur` drop shadow differently from every browser;
the flat, which keeps the filter, scores 1.01 against the Play Store
raster, so the flat was right and the bundle wrong. The bundle's
shadow is now filter-free, the Yoto method generalised to an
arbitrary shape: **24 offset copies of the mark** from +2.5σ to −2.5σ
(σ 1.5 / dy .748 in the mark's units = 22.6 / 11.3 px), outward
offsets as the mark plus a round-joined stroke of width 2e (exact
dilation), inward offsets as the mark under a mask of its own white
fill with a black stroke of width 2|e| (exact erosion; the two shapes
do not overlap — 0 shared pixels — so per-path strokes erode the union
correctly), opacities stacking to .35 × the gaussian CDF. Distance
from the edge stands in for the true convolution, which differs at
corners: librsvg renders the construct within 3.4 RMSE of the real
filter over the band. Against the glass master **5.77 → 1.89**
(12 layers gave 2.12; the step between layers was visible as 10 px
terraces in the band profile), diagnosis floor; the store figure is
untouched at 1.01. Band profile below the ring, flat vs master, now
within 1–2/255 at every 8 px sample. The flat's filter id is
`antennapod-baked-shadow` so the diagnosis' filter cause — renderer
disagreement over a filter — no longer fires on a bundle that has
none.

**ictool applies a group's opacity twice when children carry their
own.** The first build nested the twelve `<g opacity>` layers under a
`<g opacity=".35">` and came out at about half strength (5.77 → 6.95,
band +7/+13 in G/B). Probes (a black square over the blue canvas,
sRGB-converted): a single `<g opacity=".5">` renders exactly .5; but
`<g opacity=".35"><g opacity=".5">` renders **.061**, not .175 — and
two stacked .5 children under .35 render .065 outside and **.113**
inside, which is 1 − (1 − .175)² = .319, times .35 again. So the
outer opacity is multiplied into each opacity-bearing child AND
applied to the composite. Strokes are honoured exactly (root units,
under a transform, stroke-only, inside a mask), evenodd holes are
respected, and adjacent stroked paths union correctly — none of those
were the cause. Rule: never nest opacity groups in a bundle layer;
fold the outer factor into the children's targets. Yoto's copies use
`fill-opacity` on paths and jiosaavn's lobes are gradients, which is
why neither tripped it.

### gpodder and castro off the raster lens: filter-free blurs, generalised (2026-09-19)

Both bundles were rasters only because the official flats carry
`feGaussianBlur` filters ictool renders with its own kernel. With the
antennapod construct in hand (`pipeline/shadow-stack.mjs`), both are
vector bundles again — and the work turned up two more rules.

**gpodder.** The official SVG verbatim as the layer, minus its white
canvas (the bundle fill, dark-pinned), with the mascot's shadow (black
at .5, σ .554 units = 17.7 px, no offset) as 24 offset copies stacking
to the CDF. Glass **0.75 → 1.30** (the raster was a Chrome render of
the same flat; the rise is CoreSVG's edge antialiasing, as the
official-svg attempt measured on 2026-08-18 — that attempt's 3.95
was the filter), diagnosis floor, `hasDark` true as before; the dark
rendition's rings over the gray pin read within 2/255 of the raster's.
Source `flat-svg`.

**castro.** The flat is the App Store artwork's own vector (Figma
export: a `#A9FF9B` glow at .4 under σ 3.077, and three drop shadows
on the white mark — dy 1.508 σ .878 at .149, dy 5.065 σ 2.948 at
.221, dy 22.677 σ 13.2 at .37). Two findings before it worked:

1. **Chrome does not render the declared third lobe.** Headless
   renders of the flat with one lobe at a time, fitted as a blurred
   offset silhouette: lobes 1 and 2 come out as declared (dy 1.50 σ
   1.00 at .151; dy 5.06 σ 3.25 at .222), but the third comes out at
   **dy 17.5 σ 13.44 at .219** — three quarters of the offset and 60%
   of the opacity — and the developer's own 1024 export agrees with
   Chrome (G 138 below the mark against 137), while librsvg and
   ictool both honour the declaration (121 / 115). Chrome is the
   reference rasteriser, so the bundle is built on what Chrome draws.
2. **The distance stack is wrong for blurs wider than the feature.**
   Under a true blur a band of width w reaches only 2Φ(w/2σ) − 1 at
   its centre; the stack, which models a single edge, paints full
   amplitude — so the σ-13 lobe (430 px on a 5-unit ring) came out at
   18/255 rms against the true blur, and the glow and the mid lobe at
   8 and 5. Two fixes: the stack's target is now the exact 1-D band
   profile Φ(d/σ) − Φ((d − w)/σ) with w = 2 × the path's max inscribed
   distance (chamfer distance transform: ring 5.23 units, dot 6.40),
   built per path so each carries its own w — glow 8.07 → 5.78, mid
   lobe 5.39 → 3.54; and where even that loses, the lobe is instead
   **one radial gradient sampling the true blur's angular-mean
   profile** about the offset centroid (the jiosaavn construct), which
   fits the wide lobe at **0.74** (max 2.8). The build measures both
   for every lobe against a real blur of the silhouette and keeps the
   better (`light.svg`: glow and lobes 1–2 stacks, lobe 3 radial).

Dark is the shipped catalog dark, measured: the mark under a vertical
gradient 23,234,150 → 11,126,111 (fit rms 0.44), no glow, and the
same three lobes at **.150/.230/.255 in 56,56,56** (alpha rms 0.78
against the raster's field, 28.1 without). The Dark rendition against
the shipped dark composited over ictool's own Dark canvas: **2.32**,
mean 0.3/0.5/1.0. (Composited over the linear 0.192 → 0.078 pin
formula it reads 5.8 with a −3.5 mean — ictool renders that pin
darker, 31 → 16 down the centre, as the P3 trap entry already
recorded; measure against ictool's canvas, not the formula.)

Glass **1.57 → 2.10**, store 1.71 unchanged, diagnosis floor. The
flat's filter ids are `castro-baked-glow` / `castro-baked-shadow`. Both
rises (gpodder +0.55, castro +0.53) are the edge-AA and corner cost of
a vector against a Chrome raster of the same art — a measurable loss
under the 2026-09-18 rule, accepted here for the vectorisation.
Source `flat-svg-split`. Raster elements 12 → **10** (queue and
tunestr remain, both inner-shadow filters).

### netflix: the diagonal's shadow, and ictool's mask law (2026-09-19)

The flat drew the diagonal's shadow three times too strong. Across
the diagonal's edges on the stems (row 512, R): the App Store render
dips 185 → 168, the ictool master 178 → 163, the flat 178 → 136. The
shipped `Shadow Mid Layer 4.svg` is a rotated rect under a gradient
whose stop-opacities run 0 → .09 → 1 → 1 → .09 → 0, masked to the
stems by a `mask-type:alpha` mask whose paths are painted the stems'
own `#B20710`. Browsers honour the alpha mask (full strength);
**ictool ignores `mask-type:alpha` — as a style and as an attribute —
and reads every mask as luminance**, and its luminance of `#B20710`
is **0.353** (probe: a black square under that mask over white reads
165, the same under a plain luminance mask, 0 under a white alpha
mask). The attenuation the flat needed, fitted against the master
over 37k shadowed stem pixels, is **k = 0.353** — the same number —
and Apple's own compositor evidently agrees, since the store render
carries the weak shadow too (k .21 against the store, whose glass
lifts the stems 6). The value is neither Rec.709 (.173) nor Rec.601
(.232) encoded luminance; it is close to linear-light luminance
re-encoded (.097 → .34).

The flat's gradient now carries the shipped stop-opacities × 0.353
(the bundle is the decanted stack and renders as shipped; only the
flat changes). Row 512 flat vs master: 163/162 at both diagonal
edges. Against the glass master **4.16 → 2.45**, material-off 3.71 →
**0.89**, against the store 13.65 → 12.69 (what remains there is the
store's flat 11,11,11 canvas against ictool's 20 → 10 ramp, and its
glass). Rule for flats built from decanted layers: any mask painted
in a colour is a luminance mask under ictool, whatever it declares —
scale the masked content by ictool's luminance of that colour, or
repaint the mask white.

### youtube: the clip that cut the plate, and ictool's clipPath law (2026-09-19)

The master's red plate rendered 752 px wide where the App Store icon's
is 782 (both 546–550 tall); the flat rendered 782 in Chrome and
librsvg alike. The layer scales the official artwork by 1.03989 about
the centre — the fit that matched the store — under the artwork's own
`clipPath` (its 4.25–27.75 viewport box). **ictool reads clipPath
coordinates in root viewBox units regardless of the ancestor
transform**, as it does filter primitives (2026-09-14): 4.25–27.75
root units is 136–888 px, exactly the master's red extent. The clip
did no work in browsers (nothing in the artwork leaves its box), so it
is gone from both the layer and the flat; the master's plate now reads
x 121–902, the store's exactly. The red is the store's to the unit
(255,0,51). The glass figure stays 0.73 (the snapshot had been taken
with both facets in step); against the store 13.62, which the sheet
shows is the plate's 4 px of height and the triangle's 5 px of width —
the store renders a slightly different cut of the same mark.

### icatcher: specular on (2026-09-19)

Maintainer's call: the store icon is glossy skeuomorphism, and the
bundle's glass group had `specular: false`. Switched on. The master
now carries the highlights along the arcs; against the flat, which the
material tool built without them (it measures translucency and shadow,
not specular), the glass figure rises **2.56 → 5.26**; the store figure
is the flat's and stays 14.68. Material-off is not measured for a
materialised flat.

### goodpods: the glyph's position, confirmed (2026-09-19)

Asked to confirm the placement against the App Store icon. Dark-ink
bounding boxes at 1024: store x 103–937, y 220–764 (835×545,
centroid 496.4, 496.0); master x 103–937, y 216–768 (835×553,
centroid 495.6, 496.6). Same width to the pixel, centroid within 1 px;
the height differs by 8 px (1.5%). Registering our ink mask to the
store's by scale and offset agrees: sx 1.001, sy 0.984, offsets
±0.5 px. So the position is right; what the 17.05 store figure
carries is the drawing itself — the store's ink reads 34 (≈#222)
where the official badge SVG paints #333, its lines are drawn
slightly differently (our ink covers 158k px to its 95k at the same
threshold, with run widths within 2 px on the rows sampled), and the
1.6% vertical squeeze. Nothing changed: the flat is the official
vector, and a non-uniform scale on it would be a guess.

### Stale masters after an abandoned experiment (2026-09-21)

Reviewing the `drift: geometry` lens, `--only anytimeplayer` read
**23.92** where the snapshot says 19.19. The flat had not changed
(its Chrome raster hashed to the morning's file); the MASTER had:
`packages/refraction/assets/{anytimeplayer,pandora,podcastparrot,
snipd}.png` were renders from the 2026-09-19 13:30–13:43 vector-swap
trial (the bundles rebuilt from our flats under the loss bar, then
reverted by path — `git checkout` restores the bundle, not the
gitignored render). anytimeplayer's stale master matched the trial's
flat at 1.85 RMSE (1024) and the store raster at 18.15; pandora,
podcastparrot and snipd differed from their fresh renders by 6.7 /
17.3 / 7.1. Re-rendered all four with `build-assets --only`; the
audit reads 19.19 / 5.18 / 13.87 / 5.43 again, the snapshot's figures
to the hundredth, and `sync-web-assets` refreshed the site's copies.
Trap: after reverting a bundle experiment, re-render its master (and
re-sync) before trusting any audit figure or Compare view for it — the
audit reads the master straight from `assets/`, uncached.

The lens itself, reviewed against the fresh sheets: anytimeplayer is
a hairline on every edge of a high-contrast, edge-dense mark (the
d3485868 scratch `geo/anytime-model.mjs` primitive model reached
~12.5 against the store art, its residual the letter bowls, not
recorded here — a `downcast-flat`-style generator would be the
finish); podverse is the headphone outline everywhere (redraw, no
official vector; ledger 2026-09-18); podcastparrot is the painterly
PNG's shading, filed `geometry` only because 71% of the energy sits at
the vector's edges — accept; snipd is the top lobe's diagonal highlight
and the plate's −1.7 uniform offset; pandora the compressed gradient
mesh's texture. Nothing changed but the renders.

**Re-supplied sources, matched (2026-09-21).** `~/Downloads/podcastparrot.svg`
is byte-identical (md5 19b0b084…) to `pipeline/podcastparrot-flat/supplied.svg`
— the hand-drawn parrot of the 2026-09-17 entry, confirmed by the maintainer
as not the developer's; the refit flat and `flatSource: drawn` stand. The
Pandora brand kit's `Pandora_App_Icon_RBG.eps` is the file the 2026-09-14
flat was converted from (icon.svg's header cites it). Nothing changed.

### anytimeplayer: the mark measured as primitives (2026-09-21)

The 19.19 was the ledger's "raster-recreation floor" (2026-09-14) only
because the flat was still the repo's Material-style paths registered
by a similarity transform: the ring, triangle and letters are each a
different cut. Rebuilt as a generator, `pipeline/anytimeplayer-flat/
gen.mjs`, the downcast way — every constant a measurement of the
master (ictool's render of the App Store artwork the bundle carries,
1024) at the 0.5-coverage level of its green channel, pixel i
covering [i, i+1):

- **ring**: rays every 1.5° from the centre, last two crossings,
  least-squares circles — centre (511.18, 511.35), r 385.55 / 440.14,
  rms 1.16 (the raster's ~3 px edge ramp, not a shape error).
- **triangle**: the hull of three equal corner circles — (344.19,
  212.51), (851.35, 514.78), (343.79, 817.49), r 27.44 / 27.36 / 26.94
  at rms 0.14 / 0.09 / 0.11, shipped as their mean 27.25. The corner
  centres put the triangle's axis at y 515.0 where the ring's is
  511.35 — the mark sits 3.6 px low in its ring, and the left edge
  (TLS on 294 row crossings, rms 0.00) is x 316.82, exactly r inside
  the corner centres. The upper edge fits a line at 30.81° (rms 0.10),
  the corner-centre chord at 30.80°.
- **letters**: the counters are axis-aligned ellipses, not circles —
  a (415.5, 510.09) 77.82 × 81.65, p (676.37, 514.98) 77.73 × 81.68,
  rms 0.27 / 0.28 (a circle fits at 1.03). The bowls' outer contours
  are neither: about each counter centre the radius runs ~120 px over
  the top and inner side, drops to 113.7 toward the stem notch and
  reaches 123 opposite it, and the p's outer side is a flatter r 133
  (the a's is behind the triangle's left edge; it borrows the p's,
  mirrored). Each bowl is a chain of five narrow-window circle fits
  (rms 0.06–0.25 each; the windows and constants are in `M`), joined at
  circle–circle intersections, and each letter is ONE outline: bowl
  chain → stem (a: 490.56–534.47 with a semicircular cap, lowest point
  629.31; p: 557.02–601.58, descender invisible below the triangle and
  stopped at 760, inside the ring) → back to the notch where the bottom
  arc meets the stem edge (a: (490.56, 591.5); p: (601.58, 595.8) —
  both sharp, the rows through them follow the bottom arc to 0.5 px).
  The counters are painted white LAST: on the master they overhang the
  stems by ~3 px (the a's counter reaches x 493.3 past the stem's 490.56
  edge; the p's 598.6 past 601.58), so they are not holes the stem cuts.
- **construction**: plate, the ring as an evenodd annulus, the white
  triangle, the two letters in the plate's #F90 painted over it, the
  counters in white over those. Letters outside the triangle vanish
  into the plate, which is what the master shows (the a's bowl is
  flush with the left edge, the descender ends in orange).

Two traps recorded. A closed path of two 180° arcs is ambiguous, and
Chrome and librsvg both resolved the ring's and the bowls' halves
wrongly enough to score 17.85 — every circle and ellipse is four
quarter arcs now (8.22 with nothing else changed). And the stale-master
trap above: the first measurements in this session were taken on the
abandoned experiment's render and had to be thrown away.

Scored refinement (`R` in the generator): a bounded coordinate descent
on every constant, ±1 px, steps 0.5 → 0.05, junction angles and the
descender bottom held, librsvg scoring (within 0.03 of Chrome here):
**5.38 → 4.00**. Nothing moved more than 0.5 px except the two
constants that were never measurements: the a's borrowed outer side
(+1.0 r, at the bound) and the p's bottom arc radius (+1.0, its window
ends at the notch). The prior session's circle-and-fillet model
(scratch `geo/anytime-model.mjs`, 2026-09-19) scored 9.21 under the
audit metric; its own 12.5 was a different scorer.

Audit: **19.19 → 4.01** against the glass master, **19.18 → 4.02**
against the store raster (Chrome; 0% of crop pixels over 40, mean
channel +0.0/+0.1/+0.0). Of the 1024-px pixels over 24, 91% lie within
2 px of a flat edge — the raster's ramp, the floor. Diagnosis `floor`
(was `geometry`); `flatSource: drawn` like downcast and listennotes.
Badge regenerated from the same paths under the superellipse.
validate ✓ 76/76, icons tests 285 ✓. Sheet: scratch
`ap/anytimeplayer-review.png` (old flat | new | master | 4× diff |
badge | 32 px). Not done: swapping the bundle's `glyph.png` for this
vector under the loss bar — the geometry lens was the brief; the
fountain precedent says the rim clause will pass and the central
clause will not, and that is a maintainer call.

### podverse: the headphones measured as primitives (2026-09-22)

The 13.13 was the traced flat against the App Store raster: "headphone
outline differs everywhere — a redraw" (2026-09-18), with no official
vector to be had (that entry: the Play download refused, podverse-rn
and podverse-ios ship PNG icons, the web wordmarks are a related
drawing at IoU 0.98 that scores 13.83 at best). Rebuilt as a
generator, `pipeline/podverse-flat/gen.mjs`, every constant a
measurement of the master (ictool's render of the store artwork the
bundle carries, 1024) at the 0.5-coverage level of its blue channel
(plate 0, mark 179), pixel i covering [i, i+1):

- **headband**: an annulus, centre (512, 510.4), r 248.55 / 305.15,
  least-squares circles on rays every 1° over 195–345°, rms 0.08 both
  — the cleanest primitive in the catalogue. It runs unbroken from
  the left housing's kink (139.3°) over the top to the right's; the
  sector is cut at 137° / 43°, 2° below each kink, where both ends
  hide inside the housings.
- **housings**: each is ONE ellipse — a general conic on 284 boundary
  points spanning the shoulder above the pad, the bulge below the kink
  and the bottom: (383.45, 692.19), semi-axes 105.29 × 124.18, the
  long axis 16.65° off vertical (parallel to the pad), rms 0.14 — cut
  by the slit line, whose chord is the housing's straight edge. Above
  the kink the annulus is outside the ellipse and the outer edge is the
  circle; below it the ellipse is outside and the edge is the bulge;
  the union makes the kink itself.
- **slit**: two parallel lines 18.99 px apart (TLS on 119 and 148 row
  crossings, rms 0.07 / 0.06, both at 74.23°) — the housing's edge and
  the pad's.
- **pads**: a rounded rectangle 58.1 wide between its two side lines
  (74.23° and 74.35°, rms 0.06 each — a 0.12° taper, kept), with four
  different corners: top-outer r 42.4 (rms 0.04), top-slit r 34.0
  (rms 0.04) — those two arcs meet each other, there is no flat top —
  bottom-outer r 29.1 (rms 0.11) tangent to a bottom end line 4.7° off
  perpendicular (rms 0.18 on 24 points), and a sharp bottom-slit
  corner (three boundary points; nothing to fit). One outline each.
- **symmetry**: the right cup re-measured in mirrored coordinates
  agrees with the left to a pixel and 0.15°, so the mark is built once
  and mirrored by an SVG transform about x = 16 — with the measured
  0.9 px by which the right cup sits closer to the centre (pad
  centroids 402.27 vs 620.84). The first pass mirrored the arcs by
  hand (x flipped, sweeps flipped, ellipse rotation negated) and Chrome
  drew the right housing as a crescent at 10.6; the transform is the
  trap-free way to mirror an elliptical arc.
- **colour**: `#0D7AB3`, the band's interior mean (12.5, 122.5, 179.2);
  the old flat's `#0C7BB3` was one of its two modes. Plate `#000` as
  declared.

Two more traps. The generator's first score was 28.7 because the
housing ellipse was painted whole with a stripe over the slit — the
ellipse's centre is on the PAD side of the slit, so the housing is the
smaller segment and the rest showed through; a clipped segment
(ellipse ∩ half-plane, the chord computed from the line–ellipse
intersection) is the shape. And a line–circle junction where the
circle crosses the line twice (the top-slit corner's r 34 circle cuts
the pad's edge 50 px apart) needs a hint on the right side of the
corner, or the chain runs backwards.

Scored refinement (`R`): ±1 px bounded descent on every constant,
angles and line directions held, **1.82 → 1.42**; the only constant
at its bound is the top-outer arc's centre (+1, its radius −0.45),
the shortest fit window of the corner set.

Audit: **13.13 → 1.46** against the glass master, **13.10 → 1.18**
against the store raster (Chrome; 0% of crop pixels over 40, mean
channel +0.5/+0.8/+0.8 glass, +0.0/+0.0/+0.0 store). Every 1024-px
pixel over 24 lies within 2 px of a flat edge. Diagnosis `floor` (was
`geometry`); `flatSource: drawn`. Badge from the same paths under the
superellipse (the old badge was a scaled copy of the trace).
validate ✓ 76/76, icons tests ✓. Sheet: scratch
`pv/podverse-review.png` (old | new | master | 4× diff | badge | 32 px).
Not done, as for anytimeplayer: the bundle keeps `glyph.png`; the loss
bar swap is the maintainer's call. The `drift: geometry` lens now
holds three pairs — podcastparrot's painterly PNG and the two floors
(snipd 5.43, pandora 5.18).

### castamatic: the crescents carry the material too (2026-09-22)

The 2026-09-19 materialisation stopped at the centre — "top/bottom
crescents are not glass layers: specular only" — and left 9.94. Asked
to look at the shadows. Ablations through ictool (`hideGroup-0/1`,
`hideGroupNoT-0/1`, `noShadowTop/Bottom/Center/Crescents`,
`noSpecular`, `noBlurMaterial`, all squashed P3→sRGB before reading;
the cached `full` render is P3-coded and reads 20/255 off the shipped
master until it is), region means inside each footprint, luma:

| region | master − flat | translucency | shadow | specular | blur-material |
| --- | ---: | ---: | ---: | ---: | ---: |
| top crescent | −8.7 | −9.1 | −2.5 | 0.3 | 0.1 |
| bottom crescent | −15.7 | −16.4 | −2.7 | 0.3 | 0.2 |
| centre | −2.6 | −10.9 | −4.1 | −0.1 | 0.0 |
| plate below | −2.3 | 0.0 | −1.9 | −0.3 | 0.0 |

**The crescents carry the translucency law**, glass or not: their
weight per row-decile reads 0.021 → 0.198 (top, rows 149–447) and
0.019 → 0.197 (bottom, rows 574–872), the same curve as the centre's
(0.016 → 0.199, T .3) — so "translucency does nothing on a non-glass
group" holds for podcastparrot's decanted PNG and not here; the
crescents are SVG layers in groups with `translucency .3`, and ictool
fades them toward the plate exactly as it fades the glass centre. That
is the teal in the diff (G and B lower where the white crescents take
the red), and nearly the whole figure. Specular is worth 0.3.

**The shadows, separated.** Per group, fractional darkening
(lum(no-shadow) − lum(full)) / lum(no-shadow) outside the group's own
silhouette, fitted to a·blur_σ(silhouette shifted dy) on a grid
(σ 4–40, dy 0–48): top **dy 40 σ 32 a .135**, bottom **dy 40 σ 32 a
.133** (rms 1.6/255 each), centre **dy 8 σ 40 a .065** (rms 1.2). The
crescents cast a drop shadow (edge 6.4 → plateau 8.1 at 16–28 px below,
gone by 64; 12.6 → 19.6 on the near-white centre, the same opacity on a
brighter backdrop); the centre's is a near-unoffset halo. A shared
(dy, σ) for the bundle — the 2026-09-19 rule — lands at 32/40 and
costs the centre 0.1 rms, so each group keeps its own. The earlier
joint fit's centre shadow (dy 40 σ 56 a .047) had absorbed the
crescents' offset; it is replaced. Opacities scored on a 3 × 3 grid
(crescents .11/.135/.16 × centre .05/.065/.08): the measured pair is
within 0.02 of the optimum; kept as measured.

**Applied by hand** (material-flat's `apply` refuses a materialised
flat): the bottom and top groups become `castamatic-material-2/3`,
each under a mask of its decile fade and preceded by a `<use>` of its
silhouette through its shadow filter, in the flat's paint order
(bottom before top; each shadow lands on everything beneath, as
ictool's does). Ablation of the candidate: translucency alone 6.42,
shadows alone 8.63, both **4.30** (Chrome; signed −0.2/+0.4/+0.3 from
−3.6/−6.6/−6.3).

Audit: **9.94 → 4.30** against the glass master, **8.98 → 7.13**
against the store raster (the store's own rendition differs from
ictool's material). Diagnosis `floor` (was `material`). Badge
untouched (a bare rendition without the material, as the rule says).
validate ✓ 76/76, icons tests 285 ✓. Sheet: scratch
`cm/castamatic-review.png` (old | old diff | master | new | new diff).
Left: the specular, and the shadow's shape — the real one is denser at
the edge than a gaussian of the silhouette (the 2026-09-19 note).

### disctopia: the D and the chevron, traced from primitives (2026-09-22)

A trace, taken after the five sources (icon-to-flat-svg, "Exhaust the
official sources first"): (1) iOS — the bundle is the App Store
artwork split, `glyph.png` only, no vector in the catalogue we hold;
(2) Android — `com.disctopia.android` via apkeep `-d google-play` with
the Aurora token and `--accept-tos`: "Downloading…" and no file, the
silent refusal the skill records for gated and delisted listings
(podverse failed the same way on 2026-09-18); (3) web —
disctopia.com serves `disctopia-full-logo.png` (1440 × 136) and no
inline SVG, no `.svg` favicon, no manifest icons; (4) press kit — none
linked, and a search for one finds nothing; (5) the developer — not
asked. Labelled `flatSource: drawn`. Generator
`pipeline/disctopia-flat/gen.mjs`, every constant a measurement of the
master (ictool's render of the store artwork, 1024) at the
0.5-coverage level of its brightest channel (plate 0, mark ≥ 150),
pixel i covering [i, i+1):

- **The D's two outlines are not conics.** Circle, ellipse and
  superellipse fits miss by 2.3–5.3 px rms; the outer shape is a stem
  and a bowl whose curvature keeps changing. In 30° windows about
  (470, 515) each outline is eight least-squares circles at rms
  0.09–0.24 (the top and bottom windows are near-straight, r 2160–3434;
  the bowl proper r 243–370), joined at their intersections, with the
  stem edges as lines: outer x 281.11 (TLS on 540 crossings, rms
  0.002), inner x 351.67. The outer chain meets the stem at y 207 and
  814, the inner at 272 and 751.5 — where the master's rows show the
  corners, so the stem corners carry no fillet.
- **The chevron** is four lines (rms 0.08–0.17): the arms' right edges
  at ±25.6° (c 165.85 / 768.006) and their left edges at ±25.7° (c
  233.03 / 701.231), 67.2 px apart — a stroke of one width whose arms
  end inside the stem, with a black notch between the stem's inner
  edge and the left edges. Fillets: the outer apex is SHARP (a 20-point
  circle fit read r 8.6 at rms 2.1, which was antialiasing — the 3×
  zoom settles it); the notch apex r 11.6 (rms 0.46); the notch's two
  stem corners r 13.9, derived — the sharp vertices sit at y 427.2 /
  609.0 and the notch opens at 437.5 / 598.5, and for a 64.4° corner a
  fillet's nearest point lies 0.742·r below the vertex.
- **The gradient** is one horizontal ramp over both shapes, read as
  per-column means of the mark's interior (3 px inside every edge):
  linear `#A2C1E5` (x 288) → `#A2CF64` (546), flat to 612, then an
  eased fall to `#1E7FA7` at the bowl's edge (793) carried as 17
  measured stops — not linear in sRGB (R drops 5, 13, 24, 34 per 15
  px), so no two-stop model holds.

Three construction traps. All four outlines in one evenodd path put
the chevron's arms (which run into the stem) over the stem and cut
holes there — 42.2; the D and the chevron are two paths. A fillet
routine that picks the offset-line intersection nearest a hint needs
the hint INSIDE the corner: the notch apex's hint on the wrong side
put a blob at the apex. And the arms' junctions with the stem are
sharp, as the rows show (the edge x advances 8.2 px per 4 rows to the
stem line with no curl).

Scored refinement (`R`): ±1 px on every constant, ±3 on the two
fillet radii, apex held sharp, angles, line directions and gradient
held: **5.54 → 1.78** (librsvg; Chrome 1.91). No arc centre moved more
than 0.85 px; the stem-corner fillet grew to 15.7, the notch apex
shrank to 10.8.

Audit: **1.91** against the glass master, **1.79** against the store
raster (Chrome; 0% of crop pixels over 40; 98% luma share — the
residual is the edge band of a bright mark on black, where a
one-pixel hairline costs twice what it costs on the orange pairs).
Diagnosis `floor`. Badge: the mark bare, replacing the 2026-09-14
raster crop, viewBox `8.46 5.86 16.64 20.28` (the mark's bbox + 2%) as
that crop was. `missing flat` 2 → 1 (airshow). validate ✓ 76/76, icons
tests 288 ✓ (the package gains the icon). Sheet: scratch
`dt/disctopia-review.png` (master | new | 4× diff | badge | 32 px).

### airshow: the balloon traced from primitives (2026-09-22)

The last platform without a flat. A trace, after the five sources: (1)
iOS — the IPA (`com.feedbin.Podcast` 4.0, ipatool, the account's free
license) ships a genuine `IconImageStack` — `AppIcon_Assets/balloon
image.png` at 1024 × 1379 over a named gradient, five named colours —
and its only `Vector` entries are the Feedbin logo PDF and two UI
glyphs; the balloon is a raster in the developer's own stack (which
also means the bundle could be DECANTED rather than split from the
store artwork — not done here, a separate job); (2) Android — none,
the app is iOS-only; (3) web — airshow.fm's `airshow.svg` is the
wordmark, its `balloon.png` a 314 × 423 raster, `icon-app.png` 128 px;
(4) press kit — none; (5) the developer (Feedbin) — not asked.
`flatSource: drawn`. Generator `pipeline/airshow-flat/gen.mjs`.

**What a flat can carry of a shaded 3-D illustration.** The master is
a rendered balloon: five gores lit from the upper right, a load ring,
two ropes and a hub, a torus rim, a bowl with a highlight. The trace
keeps the geometry and the local colour, and nothing of the shading:

- **envelope**: rays from (511.5, 400) on a warm-colour test (R − B >
  40 — a luma test swept in the glass rim light at the top, r 392 →
  the plate edge), ten 30° circle windows from 120° over the crown to
  60° at rms 0.12–1.1 (the crown windows are the rough ones: the
  gores meet in a point at (516.6, 108.8)), closed down to the load
  ring's centre line so the skirt is envelope, not plate (the first
  chord at y 654 left a 280 × 16 px hole: rows 660–700 read 74/255);
- **gores**: five, their four boundaries tracked row by row on the G/R
  ratio (yellow > 0.55; the highlight on the left red gore and the
  shadow on the lower yellows defeat a hue class) and fitted as
  circles — b1 (988.6, 463.2) r 589 rms 1.1, b2 (19.5, 466.1) r 604
  rms 0.9, b0 two arcs joined at y 300 — and one ellipse, b3 (350.5,
  424.6) 326.7 × 424.3 at 85.6°, rms 0.8. Painted as "everything right
  of boundary k" under the envelope clip, in order. The candidate's
  gore runs match the master's to a few px at every row;
- **colours**: each gore a vertical gradient of its 20-row-band means
  (every other band, 110–650), the lower assembly's from region means,
  the ring, rim, ropes and bowl each with the master's left-to-right
  lighting (ring 118,36,38 → 241,124,129; rim 163,77,80 → 243,130,138;
  the left rope in shadow 158,71,33 against the right's 225,150,94;
  the bowl's left side under a black ramp α .45);
- **lower assembly**: ring ellipse (511.5, 694) 141.5 × 24 with a
  dark-red hole; hub 505–518 × 720–742; ropes at 413 and 611 (warm
  columns 408–418 / 605–617); bowl ellipse (512, 821.4) 113.8 × 95
  drawn below y 780 (its top pokes past the rim otherwise and painted
  the hub region tan — rows 730–750 read 110); rim (511.5, 785)
  119.5 × 35; opening (511.5, 776) 86 × 20.

**Shading, tried and dropped.** The residual over the envelope is
lateral: each gore's luma relative to its band mean runs 0.66 → 1.45
across its width (light from the right), and the far-left gore is
0.57–0.64 of its colour. Two models were scored: per-gore lateral
overlays from those tenths (gain 0 / 0.5 / 1 / 1.5 → 25.73 / 25.51 /
27.26 / 30.69 — banded, and no better than none) and one radial
lit-sphere overlay over the envelope (162-point grid: best 25.63
against 25.73 without). Neither carries a per-gore cylinder shade,
so the flat stays flat, like podcastparrot's.

Audit: **18.84** against the glass master, **22.34** against the store
raster (Chrome; 11% / 17% of crop pixels over 40; residual by region at
1024 after the fixes: envelope rmse 19 = the shading, lower assembly
47 → the ring's and rim's shaded tori, edges 67, plate 27 before the
skirt fix). Refinement ±0.75 px: 19.82 → 18.84 with most constants at
the bound (a ±1.5 run reached 23.95 and moved everything to its limit
— the shading pulls on the geometry, and the bound is what keeps the
drawing measured). Diagnosis `geometry` — 74% of the residual energy
sits within 2 px of the flat's edges, which here are the gore
boundaries, where the master's shading is darkest; the classifier has
no shading verdict for a pair whose edges carry the shade. Badge: the
mark bare, the
plate stripped, viewBox `6.22 2.9 19.53 26.22` (bbox + 2%, as the
raster crop was). `missing flat` 1 → 0; the catalogue has a flat for
every platform. validate ✓ 76/76, icons tests 291 ✓. Sheet: scratch
`as/airshow-review.png` (master | new | 4× diff | badge | 32 px).

### QuiverAI vectorization: a tool, tried on the airshow balloon (2026-09-23)

`pipeline/vectorize-quiver.mjs` sends a platform's raster (the bundle's
split glyph by default, `--source master|store` otherwise, or any
`--image`) to QuiverAI's Image-to-SVG endpoint (`POST /v1/svgs/
vectorizations`, JSON with the image as base64, `attributes.viewBox` set
to the image's pixel box, `--model` / `--effort` / `--auto-crop` /
`--target-size` passed through) and saves each returned SVG with a
Chrome render, a source | render | 4× diff sheet and the audit's
central RMSE against the SOURCE (a split glyph scored against the
plated master reads the plate, 52 on the first try). The key is
`QUIVERAI_API_KEY` from the gitignored `.env` (Node's
`process.loadEnvFile`), sent as a Bearer header, never printed; 429 and
503 retry with `Retry-After`; errors print status, code, message and
request_id. `--models` lists the account's models (arrow-1, -1.1,
-1.1-max, -2, -2-telos; the last two also edit and animate). It writes
under /tmp/quiver-vectorize-work/<name>, nothing under platforms/.

**airshow, `arrow-2` at medium effort**: 29 s, 673 tokens in / 6,126
out (about $0.13 at the model's rates), one 9.1 KB SVG — 21 paths, 6
ellipses, 11 linear and 1 radial gradient, no scripts, images or
external references, ids `paint<n>_…` (prefixed `airshow-q-` when
plated). Central **15.18** against the glyph it was given; put on the
house plate at scale 1/32 it reads **15.42** against the glass master
where the primitive trace of 2026-09-22 reads 18.84 — and the sheet
(scratch `as/airshow-trace-vs-quiver.png`) shows the difference is the
shading: the gores' highlights and rim, the ropes' light side, the
bowl's specular. Not adopted: whether an API vectorization may ship as
a flat (it is a derived drawing, `flatSource: drawn` if anything) is a
maintainer decision the icon-to-flat-svg skill does not yet cover.

### airshow: the QuiverAI vector adopted; the method made official (2026-09-23)

Maintainer's call: API vectorization joins the skill as the second
sanctioned trace method (icon-to-flat-svg, "Vectorizing through
QuiverAI"), inside the trace rules — sources exhausted first,
`flatSource: drawn`, never `official`, a developer's own vector
replaces it — and airshow is the first flat shipped through it,
replacing yesterday's primitive trace.

**The passes**, all on the bundle's split `glyph.png` (1024, the
balloon on transparency), plated on the canvas as ictool paints it
(`#0C0715 → #261444`) at scale 1/32 and scored against the glass
master:

| model, effort | time | document | plated vs master |
| --- | ---: | --- | ---: |
| primitive trace (2026-09-22) | — | 7.8 KB, 5 gore gradients | 18.84 |
| arrow-2, low | 25 s | 8.5 KB, 19 paths, 6 ellipses, 10 gradients | 16.27 |
| arrow-2, medium | 29 s | 9.1 KB, 21 paths, 6 ellipses, 12 gradients | 15.42 |
| arrow-2-telos, high | 176 s | 20.1 KB, 52 paths, 8 ellipses, 36 gradients, 10 `use`, 5 clipPaths, 2 blur filters | **14.85** |
| arrow-2-telos, xhigh | — | dropped at 341 s, three tries | — |

Telos draws a background of its own (`dark-purple-background`, two
gradients — scored 54 against the transparent source until dropped),
nests a second `<svg>`, names its groups (`striped-balloon-envelope`,
`suspension-supports`, `basket-front-rim`) and reuses its shapes
through `use` + clipPath; the two filters are soft blurs (σ 4 and
3.5) on the basket's shadow and light. `--adopt` strips the
background by id, unwraps the nesting, prefixes the 57 ids
`airshow-q-`, and writes the provenance header. What the API carries
that the primitives could not is exactly the shading: the gores'
highlights and rim light, the ropes' lit side, the bowl's specular
(sheet: scratch `as/airshow-trace-vs-quiver.png`).

**The connection.** The endpoint sends no bytes until the document is
complete — the low-effort run's 200 SSE frames all arrived at 25 s —
and something in front of it closes an idle connection at about 340 s
(3 tries: plain fetch, node:https, streamed). Node's fetch gives up on
headers at 300 s on its own (`UND_ERR_HEADERS_TIMEOUT`), so the tool
went to node:https with a 30-minute timeout; that only moved the
failure to the server's limit. `high` completes at 176 s; `xhigh` is
recorded as not reachable for a 1024 glyph until the API streams
during reasoning. The first two xhigh attempts may have been billed
server-side; the platform's usage log will say.

Audit: **18.84 → 14.85** against the glass master, **22.34 → 18.38**
against the store raster (Chrome; 6% / 8% of crop pixels over 40,
signed −2.8/−4.7/−3.1 — the vector runs a touch darker than the
render). Diagnosis `geometry` (edge share). Badge: the mark bare at
the same box as the trace's. `flatSource` stays `drawn`. validate ✓
76/76, icons tests 291 ✓. The primitive generator
`pipeline/airshow-flat/gen.mjs` stays in the repo as the measured
record of the artwork's geometry and as the fallback if the API
route is ever withdrawn.

### podcastparrot: the QuiverAI vector replaces the hand-drawn refit (2026-09-23)

The second flat through the method. Input: the decanted layer
`parrot.png` (1024, the bird on transparency, running off the left and
bottom edges), plated on the declared canvas (`gray 1.0 → 0.925`,
`#FFFFFF → #ECECEC`) at scale 1/32:

| model, effort | time | document | plated vs master |
| --- | ---: | --- | ---: |
| hand-drawn, refit (2026-09-17) | — | 25 elements, three overlays | 13.87 |
| arrow-2, medium | 26 s, 673 in / 4,658 out | 6.7 KB, 12 paths, 2 circles, 8 gradients | **9.12** |
| arrow-2-telos, high | 150 s | 11.3 KB, 26 paths, 4 `use`, 2 clipPaths, 1 blur, its own black background | 12.13 |

Telos lost to the fast model here — its render read 92.76 until a
trap was found and fixed: the telos documents reference their shapes
with `xlink:href`, the plated root declares no xlink namespace, and
Chrome draws NOTHING for the whole document when it meets the prefix
(a fully transparent render is the symptom). The tool and the skill
now rewrite `xlink:href` to `href` before plating. With that, telos
reads 12.13 — the model's shading is heavier than the master's — and
medium ships. Audit: **13.87 → 9.12** against the glass master,
**13.98 → 9.25** against the store raster (Chrome; 2% of crop pixels
over 40; signed +1.7/+1.8/−2.8); diagnosis stays `material` (the
specular group) with the `geometry` cause gone. Badge plated, as the
bird is cut by the canvas edge. `flatSource` stays `drawn`. The
2026-09-17 refit toolchain (`pipeline/podcastparrot-flat/`) stays as
the record of the supplied drawing and its measurement.

### airshow: the bundle decanted, the flat re-vectorized from its layer (2026-09-23)

**The bundle.** The IPA's `AppIcon` is a genuine stack (ledger, the
2026-09-22 trace entry), so it was decanted (decant host mode,
`~/Developer/decant`, the natural-size scaling fix): one group, one
layer — `balloon.png` 1024 × 1379 at `position.scale .588`,
`translation-in-points [0, −0.5]`, no glass, specular off, shadow
none, translucency enabled at 0 — on a declared display-p3 canvas
(0.043,0.027,0.078 → 0.137,0.078,0.251) with the standard gray dark
pin. Its ictool render matches the store raster at **1.05** (1024
central, 0% over 40) where the appstore-artwork split it replaces
matched it at 14.09: the split had drawn the balloon larger than the
store does (glyph.png at scale 1 against the layer's .588 of a taller
asset). Source `appstore-artwork-split → decanted`; `hasDark` stays
(the dark canvas is declared); both masters re-rendered; `glyph.png`
gone. The old bundle is in the session scratch (`as/old-bundle/`).

**The flat, again.** Against the new master the glyph-based telos flat
of this morning reads 18.53 — it had been fit to the mis-scaled
bundle — so the layer itself was vectorized (`--image …/balloon.png`,
1024 × 1379): arrow-2 medium drew it at 0.74 of its frame (the tool's
"vs the source" figure is meaningless for a non-square input, which
its 1024 × 1024 render squashes — the plated figure is the one that
counts), telos high at 0.999. Placement by the layer law
(`--transform "6.5922 3.3141 0.018375"` = the .588 scale and the
−0.5 pt translation in 32 units) then `--fit-bbox "211 109 812 916"`
(the balloon's box on the master) — a similarity the tool solves from
the document's rendered box, reporting scale ×0.9992 and a 0.17%
aspect error for telos:

| candidate | plated vs the decanted master |
| --- | ---: |
| glyph-based telos flat (adopted this morning) | 18.53 |
| balloon layer, arrow-2 medium, registered (×1.3459) | 18.36 |
| balloon layer, arrow-2-telos high, registered (×0.9992) | **15.99** |

Audit: **15.99** against the glass master, **16.07** against the store
raster (Chrome; 10% of crop pixels over 40; signed −3.5/−7.5/−4.1 —
telos shades darker than the render); the store figure falls from
22.34 → 18.38 → 16.07 across the day as first the flat and then the
bundle moved toward the store's own rendition. Diagnosis `colour` —
the glyph reads −7.5 green against the master, telos's shading — with
no structural cause. Bare badge at the same box. The `.events` log of the streamed run is
in /tmp/quiver-vectorize-work/airshow-balloon/.

## Three platforms added 2026-09-19, committed 2026-09-23

Radio Thmanyah, Wavlake and Xiaoyuzhou arrived in the working tree on
2026-09-19 (meta.json `added`), built by a session that wrote no ledger
entry; they are committed here on the maintainer's instruction with
what the repo itself can verify, and their provenance narrative is
owed by their author.

| slug | bundle source | flatSource | assets | glass | central (glass) | store | material off |
| --- | --- | --- | --- | --- | ---: | ---: | ---: |
| radiothmanyah (App Store 1641282078) | appstore-artwork-split | official | glyph.png + glyph-dark.png | 0/1 | 11.34 | 11.33 | — |
| wavlake (6463653431) | flat-svg-split | official | icon.svg (the flat as the layer) | 0/1 | 0.70 | 2.71 | — |
| xiaoyuzhou (1488894313) | decanted | official | bg, line1, line2, theme, tints: 11 layers, 5 glass, specular | 5/11+s | 12.66 | 26.90 | 1.12 |

Each has icon.svg, badge.svg and a dark rendition; validate ✓ 76/76,
icons tests 291 ✓ with them in. Masters rendered 2026-09-19 15:20.
Diagnosis rows added to the snapshot (radiothmanyah `geometry`,
wavlake `floor`, xiaoyuzhou `material` — its 12.66 is the five glass
layers, 1.12 with the material off, so its flat could take the
material-flat treatment of 2026-09-19). The OP3 popularity data was
refreshed the same day (`fetched` 2026-08-18 → 2026-09-19) and is
committed alongside.

### airshow: graded to the master; the `colour` lens cleared (2026-09-23)

The adopted vector sat in `drift: colour` with the glyph reading
−2.7/−10.4/−6.8 against the master. Where the offset comes from,
measured over ~300k matched interior pixels (both warm, 3 px from
any edge): the layer placed by the law against the master **0.99**
(signed −0.1/0.0/0.1 — ictool renders the layer faithfully, and the
master is the store raster within 0.92), the flat against the placed
layer **17.61** (signed −3.7/−10.8/−6.2). So the vector is brighter
and greener than the raster it was drawn from — the model's own
reading of the colours, not a profile (none of the layer PNGs carry
one, and forcing the P3→sRGB transform on the flat makes it 21.55).

The pandora remedy (2026-09-14): an affine RGB map, master ≈ T·[R G
B 1], fitted by least squares over the interior and applied to every
colour in the document. `vectorize-quiver.mjs --adopt --grade` now
does it — the map from the document's own alpha (3 px eroded) against
the master, 127 colours rewritten, the map in the header:
R' = .9548R − .0422G + .1547B − 2.47; G' = −.0884R + .7839G + .4289B −
.41; B' = .0028R − .1176G + 1.1224B − 1.94. Interior rms 19.18 → 16.47;
audit **15.99 → 13.44** against the glass master, **16.07 → 13.46**
against the store (Chrome; 5% of crop pixels over 40; signed
−0.3/−0.1/−0.3). Diagnosis `colour` → `geometry` (the edge share; the
shape of the shading, which a grade cannot touch). Trap on the way:
the first grade scrambled every colour — the six hex digits were
sliced from 1, 3, 5 instead of 0, 2, 4 — and read 58 before the
header's map was checked against a stop by hand.

## The material lens, worked: what the glass is worth, pair by pair (2026-09-24)

The dev-only `drift: material` lens held seven pairs (the brief named
six; icatcher 5.26 was the seventh). For each, the material was
measured by ablation — the flat as it stood, scored the audit's way
(central RMSE at 256, Chrome raster of the static icon) against the
bundle rendered through ictool with one part of the material removed,
every render squashed P3→sRGB first (the castamatic trap; each `full`
reads 0.00 against the shipped master, and every master's mtime was
checked against its bundle's last commit — overcast's, rendered before
its bundle's last commit, re-rendered byte-identical):

| pair | full | no translucency | no shadow | no specular | all off |
| --- | ---: | ---: | ---: | ---: | ---: |
| xiaoyuzhou | 12.66 | 9.16 | 11.78 | 10.52 | 1.12 |
| overcast | 10.99 | 10.38 | 9.97 | 4.40 | 2.92 |
| podcastparrot | 9.12 | 9.12 | 9.12 | 9.12 | 9.12 |
| moonfm | 6.80 | 40.49 | 7.88 | 3.54 | 40.74 |
| podcastrepublic | 6.52 | 15.05 | 6.23 | 4.21 | 14.48 |
| apple | 5.72 | 9.34 | 5.14 | 2.73 | 9.74 |
| icatcher | 5.26 | 26.81 | 4.79 | 2.56 | 26.70 |

How to read it. A flat that already carries the material (moonfm,
podcastrepublic, apple, icatcher — 2026-09-19) reads its own fade when
translucency is taken OUT of the render; its "no specular" column is
the figure it would reach if the vector could carry the sheen, so
full − no-specular is what stays as specular: moonfm 3.3,
podcastrepublic 2.3, apple 3.0, icatcher 2.7 — nothing more to apply,
and they stay in the lens as the record says. Two flats had never had
the treatment: xiaoyuzhou (the material is 11.5 of its 12.66) and
overcast (left alone on 2026-09-19 because its translucency weights are
≤ 0.03 — but its shadows were never weighed, and 6.6 of its 8 is the
specular on the waves and the circle). podcastparrot's row is flat:
the material is worth 0.00 there and it leaves the lens. Each pair has
its entry below; the treated flats' ablations and scored checks are in
them.

**The instrument, adjusted twice.** (1) `material-flat.mjs measure`
fitted the shadow JOINTLY: luma(noShadow − full) outside EVERY
footprint, one (dy, σ) per bundle. On xiaoyuzhou that region is the
four corners (its `bg.png` is a full-canvas glass slab) and the fit
printed dy 0 σ 8 a .157; on overcast the waves' shadow lands on the
circle — inside another footprint — and read a = 0. It now fits PER
GROUP the castamatic way (2026-09-22): the render with that group's
shadow off against full, fractional darkening outside the group's own
silhouette (the group's alpha rendered with every group above it
hidden, so a layer under another is not read with holes), a ·
blur_σ(silhouette shifted dy) on the σ 4–56 × dy 0–56 grid, each group
keeping its own (dy, σ); it prints the darkening profile below the
silhouette. The 2026-09-19 flats keep the shadows they carry; `measure`
now prints different numbers for them (per-group, not joint), which is
not a reason to re-apply. (2) `audit-drift-diagnosis.mjs`: the material
gate now requires the material to MEASURE — a pair whose material-off
figure equals its central figure (podcastparrot, 9.12 → 9.12) is
classified on its own figures — and the plate palette takes only ring
colours present on at least three of the ring's four sides, so artwork
that bleeds off the canvas (the parrot, off the left and bottom) no
longer enters the palette and gets read as plate. `--json <out>` writes
the classified entries for a targeted snapshot patch after an `--only`
audit (several sessions edit this checkout; never a whole-file
`--write`). Session scratch: `ablate.mjs` (the variant renders and the
scoring above), `shadowfit.mjs` (the per-group fit, before it went into
the tool), `grid.mjs` (fade-gain × shadow-opacity scored checks),
`patch-snapshots.mjs`.

### xiaoyuzhou: translucency and shadows into the flat (2026-09-24)

The obvious candidate: five glass layers with specular, 12.66 against
the glass master and 1.12 with the material off (2026-09-23), the
2026-09-19 treatment never applied. The bundle in light: `line1.svg`
(the ring's front, glass, T 0, shadow .5), `theme.svg` (the globe,
glass, T .4, shadow .5), `line2.svg` (the ring's back, glass, T .5,
beneath the globe — its visible footprint is 6 px) and `bg.png` (a
full-canvas near-white glass slab, T 0), every group specular.
Ablation of the flat as shipped (central, one part removed / one part
alone with the others off): translucency 9.16 / 9.97, shadow 11.78 /
6.05, specular 10.52 / 6.27, glass with all three off 1.48. Per group
the specular is worth 0.6 (ring) and 1.4 (globe) inside the crop; the
slab's specular is its rim, outside the central 60%, and reads 0.

**Measured.** The globe's fade (against the render with its group
hidden, per row-decile, rows 221–802): .003 .011 .025 .047 .076 .111
.155 .211 .265 .319 — T .4, the law. The ring and the slab carry no
fade (T 0). Shadows per group (the revised `measure`): ring **dy 32
σ 26 a .126** (rms .57/255; darkening below the ring 23.0 → 19.9 →
15.5 → 10.6 → 5.4 → 2.1 at 6–56 px), globe **dy 40 σ 32 a .069** (rms
.48; 9.5 → 11.4 → 12.6 → 12.4 → 9.3 → 5.2 — the plateau at 20–28 px
below, then gone by 80). Hand fits with Chrome-rasterized layer
silhouettes read a .153 / .083 (σ 40, dy 32): the render-based
silhouette is fatter by the antialiasing ramp, so its a reads lower;
both are within the gaussian-of-silhouette model's own slack, and the
tool's ship so that `measure` + `apply` reproduces the flat.

**What lies beneath glass is blurred, not blended.** The flat's
`line2` path inherited the root's `fill="none"` and was invisible. The
master does show the ring through the globe — hiding `line2` changes
44k px of the render by −6.7/255 (rows 250–697) — so the first
candidate painted it black beneath the masked globe, where the fade
lets it through at the fade weight (up to .32 → ~60/255): 7.45 against
the master (3.97 against the no-specular render), 7.36 with its own
shadow, **7.26 (3.49) unpainted**. The translucency law is a law for a
smooth backdrop; a sharp feature beneath Liquid Glass reaches the
surface as a faint blur (~7/255 here), which a vector would only fake.
The path stays, with an explicit `fill="none"` and a comment.

**Applied** (`apply`, the measure JSON with the slab's group dropped —
a group with no vector-expressible part is skipped by leaving it out):
globe → `xiaoyuzhou-material-1` (fade mask + shadow), ring →
`-material-2` (shadow; its mask is all ones, as audible's). Ablation
of the candidate against the master: fade alone 9.54, shadows alone
11.62, both 7.26; against the no-specular render 6.67 / 9.59 / **3.49**
(the untreated flat reads 10.52 there). Scored check on a fade-gain ×
shadow-opacity grid against the no-specular render: the measured
constants are within 0.1 of the grid's best except the globe's shadow
opacity, which scores 0.36 better at half — but the crop ends at row
819 and the globe at 802, so the score reads the shadow's flanks, where
a gaussian of the silhouette is too wide (the 2026-09-19 shape note);
the measurement stands.

Audit: **12.66 → 7.26** against the glass master (Chrome; signed
+0.4/+0.2/+0.1, 1% of crop pixels over 40), **26.90 → 28.30** against
the store raster — the App Store's own rendition is the opaque stack,
no fade, no shadow, no rim, so the treatment moves the flat away from
it. Diagnosis stays `material`: what is left is the specular — the
rim light along the black ring (+7.5/255 mean over the ring's pixels,
rmse 14.7 there, on the hand candidate) and the globe's edge. The
snapshot's `materialOff` entry is removed (a materialised flat has no
material-off reference). Badge untouched. validate ✓ 76/76, icons
tests 291 ✓. Sheet: /tmp/facet-drift-work/sheets/xiaoyuzhou.png.

### overcast: the shadows it was never weighed for (2026-09-24)

Left alone on 2026-09-19 — "T .1, weights ≤ 0.03" — at 10.99 with the
material off at 2.92. The 8 the material is worth, by ablation: no
specular **4.40** (the waves' specular 3.8 → 7.20, the circle-and-
tower's 1.6 → 9.40), no shadow 9.97 (the waves' .9, the circle's .1),
no translucency 10.38 (.6); one part alone over the bare 2.92:
specular 9.53, shadow 3.59, translucency 3.53. The bundle in light:
group 0's "Negative Circle" layers at opacity 0, the waves (glass,
T 0, shadow .25), the tower + background circle (glass, T .1, shadow
.5, group opacity .9 — the flat's `<g opacity=".9">`), the dark canvas
at opacity 0; specular on all of them.

**Measured.** The circle group's fade, rows 102–920: .002 .005 .005
.005 .006 .011 .012 .016 .023 .029 — T .1, tiny and real. Shadows per
group: waves **dy 32 σ 26 a .055** (rms .24/255 — the shadow lands on
the white circle, which is why the joint fit, reading only outside
every footprint, gave it a = 0), circle + tower **dy 32 σ 20 a .078**
(rms .61; darkening below the circle 18.8 → 18.8 → 16.0 → 13.1 → 5.4
→ 3.0 at 6–56 px; the joint fit had read dy 32 σ 16 a .030).

**Applied**: the circle and the tower ring → `overcast-material-1`
(fade mask + shadow), lifted out of the flat's `<g opacity=".9">`
under a replica of it; the waves → `-material-2` (shadow). Candidate
ablation against the master: fade alone 10.45, shadows alone 10.15,
both **9.57**; against the no-specular render 4.40 → **3.28**. The
grid check against that render prefers the circle's shadow at half
opacity (3.08) for the same reason as xiaoyuzhou's — the circle's
bottom is at row 920 and the crop ends at 819, so the score never
sees the shadow where it lives; measured kept.

Audit: **10.99 → 9.57** against the glass master (Chrome; signed
+1.0/−0.1/−1.2, 2% over 40), **17.68 → 17.15** against the store
raster. Diagnosis stays `material`: 6.3 of the 9.57 is the specular —
the rim highlights on the three orange waves and the circle's edge —
which the vector cannot carry. `materialOff` entry removed. Badge
untouched. validate ✓ 76/76, icons tests 291 ✓. Sheet:
/tmp/facet-drift-work/sheets/overcast.png.

### podcastparrot: the material is worth nothing; the lens lets it go (2026-09-24)

Every ablation reads **9.12** — translucency, shadow, specular, glass
off, all off: the 2026-09-18 note ("specular on a non-glass group does
nothing measurable") holds for the decanted PNG, and the residual is
the painterly raster's shading against the QuiverAI vector (the sheet:
the wing's highlights and the feathered edges).
The diagnosis filed it `material` because the bundle declares specular;
with the gate requiring the material to measure it is classified on
its own figures — and the plate gate then misfired (plateRmse 8.43,
plateShare .48): the bird runs off the left and bottom edges, its
colours entered the plate palette from the inset ring, and its own
pixels were read as plate. The plate measured by distance from the
bird reads rmse 1.1–1.2 everywhere beyond 2 px, signed within ±1. With
palette colours required on three of the ring's four sides: plateRmse
**1.10**, plateShare .20, glyph signed +2.7/+2.3/−4.4 (under the colour
gate's 8), edge share .46 (under .5) — diagnosis **`shading`**, the
verdict the sheet gives by eye. Figures unchanged (9.12 glass, 9.25
store, 9.12 material off); the entry moves to `drift: shading`.
Nothing to apply: a flat carries no shading law.

### moonfm: specular, confirmed by ablation (2026-09-24)

6.80 since 2026-09-19. Against the render with specular off the flat
reads **3.54** — the 3.3 that stays is the specular on the two chevrons
and the M; with translucency out of the render 40.49 (the fade the
flat now carries, read back), with the shadow out 7.88 (its dy 48 σ 32
a .084 is doing its job). Nothing to apply; the lens entry stands.

### podcastrepublic: specular, confirmed by ablation (2026-09-24)

6.52 since 2026-09-19. Against the render with specular off **4.21** —
2.3 stays as the specular on the ring and the play mark; with
translucency out 15.05 (the fade read back), with the shadow out 6.23.
That last figure is below the full 6.52: the flat's dy 40 σ 32 a .041
shadow reads slightly worse than none inside the crop, the
gaussian-of-silhouette shape being wider at the flanks than ictool's
(the 2026-09-19 note; apple and icatcher read the same way). Left as
measured. Nothing to apply.

### apple: specular on three groups, confirmed by ablation (2026-09-24)

5.72 since 2026-09-19. Against the render with specular off **2.73** —
3.0 stays as the specular on the person and the two rings; with
translucency out 9.34, with the shadow out 5.14 (the flank overshoot,
as podcastrepublic's). Nothing to apply.

### icatcher: the seventh pair, specular since the bundle turned it on (2026-09-24)

The 2026-09-19 treatment took icatcher to 2.56; the same afternoon the
bundle's specular was turned on ("iCatcher: specular on", 13:20, master
re-rendered 13:16) and the audit reads **5.26** — against the render
with specular off it still reads **2.56**, so the 2.7 is the specular
and nothing else; translucency out 26.81, shadow out 4.79 (the flank
overshoot again). Nothing to apply; it stays in the lens.

### Carried onto refraction (2026-12-06)

The eight commits above were made on Nyx and stayed unpushed until
2026-12-06 (backup: `nyx/refraction-2026-09-24`); they were
cherry-picked onto `refraction`, which had meanwhile taken a
translucency-only pass of its own (pipeline/vector-translucency-2026-10.md)
and rebuilt Xiaoyuzhou's slab as `bg.svg`. The tool merged cleanly; the
two flats were re-derived on the current bundles rather than taken from
Nyx: untreated base, `measure` (shadows included), `apply` with the
slab's group dropped, line2's explicit `fill="none"` kept, then
`icon-circle.svg` re-wrapped and `VectorMaterial.json`,
facet-drift.json and drift-diagnosis.json patched for these two only.

| | translucency only (Oct) | + shadows, now | Nyx 09-24 |
| --- | ---: | ---: | ---: |
| xiaoyuzhou vs glass | 10.09 | **7.49** | 7.26 |
| xiaoyuzhou circle | 10.51 | **7.72** | — |
| overcast vs glass | 10.47 | **9.53** | 9.57 |
| overcast circle | 10.88 | **9.96** | — |

Shadow fits on the current bundles: xiaoyuzhou ring dy 24 σ 20 a .117,
globe dy 40 σ 26 a .077; overcast waves dy 32 σ 20 a .056, circle +
tower dy 32 σ 16 a .077. Against the refreshed store rasters the flats
now read 7.39 (xiaoyuzhou) and 10.10 (overcast).

## Comparison pairs and sorting (October 2026)

The Liquid Glass directory offers **Visual difference** (the full vector versus
Liquid Glass score) and **Artwork difference** (the material-off score, falling
back to the full score when unavailable) in the sort menu. Old
`?material=off` links remain supported; new links use `?sort=artwork`.

Compare offers Vector ↔ Liquid Glass (`ref=glass`, the default), Vector ↔ Store
(`ref=store`), and Liquid Glass ↔ App Store (`ref=glass-store`). The last pair
uses the lossless light master and official App Store raster and only includes
platforms with a measured App Store pair. Its card score, detail caption,
difference canvas, and Visual difference ordering all use that same pair.

Refresh scores and optional 4× difference sheets with:

```sh
node pipeline/audit-facet-drift.mjs --reference glass-store --write --sheets
node pipeline/build-data.mjs
node pipeline/sync-web-assets.mjs
```

Scores are stored in `facet-drift.json` under `glassStore`; other comparisons
are preserved. An `--only <slug>` refresh preserves other glassStore entries.
The first full pass measured 65 App Store pairs. Scores use central 60% RGB
RMSE at 256px in sRGB; comparison canvases display the whole shared opaque area.

## Records kept outside this ledger

Indexed 2026-12-06. Rounds that wrote their findings into their own
files, so a `grep` of this ledger alone misses them:

| Record | What it covers |
| --- | --- |
| [platform-additions-2026-10/](platform-additions-2026-10/README.md) | The nine October consumer-service additions (anghami … zvuk): sources, store ids, how the flats were made (`sources.json`) |
| [appstore-artwork-refresh-2026-10.md](appstore-artwork-refresh-2026-10.md) | Store artwork re-fetch from the displayed (not lookup) icon |
| [liquid-glass-review-2026-10.md](liquid-glass-review-2026-10.md) (+ `.json`, `-results-2026-10.json`) | Material review behind `review-store-materials.mjs` |
| [background-gradient-review-2026-10.md](background-gradient-review-2026-10.md) | Canvas backgrounds fitted to the refreshed store artwork |
| [android-circle-review-2026-10.md](android-circle-review-2026-10.md) | APK adaptive-icon resources for the watchOS circle renditions |
| [raster-elements-review-2026-10.md](raster-elements-review-2026-10.md) | The raster-layer vectorisation backlog |
| [vector-translucency-2026-10.md](vector-translucency-2026-10.md) | Opacity masks measured into the vector foregrounds |
| [../docs/live-platform-compatibility.md](../docs/live-platform-compatibility.md) | npm 0.3.0: twitch, kick, rumble, facebook, instagram, linkedin, tiktok, x, substack, patreon (sources + hashes) |
| [../docs/social-platform-icons.md](../docs/social-platform-icons.md) | npm 0.4.0: the eleven social/supporter marks, official sources, `badgeLabel` |
| [../docs/nostr-icon.md](../docs/nostr-icon.md), [../docs/peertube-icon.md](../docs/peertube-icon.md) | npm 0.5.0 additions |
| [../docs/npr-bbcsounds-icons.md](../docs/npr-bbcsounds-icons.md) | npm 0.6.0: NPR and the BBC Sounds lockup |

The `docs/` files came in with the main → refraction sync (19fb0b3);
they were written on the npm branch, which has no Liquid Glass facet.

## Data-gap audit (2026-12-06)

Agents working from the npm branch had added platforms without the
facet toolkit. Measured gaps and what closed them:

- **Stale renders.** 8 bundles had changed since their last render
  (airshow, deezer, greatpods, neuecast, parasocial, truefans,
  podcastparrot, rss). All 110 bundles were re-rendered; deezer et al.
  still render identical light/dark, so `darkStatus: "native"` stood.
  build-assets.mjs now records `renderHash` (`bundleHash()` in lib.mjs)
  and validate.mjs fails a bundle whose content no longer matches.
- **Badges.** The site counted a badge only when `badge.svg` existed;
  npm ships the icon.svg fallback for every platform. build-data.mjs now
  uses the npm rule (all 110 active platforms). The five static-only
  wordings (rss, subscribebyemail, subscribeonandroid, youtube, netflix)
  moved from build-static.ts into meta.json `badgeLabel`/`badgeTitle`,
  which `<PlatformBadge>` now reads too — React had said "Listen on RSS"
  where the static badge said "Get the RSS Feed".
- **Glass for the synced platforms.** 24 platforms (bluesky … x, npr)
  got bundles from `build-svg-icons.mjs`; instagram went
  `flat-svg-browser`. twitch and buymeacoffee were rebuilt `--no-split`:
  the split dark rendition dropped twitch's black outline and eyes and
  sank buymeacoffee's outline into the dark canvas.
- **url / flatSource.** Every active platform has a url;
  validate.mjs now requires it and `flatSource`, except the 23 listed in
  its `PROVENANCE_UNKNOWN` (no recorded source, or matching only
  simple-icons/Wikimedia copies).
- **Traced flats.** See platform-additions-2026-10/README.md.
- **BBC Sounds — flat matches the app again.** npm 0.6.0 shipped the
  website's BBC + SOUNDS lockup (docs/npr-bbcsounds-icons.md: the app's
  bars had no official vector). The flat and badge are restored from
  572dc03, then the drawing was replaced by BBC's own vector: the six
  paths of the Android app's adaptive-icon foreground (Play 2.66.0),
  placed by a centred crop fit to the App Store artwork within 0.05
  units, on the iOS charcoal gradient. Bundle, flat and badge share it;
  `flatSource` is `official`. Provenance in BBCSounds.icon/Glyph.md.
  Central RMSE against the Store art at 256: 2.31 (quick scorer; the
  old drawing's 4.19 came from the October scorer).
- **Not a gap.** Seven bundles lack `hasCircleDark`: build-assets only
  writes it when the circle differs from the squircle.
- `--split-existing` regenerates icon.json from scratch: it erased
  hungama's watchOS circle layout and mixcloud/zvuk's dark
  specializations. Restore those files when swapping a glyph.

## The specular rim in the flats (measured 2026-12-07, `specular-flat.mjs`)

The material lens closed on 2026-09-24 with "what is left is the
specular, which the vector cannot carry". It can. Isolated by ablation
(the bundle through ictool with specular on, minus the same with it
off; every other part of the material untouched), the specular is not a
sheen over the layer but two thin bands along each glass layer's
silhouette, and both are boolean differences of the silhouette with a
shifted copy of itself — ordinary paths.

**What the Metal replica already said.** `calibration/glass-edge-lut.json`
(the per-contour K(thickness, signed distance, normal angle) LUT behind
the translator) holds the same structure once printed as a table: +30…+52
luma in the first 4 px inside an edge whose inward normal points up or
down, −30…−46 in the 4–6 px outside an edge whose normal points left or
right, a few units elsewhere. The ablation below is the same field read
straight off ictool, with colour.

**The law** (1024-px figures; signed distance s from the silhouette,
positive inside; per edge orientation; `pipeline/specular-flat/prof.py`):

| s | youtube TOP | BOTTOM | side | listnr TOP | side | castbox side |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| −3…0 (outside) | 0 | 0 | 0 | −3 | **−56** | **−39…−21** |
| 1 | +39 | +37 | −17 | +48 | −12 | −4 |
| 2 | **+61** | **+53** | −8 | **+55** | +4 | 0 |
| 3 | +47 | +39 | −7 | +41 | +3 | 0 |
| 4 | +34 | +27 | −5 | +27 | +2 | 0 |
| 5 | +12 | +11 | 0 | +10 | 0 | 0 |

(luma of full − no-specular; diagonals read 35–45% of the top figure.)

1. **Light, inside.** A band 4 px (0.125 of the 32-unit canvas) deep
   inside every edge that faces up or down: white added, ~+50 over the
   band on a dark or saturated layer (youtube's red 255,0,50 → 255,62,104;
   listnr's 52,51,53 → 96,96,98; overcast's ring 29,10,0 → 62,41,26),
   nothing visible on a white layer (it clips). Top and bottom edges
   alike — it is not a light from above.
2. **Shade, outside.** A band 3.5 px wide just outside every edge that
   faces left or right, in which the BACKDROP is darkened. Not black at
   an opacity and not a multiply: about 58/255 off every channel on a
   neutral or pale backdrop (overcast's cream 250,235,224 → 191,174,159),
   with the dominant channel of a saturated backdrop keeping most of its
   value (gaana 220,42,45 → 207,0,0; castbox 255,123,61 → 227,65,2;
   kkbox 42,202,234 → 0,152,191). Fifteen backdrops:
   `specular-flat/collect.py`. Fitted response, per channel v:
   v − 58·w, w falling 1 → .25 as v stands 50…162 above the mean of the
   other two channels.
3. **Pure white is the exception.** Over a white canvas there is no
   outside band; the darkening falls inside the glass instead (youtube:
   red 253,11,58 → 252,0,37, a few units of luma). Checked by
   experiment (`specular-flat/exp.mjs`): youtube on a cream canvas grows
   the outside band (244,212,206 → 186,146,138), castbox on a white
   canvas loses it and greys the first 4 px of its white bars instead
   (255 → 205…247). The shadow kind (neutral vs layer-color) changes
   nothing. Why white is special is not known; the tool draws no shade
   over pure white or pure black.
4. The interior is otherwise untouched (overcast's tower, 35,28,28 with
   and without specular). A second-order glow (+2…+10 over 5–12 px
   inside bottom edges) is not carried.

**The SVG form** (`pipeline/specular-flat.mjs apply`; CanvasKit PathOps
on the group's painted silhouette S, the union of its fills and outlined
strokes under their transforms):

- light = (S ∩ S→e ∩ S←e) − (S↓d ∩ S↑d), `fill="#fff"
  fill-opacity=".28"`: within d of an up/down-facing edge, less a
  margin e = d/2 from the side-facing ones. The crescent S − S↓d alone
  is d·|n_y| wide — 71% at a diagonal where ictool shows ~40%; the
  margin brings it to 35%.
- shade = (S→d ∪ S←d) − (S ∪ S↓e ∪ S↑e), filled with the darkened
  backdrop — a colour, or a clone of the plate's linearGradient with
  every stop darkened (`<id>-specular-<n>-shade`).
- d = 0.125, both drawn after the group's masked wrapper as
  `<g id="<id>-specular-<n>" data-variant="glass">` (the marker since
  2026-12-08: "Glass and flat variants: the markers"). No filter, no mask, no stroke, no
  blend mode; the official paths are untouched. `--hole` subtracts
  artwork the flat paints over a cutout of the glass (youtube's play
  mark); `--backdrop`/`--parts` name what lies under a layer that sits
  on another layer (overcast's waves and tower on the cream circle).
- `--shadow dy,σ,a[,colour]` adds the group shadow to the 22 flats
  that took October's translucency-only pass, the material-flat way (the
  same four-primitive filter the Figma importer recognises). Fitted from
  full vs shadow-off renders as an alpha blend of ONE colour
  (`specular-flat/shadowfit.py`); thirteen bundles land on dy 32–40,
  σ 16–28, a .05–.12 — the calibration README's "σ 23, dy +33,
  α .1014" again. The two layer-color shadows (youtube, youtubemusic)
  fit dark red (#8d0000 at .075: rms 1.5 against black's 3.0).

**Constants were fitted on four pairs and frozen** (youtube, listnr,
kkbox, castbox, each scored against its shadow-off render so only the
specular is read): d .10/.125/.15/.18 → sum 10.6/8.8/9.1/11.5; light
.16/.22/.30/.36/.42 → 10.0/8.8/8.5/9.3/10.8; the optimum is flat. The
eleven pairs marked held out were scored once, after.

**Results** (audit, glass master, central RMSE; "floor" = the flat as it
stood against the render with specular AND shadow off — what is left
when both are perfect):

| pair | before | rim only | rim + shadow | floor | circle |
| --- | ---: | ---: | ---: | ---: | --- |
| overcast | 9.53 | **3.83** | (had shadows) | 3.03 | 9.96 → 4.42 |
| xiaoyuzhou | 7.49 | **5.79** | (had shadows) | 3.94 | 7.72 → 5.72 |
| youtube · train | 7.40 | 6.03 | **4.41** | 0.89 | |
| kkbox · train | 7.02 | 5.46 | **2.68** | 1.55 | |
| listnr · train | 6.26 | 2.39 | **1.76** | 0.90 | 6.92 → 2.09 |
| castbox · train | 6.33 | **1.59** | (no shadow) | 0.50 | |
| youtubemusic · held out | 7.53 | 7.07 | **6.71** | 1.26 | (separate artwork, untouched) |
| yoto · held out | 7.04 | 5.46 | **4.05** | 2.68 | |
| podcastapp · held out | 6.78 | 4.32 | **2.27** | 1.36 | |
| podimo · held out | 5.83 | 3.03 | **2.03** | 0.95 | |
| rssradio · held out | 5.69 | 5.30 | **2.05** | 1.13 | |
| radiothmanyah · held out | 5.24 | 2.81 | **1.91** | 1.01 | |
| gaana · held out | 5.15 | 2.99 | **2.36** | 1.09 | |
| playerfm · held out | 4.60 | 3.39 | **2.02** | 1.19 | |
| ivoox · held out | 4.28 | 3.26 | **2.00** | 1.02 | 4.59 → 2.26 |
| audacy · held out | 4.08 | 3.02 | **1.96** | 0.93 | 4.18 → 2.15 |
| siriusxm · held out | 3.59 | 3.29 | **2.49** | 1.00 | 4.01 → 2.95 |

(rim-only figures for the held-out rows were taken with the first shade
response, γ 2.4 — see below; the last column and the bold figures are
the shipped files.) Overcast leaves the material lens for the floor;
its remaining 3.8 is the dark fills' colour (the flat's 0→.08/.12/.2
ramp against the master's 35,28,28), there before this pass.

**Tried and dropped.**

- *Black at an opacity for the shade* (.16): it greys a white canvas
  that ictool leaves alone and under-saturates every coloured plate.
  Replaced before scoring beyond youtube.
- *The backdrop "linearised"* (v → v^2.4, i.e. the plate squared): fits
  the saturated plates (castbox 255,44,8 predicted against 227,65,2) and
  leaves white alone for free, so it looked like the law — until the
  cream backdrop (250,235,224 predicts 243,210,187; ictool shows
  191,174,159). Against the shipped response on the four training pairs:
  listnr 1.78 → 1.57, kkbox 2.76 → 2.40, castbox 2.40 → 1.59 (specular
  only). A flat subtraction in Display-P3 coded space was the other
  candidate: right on cream, mint and cyan, 40–60 too dark on every
  saturated plate's dominant channel (mean abs error 12.5 at best).
- *Plain crescents* (S − S↓d, no cross margin): the margin is worth
  0.1–0.4 per pair; at exactly e = 0 PathOps returned a degenerate
  result on listnr (15.1), so e never goes below .03.
- *One rim around a whole multi-layer group*: overcast 9.53 → 9.39. The
  rim belongs to each glass LAYER and its shade to what is under THAT
  layer: tower and waves over the cream circle, the circle over the
  plate — 3.83.
- *A two-term shadow* (tight + wide gaussian) for the "denser near the
  edge" note of 2026-09-19: the tight term fits NEGATIVE (youtube σ 6
  a −.057, kkbox σ 8 a −.074) — the real kernel is flatter at the edge
  than a gaussian of the silhouette, not denser; nothing an alpha blend
  can add.
- *Shadow inside a cutout*: youtubemusic stops at 6.71 and youtube at
  4.41 because the bundle's glass plate has real holes (the ring, the
  play mark) and its shadow falls INTO them; the flats paint those marks
  white on top of the plate, over the shadow. Fixing it means cutting
  the official artwork; not done.
- Refraction fringes and body-lighting falloff: nothing to carry.
  Refraction reads 0 at 256 (2026-09-19, again here: no interior change
  with specular off, and the canvas rim is outside the central crop).

**Not re-measured:** the six 2026-09-19 flats still in the lens (moonfm
7.64, podcastrepublic 6.73, apple 5.96, …; their no-specular ablations
read 5.30, 4.61, 3.03) and pocketcasts, pandora, castro — the same
command applies. `store` figures in facet-drift.json are as they were
(the store rasters are not in this checkout). Snapshots patched for the
seventeen bundles only (`central`, the diagnosis entries; castbox's
`materialOff` removed, as for every materialised flat). Measurement
scripts: `pipeline/specular-flat/` (ablate.mjs renders the variants,
prof.py/collect.py/bands.py read the bands, shadowfit.py the shadows,
score.mjs the audit's central figure for one SVG).

**The cost.** The rim is path data: the seventeen icon.svg files grew
from 49.8 KB to 197.1 KB together (castbox 1.4 → 20.8 KB — PathOps
hands every arc back as a run of quadratics, at three decimals). Not
reduced here; two decimals or arc refitting would be the place to start.
(Reduced the same day, below: 115.6 KB.)

### The shader read against today's ictool (2026-12-07, second pass)

The July Metal replica of Apple Podcasts (`.metal-src/`, untracked:
`tools/MetalPodcastsFull.swift`, its README, the two disk LUTs
`calibration/disk-lut-d{1,2}.npy`) was read for what it says about the
rim and the shadow, and every claim re-measured on today's ictool. The
shader was the hypothesis; the instruments are the evidence.

**What the shader confirms.** The structure. Its disk LUT is K(signed
distance, angle) → (k, c) with the layer drawn as `k·col + fill + c`:
outside a side-facing edge it darkens what is beneath over 4 px, inside
an up- or down-facing edge it adds light over 4 px, and it does nothing
else at 256. Two bands, 4 px each, the shade an affine map of the
BACKDROP rather than a black: the two-band law, and the reason the
shade follows the plate's colour.

**What it does not.** Its numbers, on today's ictool
(`instruments/disk-lut.py`: the Podcasts disk-1 group alone on gray
.25/.75, the LUT's own instrument): side shade k .60, c −38 in the LUT
against k .865, c −34 measured (the same at 1024 and at 4096, with and
without `--design-generation 27`); top light +110…+140 in the LUT
against a +69 peak. The amplitudes moved between the July beta and
this build, so no constant is taken from the shader. Its per-channel
affine also cannot hold colour — Podcasts' purple plate never showed
that the shade mixes channels.

**The shade, measured** (`instruments/canvas-sweep.mjs` +
`canvas-read.py` + `laws.py`: castbox on 41 canvas fills, shadows off,
specular on minus off, 1.2–2.8 px outside the side-facing edges). One
colour matrix in sRGB-coded 8-bit space, clipped in Display P3 (ictool's
output space) before the P3→sRGB conversion:

    v′ = 1.225·v − 0.357·Y(v) − 34.8,   Y = Rec.709 luma of the coded values

37 colours, rms 0.39/255, max 2.0. The 2026-12-07 fit (v − 58·w) reads
rms 11.19, max 33.6 on the same set. Left free, the three luma weights
come back (.212, .713, .075); fitted in P3-coded space the form fails
(rms 11). On grays it is .868·g − 34.8. It predicts what the fit needed
exceptions for: black stays black (the clip), pure red and pure blue
are left alone, siriusxm's blue plate gets slightly BRIGHTER (+8 B).

**White is a switch, and the shader has none.** A canvas of luma ≥ 254
takes no shade at all: gray 253.2 → 184.8 as the law says, (255, 255,
250.4) at luma 254.6 and gray 254.8 untouched. The switch reads the
canvas FILL, not the pixel under the band: youtube's shadow-tinted
(249, 230, 234) over a white fill is unshaded, the same pixel over a
cream fill is shaded in full. Over white the darkening falls inside
the glass instead (castbox's white bars: −52, −29, −16, −8 over the
first four pixels); on youtube that is a few units of blue, not
carried. Why white is special is still not known.

**The shade under a shadow.** The band is painted on top, so it
overwrites the group's shadow where the two meet. It is now the law of
the plate under HALF the shadow's opacity (a side edge sits on the
blurred shadow's half-level contour): sum of the 23 files 66.89 → 66.09.
The full opacity scores 67.86; moving the band beneath the shadow was
mixed (castbox +.12, overcast +.36).

**The light, measured** (`instruments/disk.py` + `disk-light.py`: one
glass disk in 23 colours on gray 128; band mean over the first 3 px).
The same form on the layer's own colour: v′ = 1.271·v − 0.273·Y(v) +
51.2, rms 1.25 — +52 on every neutral, independent of the canvas,
+69/+62/+45/+30 over the four pixels and a 12…5 tail. What that buys
the flats is one rule: a layer the law takes to white IS white in the
band. A translucent white glyph is never further from white than the
light adds (its fade mask stays above .8), and the ablations agree
(rssradio's dot, 253,228,220 without specular, 255,255,255 with). So
white and near-white layers take `fill="#fff"` opaque instead of .28 —
the largest gain here (gaana 2.36 → 1.47, yoto 4.05 → 3.17, siriusxm
2.49 → 1.89). Every other layer keeps .28: the law's own opacity for
the layer colour (.20–.25 on dark and saturated layers, .72 on
xiaoyuzhou's cream gradient) is no better (listnr −.02/+.06, youtube
+.02, youtubemusic −.08) and worse on xiaoyuzhou (+.47, +.30); the
layer's paint through the law, opaque, is worse on every coloured layer
but youtubemusic (+.19…+.99; youtubemusic −.03). The opaque-disk law does not transfer to translucent
coloured layers as it stands.

**The angular profile** (`instruments/disk-angle.py`): the shade keeps
its 4 px width and fades (1, .95, .8, .62, .45, .32, .2, .12, .05) per
10° off horizontal; the light under a bottom edge is gone by ~62°, the
light under a top edge only at 90°. The margin e = d/2 matches the
shade and the bottom light. A top margin of d/4, as the profile asks,
was applied and scored: sum +0.86 (rssradio +.51, xiaoyuzhou +.31,
listnr's circle −.20) — not adopted.

**The shadow constants.** Three sources disagreed: the Swift header
(σ 23, dy 33), the shader body and `build_displacement_field.py`
(dy +29, additive 17.385/255), the calibration README's first pass
(multiplicative, α .1014). Measured two ways. (1) `instruments/
disk-shadow.py`, a dark disk with a neutral shadow at opacity .5 on
nine canvases: the darkening is proportional to the backdrop in every
channel (gray 32/64/128/191/235/255 → −1.9/−4.0/−7.8/−11.7/−14.3/−15.0
at the peak; orange per channel), so the shadow is black at an alpha,
peak α = .122 × the declared opacity — .102 at Podcasts' .84, the
README's .1014. An additive constant is refuted outright. (2)
`instruments/shadow-ab.mjs` + `shadow-ab.py`, Apple Podcasts with the
person's shadow on and off, the field outside the silhouette fitted
both ways over σ 15–25 × dy 29–49:

| model | σ | dy | amplitude | rms (sRGB) |
|---|---|---|---|---|
| multiplicative, best | 21–23 | 37 | α .132 | .457 |
| multiplicative, header | 23 | 33 | α .140 | .470 |
| multiplicative, shader's offset | 23 | 29 | — | .504 |
| additive, best | 23 | 33 | 21.8/255 | .889 |

**The header is right about σ 23 / dy 33 and the first-pass README
about the form; the shader body's additive 17.385/255 at dy +29 does
not reproduce** (twice the residual, and neither its amplitude nor its
offset is the additive optimum). The .1014 is the peak darkening, not
the coefficient of an offset gaussian (that is .13–.14); the kernel is
not a pure offset gaussian either (peak ~20 px below the edge, thinner
at contact, .78 of the peak at the sides). `Podcasts-LiquidCompact.svg`
already draws it the right way — the person at y +29, black at .109
through σ 23. The flats' per-bundle shadows (alpha black, dy 32–40,
σ 16–28) are the same form with their own fits: unchanged.

**Other terms.** The 13-tap gather blur acts only inside the refracting
person (nothing in these flats refracts at 256). The body LUT's rim is
on the canvas edge, outside the central crop. `Podcasts-LiquidCompact.
svg` carries its shading as sampled gradients (616 stops) — a render
baked per icon, not a law; its rims are stroked circles, which is what
the bands are on a circle. Nothing further to carry.

**PathOps is not reliable here, so every band is checked.** A shape
against its own shifted copy has coincident edges; on gaana S ∩ S→e
came back wrong and the light filled a foot of the glyph — invisible
at .28, a white block when opaque. The tool now rasterises S at 64 px
per unit (the shifts are whole pixels), does the same booleans on the
bitmaps, and for each band takes the first of several algebraically
equal formulations whose result has no 3×3-solid disagreement with the
bitmap; it refuses to write otherwise. All 23 files pass with zero.
Paths are written even-odd as PathOps returns them (`makeAsWinding`
filled holes in these thin bands).

**Size.** `specular-flat/compact.mjs` refits each rim subpath with the
fewest lines, circular arcs, quadratics and cubics between the original
joints (never across a corner), within .001 units and with zero net
area drift per piece, relative commands, three decimals; the tool
writes through it (`--raw` bypasses it). The seventeen icon.svg: 197.1
→ 115.6 KB (all 23 files 263.2 → 163.1 KB); worst cost against the
uncompacted paths +.043 (listnr's circle), sum −.02. Two decimals was
measured and refused (castbox +.075). A rim edge moving .001 units
already moves the score by up to .02 — the floor of this instrument.

**Result** (central RMSE against glass, audit figure; e538925 → now):

| | icon | circle |
|---|---|---|
| audacy | 1.96 → 1.51 | 2.15 → 2.11 |
| castbox | 1.59 → 0.98 | |
| gaana | 2.36 → 1.47 | |
| ivoox | 2.00 → 1.78 | 2.26 → 1.98 |
| kkbox | 2.68 → 2.29 | |
| listnr | 1.76 → 1.60 | 2.09 → 1.94 |
| overcast | 3.83 → 3.68 | 4.42 → 4.09 |
| playerfm | 2.02 → 1.67 | |
| podcastapp | 2.27 → 1.79 | |
| podimo | 2.03 → 1.65 | |
| radiothmanyah | 1.91 → 1.68 | |
| rssradio | 2.05 → 1.98 | |
| siriusxm | 2.49 → 1.89 | 2.95 → 2.24 |
| xiaoyuzhou | 5.79 → 5.63 | 5.72 → 5.54 |
| yoto | 4.05 → 3.17 | |
| youtube | 4.41 → 4.41 | |
| youtubemusic | 6.71 → 6.70 | |

Sum of the 23 files 69.50 → 61.78; none worse. youtube is unchanged by
construction (white canvas: no shade; red layer: .28). rssradio is the
one pinned value (`--light 0.28`): ictool does light its glyph to
white, but the drawn strokes sit about half a pixel outside the
bundle's along the top arc and opaque white there costs more than it
gains (2.10 against 1.98) — a registration fault of that flat, not of
the law. Painting the white through the translucency mask instead of
over the glyph (no doubled edge coverage) fixes rssradio (1.81) and
loses elsewhere (siriusxm +.12/+.40, yoto +.27; sum +.45): not adopted.

Re-applying: the tool refuses a flat that already carries a rim, so the
recorded commands (each platform's VectorMaterial.json) take the
pre-rim file with `--src` (`git show e538925~1:platforms/<id>/<file>`).
Snapshots patched for the seventeen bundles only.

### Moon FM, Podcast Republic, and Apple Podcasts (2026-12-07)

Apply the rim to the September material flats at `63ec16c`, keeping
their fitted translucency and group shadows. Moon FM's two chevrons
share a fade over the white M. The M takes shade from the plate, and
`--occluded-by` clips the pink chevron's rim where the blue chevron
covers it. Podcast Republic's ring and play mark form one glass layer.
Apple Podcasts has three glass layers, each with its own rim.

| Platform | Glass RMSE | Store RMSE | Circle vs. Glass RMSE |
| --- | ---: | ---: | ---: |
| Moon FM | 7.64 → 6.97 | 7.48 → 7.10 | — |
| Podcast Republic | 6.73 → 5.78 | 6.70 → 5.94 | 7.58 → 6.26 |
| Apple Podcasts | 5.96 → 4.62 | 6.60 → 5.61 | 6.04 → 4.39 |

All three improved against Glass and the App Store. Apple Podcasts
moves from `material` to `floor`. Each `VectorMaterial.json` records
the exact command for each variant. Replaying the existing commands
reproduces all 23 rimmed SVGs across the original 17 platforms byte for byte.

### Remaining flat platforms (2026-12-07)

The audit scored 83 candidates against cached Default masters, excluding
20 already rimmed platforms and seven reserved for the parallel pass.
Seven candidates qualified for rim trials, including Castamatic’s
two specular crescents, which showed a signal in the September ablation.
The other 76 lacked an applicable rim in the Default rendition.

The 24 pairs marked * first received bundles in the December 6 data-gap
pass at `ef89365`. The October drift snapshot predated those bundles.
All 24 have vector flats and light masters and now have central scores.
The sweep had zero unscorable glass pairs. Store rasters were available
for 43 candidates and 14 platforms had an authored circle variant.

Each measurement pass followed `pnpm --filter @podlink/icons build`.
Glass and store scores came from `audit-facet-drift.mjs --only <slug>
--reference <glass|store>`. Circle scores used the built circle and the
matching circle master with `specular-flat/score.mjs`. Both scorers use
headless Chrome for SVGs. The Chrome contact sheet compares the original
flat, the rim trial and the cached master for every attempted variant.

All seven squircle trials cleared the 0.05 glass RMSE gate and passed
visual review. Netflix and ’sodes also cleared the gate for their circles.
The RSS circle’s existing artwork is larger than the glass master’s
artwork. The rim raised its score by 0.50, so the circle was restored.
Audible gained 0.58 against glass and lost 0.18 against the store raster.

Summed glass RMSE across all 83 candidates fell from 108.11
to 101.76. The seven adopted platforms account for 23.45 →
17.10. The adopted SVGs grew by 21,632 bytes. Hungama’s
refreshed 5.70 baseline classified as `geometry` (99% of residual energy
within two pixels of the artwork edges).

The table gives baseline → trial scores. A dash indicates an absent raster
or variant. Byte growth is for the adopted squircle and circle, respectively.

| Platform | Glass RMSE | Store RMSE | Circle vs. Glass RMSE | Added bytes | Verdict |
| --- | ---: | ---: | ---: | ---: | --- |
| amazonmusic | 1.38 → 1.38 | 4.27 → 4.27 | — | 0 | No rim (no Default specular layer) |
| anghami | 1.46 → 1.46 | 4.76 → 4.76 | — | 0 | No rim (no Default specular layer) |
| antennapod | 1.89 → 1.89 | 1.01 → 1.01 | — | 0 | No rim (no Default specular layer) |
| anytimeplayer | 4.01 → 4.01 | 4.02 → 4.02 | — | 0 | No rim (no Default specular layer) |
| audible | 3.42 → 2.84 | 18.47 → 18.65 | — | +3011 | Adopted |
| audiomack | 2.78 → 2.03 | 3.68 → 3.13 | — | +8608 | Adopted |
| bbcsounds | 1.40 → 1.40 | 2.51 → 2.51 | — | 0 | No rim (no Default specular layer) |
| bluesky * | 0.92 → 0.92 | — | — | 0 | No rim (no Default specular layer) |
| buymeacoffee * | 1.08 → 1.08 | — | — | 0 | No rim (no Default specular layer) |
| cashapp * | 1.13 → 1.13 | — | — | 0 | No rim (no Default specular layer) |
| castamatic | 4.64 → 3.34 | 4.91 → 4.22 | — | +2310 | Adopted |
| claromusica | 1.24 → 1.24 | 3.93 → 3.93 | — | 0 | No rim (no Default specular layer) |
| curiocaster | 1.68 → 1.68 | — | — | 0 | No rim (no Default specular layer) |
| deezer | 0.97 → 0.97 | 105.95 → 105.95 | — | 0 | No rim (no Default specular layer) |
| discord * | 0.69 → 0.69 | — | — | 0 | No rim (no Default specular layer) |
| disctopia | 1.12 → 1.12 | 1.79 → 1.79 | — | 0 | No rim (no Default specular layer) |
| downcast | 0.79 → 0.79 | 1.11 → 1.11 | — | 0 | No rim (no Default specular layer) |
| facebook * | 0.68 → 0.68 | — | — | 0 | No rim (no Default specular layer) |
| fountain | 1.01 → 1.01 | 5.58 → 5.58 | — | 0 | No rim (no Default specular layer) |
| globalplayer | 0.78 → 0.78 | 5.04 → 5.04 | 20.84 → 20.84 | 0 | No rim (no Default specular layer) |
| goodpods | 1.29 → 1.29 | 17.05 → 17.05 | 2.01 → 2.01 | 0 | No rim (no Default specular layer) |
| gpodder | 1.30 → 1.30 | — | 1.90 → 1.90 | 0 | No rim (no Default specular layer) |
| greatpods | 1.21 → 1.21 | — | — | 0 | No rim (no Default specular layer) |
| hark | 1.12 → 1.12 | 5.22 → 5.22 | — | 0 | No rim (no Default specular layer) |
| hungama | 5.70 → 5.70 | 125.96 → 125.96 | 42.62 → 42.62 | 0 | No rim (no Default specular layer) |
| iheartradio | 1.21 → 1.21 | 3.84 → 3.84 | — | 0 | No rim (no Default specular layer) |
| instagram * | 0.84 → 0.84 | — | — | 0 | No rim (no Default specular layer) |
| jiosaavn | 1.02 → 1.02 | 5.93 → 5.93 | 101.23 → 101.23 | 0 | No rim (specular disabled, existing halo) |
| kick * | 0.76 → 0.76 | — | — | 0 | No rim (no Default specular layer) |
| kofi * | 1.31 → 1.31 | — | — | 0 | No rim (no Default specular layer) |
| linkedin * | 0.77 → 0.77 | — | — | 0 | No rim (no Default specular layer) |
| listennotes | 0.97 → 0.97 | — | — | 0 | No rim (no Default specular layer) |
| mastodon * | 0.51 → 0.51 | — | — | 0 | No rim (no Default specular layer) |
| metacast | 0.82 → 0.82 | 145.78 → 145.78 | — | 0 | No rim (no Default specular layer) |
| mixcloud | 0.34 → 0.34 | 2.42 → 2.42 | — | 0 | No rim (no Default specular layer) |
| netflix | 2.46 → 1.62 | 4.09 → 3.62 | 2.65 → 1.61 | +1139 / +1139 | Adopted |
| neuecast | 0.41 → 0.41 | 0.59 → 0.59 | — | 0 | No rim (no Default specular layer) |
| nostr * | 0.71 → 0.71 | — | — | 0 | No rim (no Default specular layer) |
| npr * | 0.56 → 0.56 | — | — | 0 | No rim (no Default specular layer) |
| parasocial | 0.85 → 0.85 | 0.65 → 0.65 | — | 0 | No rim (no Default specular layer) |
| patreon * | 0.41 → 0.41 | — | — | 0 | No rim (no Default specular layer) |
| paypal * | 0.59 → 0.59 | — | — | 0 | No rim (no Default specular layer) |
| peertube * | 0.70 → 0.70 | — | — | 0 | No rim (no Default specular layer) |
| playapod | 0.59 → 0.59 | 25.98 → 25.98 | — | 0 | No rim (no Default specular layer) |
| podbean | 1.66 → 1.66 | 3.87 → 3.87 | 1.78 → 1.78 | 0 | No rim (no Default specular layer) |
| podcastaddict | 0.91 → 0.91 | 13.96 → 13.96 | — | 0 | No rim (no Default specular layer) |
| podcastguru | 1.51 → 1.51 | 50.33 → 50.33 | — | 0 | No rim (no Default specular layer) |
| podcastindex | 1.08 → 1.08 | — | 75.44 → 75.44 | 0 | No rim (no Default specular layer) |
| podchaser | 0.71 → 0.71 | — | 1.19 → 1.19 | 0 | No rim (no Default specular layer) |
| podengine | 0.62 → 0.62 | — | — | 0 | No rim (no Default specular layer) |
| podfriend | 1.21 → 1.21 | — | — | 0 | No rim (no Default specular layer) |
| podhome | 1.05 → 1.05 | 4.99 → 4.99 | — | 0 | No rim (specular disabled) |
| podkicker | 0.97 → 0.97 | 14.38 → 14.38 | — | 0 | No rim (no Default specular layer) |
| podlp | 0.62 → 0.62 | — | — | 0 | No rim (no Default specular layer) |
| podnews | 0.71 → 0.71 | — | — | 0 | No rim (no Default specular layer) |
| podstation | 0.94 → 0.94 | — | — | 0 | No rim (no Default specular layer) |
| podurama | 0.94 → 0.94 | 71.83 → 71.83 | — | 0 | No rim (no Default specular layer) |
| podverse | 0.99 → 0.99 | 1.18 → 1.18 | — | 0 | No rim (no Default specular layer) |
| queue | 2.72 → 2.72 | 2.66 → 2.66 | — | 0 | No rim (no Default specular layer) |
| reddit * | 1.03 → 1.03 | — | — | 0 | No rim (no Default specular layer) |
| rephonic | 0.87 → 0.87 | — | — | 0 | No rim (no Default specular layer) |
| rss | 4.97 → 2.68 | — | 37.08 → 37.58 | +1785 | Adopted, circle failed RMSE gate |
| rumble * | 0.69 → 0.69 | — | — | 0 | No rim (no Default specular layer) |
| sodes | 3.95 → 3.64 | 3.96 → 3.70 | 4.18 → 3.91 | +1082 / +1082 | Adopted |
| sonnet | 0.83 → 0.83 | 3.95 → 3.95 | 1.80 → 1.80 | 0 | No rim (no Default specular layer) |
| soundcloud | 0.64 → 0.64 | 5.44 → 5.44 | — | 0 | No rim (no Default specular layer) |
| spotify | 1.12 → 1.12 | 5.24 → 5.24 | 1.36 → 1.36 | 0 | No rim (Default layer has glass disabled) |
| spreaker | 0.92 → 0.92 | 3.77 → 3.77 | — | 0 | No rim (no Default specular layer) |
| subscribebyemail | 0.79 → 0.79 | — | — | 0 | No rim (no Default specular layer) |
| subscribeonandroid | 0.47 → 0.47 | — | — | 0 | No rim (no Default specular layer) |
| substack * | 0.88 → 0.88 | — | — | 0 | No rim (no Default specular layer) |
| threads * | 1.79 → 1.79 | — | — | 0 | No rim (no Default specular layer) |
| tidal | 1.22 → 0.95 | 4.26 → 4.14 | — | +1476 | Adopted |
| tiktok * | 0.86 → 0.86 | — | — | 0 | No rim (no Default specular layer) |
| truefans | 1.06 → 1.06 | 4.11 → 4.11 | — | 0 | No rim (no Default specular layer) |
| tunein | 4.97 → 4.97 | 1.45 → 1.45 | 39.05 → 39.05 | 0 | No rim (Default layer has glass disabled) |
| tunestr | 0.60 → 0.60 | — | — | 0 | No rim (no Default specular layer) |
| twitch * | 0.05 → 0.05 | — | — | 0 | No rim (no Default specular layer) |
| venmo * | 0.29 → 0.29 | — | — | 0 | No rim (no Default specular layer) |
| wavlake | 1.28 → 1.28 | 3.54 → 3.54 | — | 0 | No rim (specular disabled, neutral shadow on black) |
| whatsapp * | 0.99 → 0.99 | — | — | 0 | No rim (no Default specular layer) |
| x * | 0.67 → 0.67 | — | — | 0 | No rim (no Default specular layer) |
| zvuk | 1.02 → 1.02 | 2.65 → 2.65 | — | 0 | No rim (no Default specular layer) |

### The hardest flats against glass (2026-12-07)

Nine flats, each diagnosed before it was touched. Central RMSE, audit
figures (`audit-facet-drift.mjs --only <id> --reference glass|store`
after an icons build; circle = the static `<id>-circle.svg` against
`<id>-circle.png` through `specular-flat/score.mjs`):

| Platform | Diagnosis | Glass | Store | Circle vs. Glass |
| --- | --- | ---: | ---: | ---: |
| Airshow | colour of the trace, region by region | 13.44 → 8.50 | 13.50 → 8.62 | 13.14 → 8.59 |
| Castro | stale artwork, then material | 10.52 → 2.35 | 9.30 → 3.12 | 46.99 → 47.41 |
| Podcast Parrot | colour of the trace (stops and axes) | 9.12 → 5.72 | 9.05 → 5.69 | 8.85 → 5.68 |
| Pandora | material (rim, layer-colour shadow) | 6.57 → 3.92 | 8.03 → 5.90 | 53.50 → 52.68 |
| Pocket Casts | material (rim, shadow) | 5.96 → 1.91 | 6.53 → 3.42 | 56.01 → 57.31 |
| Snipd | material (rim, shadow, inside shade) | 3.31 → 2.64 | 7.09 → 6.68 | 3.33 → 2.71 |
| iCatcher | none: already at the floor | 0.91 | 7.16 | 61.67 |
| YouTube | shadow in the cutout, inside shade | 4.41 → 3.04 | 13.15 → 12.23 | 40.00 → 39.51 |
| YouTube Music | shadow in the cutouts, inside shade | 6.70 → 3.15 | 7.66 → 4.58 | 2.02 (own artwork) |

The snapshot's airshow 19.64 predated the September grade (13.44 is
what that flat measured), and icatcher's 2.45 was its recipe's RMSE,
not the flat's. Circle figures of 40–62 are registration, not
material: those platforms have no `icon-circle.svg`, so the static
circle is the squircle flat under a circle mask while the circle
master enlarges the artwork. Material moves them by a unit either
way (castro +.4, pocketcasts +1.3, pandora −.8, youtube −.5).

**Ablation first.** Each pre-change flat against the bundle rendered
with parts of its material off (`specular-flat/ablate.mjs`; full /
no specular / no shadow / no translucency / no specular, no shadow /
all off):

| | full | −spec | −shadow | −transl | −spec −shadow | off |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pocketcasts | 5.96 | 3.57 | 4.61 | 8.22 | 1.41 | 6.08 |
| pandora | 6.57 | 5.06 | 4.67 | 6.57 | 2.42 | 2.42 |
| snipd | 3.31 | 2.09 | 2.86 | 14.56 | 1.17 | 14.02 |
| castro | 10.52 | 10.25 | 11.41 | 12.94 | 11.40 | 13.82 |
| youtube | 4.41 | 6.25 | 3.78 | 11.77 | 5.48 | 12.80 |
| youtubemusic | 6.70 | 7.99 | 2.84 | 13.29 | 4.75 | 12.86 |
| icatcher | 0.91 | 0.91 | 0.91 | 7.57 | 0.91 | 7.57 |

podcastparrot (9.12) and airshow (13.44) read the same on every
variant: decanted PNG layers, no material to carry. So the
`geometry` labels on pandora and snipd were wrong: their residual at
the edges is the rim and the shadow (floors 2.42 and 1.17 once those
are off; snipd's paths are the bundle's `material-glyph.svg`
verbatim). castro moves on no variant: not material. The two
YouTubes read BETTER against the shadow-off render: something about
the shadow was missing, and it was the part inside the cutouts.

**No canvas fill is the white switch too.** snipd's bundle declares
no `fill`; ictool then draws no shade outside the glass, as over
white. Checked by experiment: a scratch copy with a navy solid fill
grows the outside band at (0, 0, 55), the law says (0, 0, 52). The
tool's default (shade from the flat's plate) read 2.99; `--backdrop
none` 2.85.

**The inside shade (`--inside-shade`).** Where the canvas takes no
shade, the darkening falls inside the side edges (castbox on white,
above). It is the shade law on the layer's own colour, falling off
over the 4 px at about .45 / .25 / .1 / .05 of the law, mean .25–.38
on snipd, pandora and castbox. Drawn as the light band with its axes
swapped, filled with the layer's paint through the law (a gradient
clone per paint, `<id>-specular-<n>-inside[-k]`) at one frozen
opacity, 0.3. snipd 2.85 → 2.64 (.2 / .4 / .5 read 2.69 / 2.60 /
2.58: flat near the optimum, so .3 stays for all three); youtube
3.10 → 3.04; youtubemusic 3.44 → 3.15. Not drawn on pandora: the
gain measured negligible and its P is 40 gradients.

**The shadow in the cutouts (`--hole-shadow`).** The official
YouTube marks are a red plate with the play mark (and the ring) cut
out, and the flats paint that artwork white over the plate. The
bundle's shadow falls into the cutouts; the group shadow under the
layer cannot show there because the white artwork covers it. Seen
from the white artwork it is an inner shadow: a·(1 − gaussian_σ of
the cutout, shifted dy), least squares inside the cutout on full −
shadow-off (`specular-flat/holefit.py`): youtube σ 24, dy 40,
a .144, #c20022 (rms in the hole 14.08 → 3.17 — the outer shadow's
own kernel); youtubemusic σ 32, dy 32, a .135, #c10021. The tool
wraps the `--hole` elements in `<g id="<id>-material-<n>-hole">`
with Queue's inner-shadow chain (flood → out SourceAlpha → blur →
offset → in SourceAlpha, merged over the source), which
`figma-svg.mjs` already imports as INNER_SHADOW. **The official path
data is untouched**: the wrapper is a parent, and the play mark's `d`
is byte-identical. youtube 4.41 → 3.10, youtubemusic 6.70 → 3.44.

**Layer-colour shadows, and what shadowfit's colour was.** The
"dark red at .075" above is an artifact: shadowfit's four unknowns
(a and a·colour) are degenerate over a white backdrop and the colour
is clipped to [0, 1]. The bundle's layer-color shadow is the blurred
layer itself, each channel × κ (`specular-flat/colourshadow.py`, two
unknowns): youtube a .146, κ .77 (≡ #c30027); pandora a .169, κ .78,
rms 1.04 against one black flood's 1.60 at .110. pandora's layer has
many colours, so the tool learned `--shadow "dy,σ,a,layer:<k>"`:
feGaussianBlur of SourceGraphic → feOffset → feColorMatrix (RGB × k,
alpha × a), which `figma-svg.mjs` now imports as the dimmed, blurred
duplicate. pandora: black shadow 4.17, layer-colour 3.92. On youtube
the honest constants score WORSE in the central crop (3.27 against
3.10: the crop sees only the contact strip, where a gaussian of the
silhouette is too dark at the full-field alpha), so its recorded
flood stays. Three kernel forms were fitted on youtube's field
(gaussian of the shifted silhouette 1.68, a crescent 2.56, the
gaussian occluded by the layer 1.42): the first stays, it is what
the importer's four-primitive chain expresses.

**pocketcasts.** The bundle's canvas fill is a blue automatic
gradient hidden under the red plate layer. The shade around the
glyph follows the plate, as the law on the plate's colour says:
(245, 62, 55) → (229, 5, 0) measured. Rim alone 3.73; with the
shadow (dy 40, σ 24, a .086) 1.91.

**castro: the flat was the previous artwork.** It still carried the
old App Store icon's baked effects: a blurred #A9FF9B glow under the
mark and three baked drop shadows. The bundle's Default rendition is
`light-material.svg` — the white mark alone on the declared fill,
under native Liquid Glass — and the current App Store raster shows
the same. Removed: the glow group, its under-plate, both
`castro-baked-*` filters. The mark's path and circle are
byte-identical to the bundle's. 10.52 → 5.50 (store 9.30 → 5.88);
then the rim and the shadow (dy 40, σ 24, a .125; `--backdrop
"url(#d)"` because the plate's path is not in the full-bleed form
the tool recognises — without it no shade is drawn and the flat
reads 3.78) → 2.35 (store 3.12). `badge.svg` still carries the old
artwork: not touched here.

**The traced flats: colour, not geometry or luma
(`pipeline/regrade-flat/`).** podcastparrot and airshow are QuiverAI
traces (`flatSource: drawn`), and the method measures colours off
the master. Registration was already optimal on both (no rigid shift
or scale gains). The September affine grade moves every colour by
one map; the residual is per region.
- `regrade.py` re-measures each paint against the master with the
  geometry untouched: a Chrome id map says which paint shows where,
  a t map (every gradient black → white) says where along it, and
  each paint's stops are refit by least squares (`--stops`),
  optionally with the linear axis re-measured (`--refit-axis`) and a
  poorly fitting solid promoted to a linear gradient (`--promote
  <rms>`). podcastparrot: 6 stops 6.71, 8 stops 6.48, 12 stops 6.47;
  8 stops with axes and promotion 6.09. It refuses documents it
  cannot read through (`<use>`, clip paths, group opacity): airshow.
- `recolour.py` solves every colour at once. With geometry, axes,
  offsets and opacities fixed, the render is linear in the colours,
  so each colour's share of each pixel is measured (that colour
  white, the rest black, three per render) and the colours are one
  bounded least-squares solve per channel, with a ridge toward the
  current value. It reads through stacks, so airshow's gores under
  their translucent overlays are solved as drawn: 13.44 → 8.50, 127
  colours, median move 44/255 (its balloon was drawn region by
  region off-colour; denser stops gain under .3 and were not
  taken). podcastparrot after `regrade.py`: 6.09 → 5.72 (alone:
  6.65).
Both circles are the flat plus the safe-area wrapper and were
rewritten with it. What is left on both is the trace's geometry
(edge share .82 and .76): the diagnosis now files podcastparrot
under `geometry` too. Its body gradient keeps rms 8.87 over 155k px
— two-dimensional shading that one linear gradient cannot carry —
and that would take new geometry, which a regrade does not make.

**icatcher: nothing to do.** 0.91 against glass is the floor: the
bundle's light specular is off today and it has no shadow; only the
translucency moves the figure (7.57 without) and the flat carries
it. The snapshot's `material` 5.26 was stale.

**Open.** snipd's light is hue-tinted (the light law on the faded
layer colour: the lower lobe's (3, 100, 88) → (34, 157, 142)); white
at .28 cannot carry the hue and more white reads worse (.4 → 3.16).
A law-mapped light inside the fade mask would; not built.

Records: each platform's `VectorMaterial.json` (commands with
`--src <(git show <sha>:…)`; castro's rim applies to the flat at
`e647a5c`, after the artwork fix), the two traced flats' header
comments. Replaying all 32 recorded rim commands reproduces every
rimmed SVG byte for byte. Snapshots patched for these nine only
(pandora's `materialOff` removed: the flat is materialised).

## Liquid Glass lighting recalibration (2026-12-07)

Measurements used ictool **27.2 (143)** from Xcode **27.2 (27B52)**.
The calibration instruments were rendered in scratch space. The
original platform ground truths came from saved 1024 px Default macOS
Display P3 masters. Applying the pipeline's ICC conversion to the four
adopted masters reproduced the staged sRGB pixels exactly. The recipe
builder rendered its two-gray and glass-hidden instruments in scratch.

### Measured tables

Offsets and peaks use 8-bit Display P3 channel units. Disk side gain
and offset are means over both horizontal normals, 1.25–3 px outside
the edge. Disk peaks give the added top light at gray 128 after
subtracting the analytic fill. Clipping affects the affine fit at the
highlight, so the peak depends on the comparison gray. Body and
glass-edge tables are additive with `k = 1`.

| Table | Side `k`, `c` before → candidate | Top peak before → candidate | Decision |
| --- | --- | ---: | --- |
| Analytic body light | 1, −10.15 → 1, −13.01 | +123.48 → +126.41 | Adopted |
| EDT body light | 1, −9.18 → 1, −15.06 | +124.93 → +126.83 | July table retained |
| Outer disk | .595, −38.00 → .860, −34.63 | +94.98 → +67.48 | Adopted |
| Inner disk | .578, −36.90 → .845, −34.61 | +95.27 → +68.84 | Adopted |
| Glass edge, instruments | 1, −46.47 → 1, −50.10 | +49.62 → +61.84 | August table retained |
| Glass edge, instruments and catalog | 1, −46.47 → 1, −50.53 | +49.62 → +50.61 | August table retained |

The [material family](../packages/engine/calibration/glass-material-family.json)
is an interior affine response. Its gains and offsets vary by row. At
translucency .5 with specular off, top/middle/bottom gain changed from
.0118/.1596/.4274 to .0117/.1596/.4274 and the offsets changed from
250.51/215.01/146.41 to 251.26/215.01/146.41. The opaque row still reads
`k = 0, c = 255`. The supplemental white .1 row's bottom gain moved
from .0208 to .0230 with a measured offset of 249.57. The new family
was adopted.

### Metal renderer

Each trial includes a fresh person lightmap. Visible RGB RMSE on the
full saved Apple Podcasts master was **5.50 → 2.80**. The first pass
improved from 7.74 to 6.11. The 8 px disk-edge bands outside the person
and its halo dropped from 85% to 48% of squared error.

| Table swap | Full shader RMSE |
| --- | ---: |
| July tables | 5.49667 |
| Analytic body only | 5.47643 |
| Outer disk only | 4.04279 |
| Inner disk only | 4.68438 |
| Analytic body and both disks, fit using July EDT | **2.80206** |
| Analytic body and both disks, fit using December EDT | 2.80216 |

The December EDT affected the outer disk's farthest bins and left the
inner disk table byte-identical. The fitted disks use the July EDT
because it gave the lower full-icon score.

### Engine and recipes

`build-recipes.mjs --rebake --masters <dir> --work <dir>` scores each
fresh bake with its matching engine. The adopted recipes use the
measured builder and its per-bundle lightmaps. Both passes now honor
default visibility, so Spotify's watchOS-only group stays out of its
macOS recipe. The shipped column uses the December masters with the
pre-update engine and recipe. The metadata column contains the
previously recorded scores.

| Recipe | Previous metadata | Shipped on saved master | Fresh bake, July body | Fresh bake, December body |
| --- | ---: | ---: | ---: | ---: |
| Apple Podcasts | 4.97 | 5.01 | 4.96 | **4.95** |
| Overcast | 7.12 | 6.99 | 7.05 | **7.04** |
| Podcast Republic | 4.44 | 11.71 | 4.46 | **4.45** |
| Spotify | 2.18 | 5.17 | 2.20 | **2.18** |

All four improved against the July-body rebake and were adopted.
Overcast's new bake adds 0.05 RMSE compared with its shipped recipe on
the saved master. Podcast Republic adds 0.01 compared with its
historical metadata figure. Across all four, the sum fell from 18.67
to 18.62 against the July-body rebake. Spotify's metadata stays at 2.18.

Using the historical 7.6 ceiling, 18 additional recipes qualify for
review. None were adopted. YouTube and YouTube Music became buildable
with the visibility fix and already meet the ceiling with the July
body table. The other 16 also meet it with the July table.

| Candidate | RMSE | Candidate | RMSE |
| --- | ---: | --- | ---: |
| Wavlake | 2.30 | Audacy | 3.56 |
| TuneIn | 2.33 | YouTube | 3.66 |
| Podhome | 2.63 | Ivoox | 3.71 |
| Sodes | 2.90 | Player FM | 3.97 |
| Radio Thmanyah | 3.00 | Listnr | 4.28 |
| Gaana | 3.03 | Podcast App | 4.37 |
| Audiomack | 3.18 | YouTube Music | 4.59 |
| Tidal | 3.20 | KKBox | 4.90 |
| Podimo | 3.43 | Castro | 5.77 |

The sweep scored 25 of 103 all-SVG bundles. Of the 78 without a score,
23 lacked saved masters and also lack Default fill overrides required
by the builder. The other 55 hit builder limitations such as missing
fill overrides or insufficient two-gray contrast.

### Zero-measurement translator

The translator uses the material-family and glass-edge tables. Both
edge refits held out the four adopted bundles. The wider fit added
Audacy, Castro, KKBox, Listnr, Podcast App, Radio Thmanyah, Tidal, and
Wavlake to the ten instruments. All scores below use the same December
engine and macOS visibility rules.

| Tables | Apple Podcasts | Overcast | Podcast Republic | Spotify | Sum |
| --- | ---: | ---: | ---: | ---: | ---: |
| August family and edge | 17.494 | 7.757 | 3.883 | 2.364 | 31.498 |
| December family, August edge | **17.482** | 7.757 | 3.882 | 2.364 | **31.484** |
| December family and instrument edge fit | 18.177 | 9.079 | **3.704** | 2.364 | 33.324 |
| December family and expanded edge fit | 18.388 | 8.210 | 3.984 | 2.364 | 32.945 |

The family update reduced the sum by 0.014. The instrument-only edge
fit with the August family also regressed (sum 33.330). Both edge
candidates were rejected. The retired Overcast Premium Blue bundle
from the August training set was unavailable in the current catalog.

The 4096 px corner fit reproduced `body-corner-poly.npy` byte for
byte. On the checkerboard instrument, the archived refraction profile
scored 37.32 within the opaque person mask versus 69.04 with zero
displacement. The profile stays in use. `specular-flat.mjs` uses its
own December constants and reads none of these tables.

## SVG paint in recipe builder v2 (2026-12-07)

The measured builder reads paint from the Default macOS SVG asset when
`icon.json` supplies no fill override. It composites each painted shape
in SVG document order. Independent paths keep their own winding rules
and coverage, including when consecutive paths use the same color.

| Paint or geometry | Builder support |
| --- | --- |
| Solids | Presentation attributes, inline style, inherited fill and fill rule, `currentColor`, color alpha, fill opacity, and isolated group opacity |
| Gradients | Linear and radial, both gradient units, affine transforms, local `href`/XLink inheritance, focal circles, multiple stops, stop opacity, and pad/repeat/reflect spreading |
| SVG geometry | Paths and basic shapes, local `use`, user-space clip paths and opaque alpha masks, and sampled stroke outlines |
| Declared fills | The existing solid and linear-gradient calibration from eroded interior samples |
| Glass | Measured glass coverage and two-gray material fitting, with an isolated probe when overlapping glass would make the incremental fit unreliable |

The gradient ramp applies the measured CoreSVG stop law in extended
encoded sRGB and resamples it into the engine's piecewise Display P3
ramp. Adaptive subdivision targets a 0.4-channel midpoint error in
8-bit units. Radial and multi-stop gradients use the existing engine
primitives. The engine composites partial coverage and opacity in its
Display P3 working space, which approximates CoreSVG's encoded-sRGB
compositing. CSS stylesheets, luminance masks, filters, and general blend
modes are outside this pass. Glass uses one measured material color per
layer, with SVG paint composited beneath the glass stack.

ictool 27.2 (143) exported both Display P3 and sRGB PNGs in this sweep.
The builder and the batch scorer convert tagged sRGB masters and
calibration probes to Display P3 before comparing channels. Solid paint
starts in the SVG's declared space, usually sRGB, and visible opaque
interiors can refine that estimate. Deezer's `#A238FF` measured
`(162, 56, 255)` in its sRGB master and converts to `(150, 63, 246)` in
recipe space. At (300, 350), Castbox's orange ramp measured
`(239, 145, 87)` in Display P3 and rendered as `(240, 144, 87)`.

SiriusXM's old geometry included the rectangle from its clip definition
in the glass mask. RSSRadio lost its stroked arcs and dot. iCatcher's
Default position specialization specified a scale of 32. The old parser
used a scale of 1, which left the glass fit with no interior samples.
The builder now uses un-eroded coverage when erosion removes a thin
glass interior and falls back to a finite opaque fit when gray probes
carry no contrast. Netflix's masked gradient shadow now has paint and
coverage. MoonFM's incremental upper layer measured nearly unit
transmission because its samples crossed the differently colored glass
beneath it. The isolated probe recovered the blue surface, and limiting
its refraction taps to lower groups removed the visible overlap seam.
The engine's neutral shadow and refraction approximations still affect
the MoonFM material.

Regenerating `engine.mjs` from `build_engine.py` reproduces the v2
baseline byte for byte.

### Sweep and adoption

The sweep rendered all 81 remaining all-SVG bundles at 1024 px.
All scored at or below 7.6. The color-managed contact sheet review
held back two candidates before `--adopt 7.6` copied the other 79.
The paint categories count resolved paints across each bundle's SVG
assets, including alternate renditions. The glass row covers iCatcher,
MoonFM, RSSRadio, SiriusXM, and Xiaoyuzhou.

| SVG paint | Scored | Adopted | Failed to score | Held on visual review |
| --- | ---: | ---: | ---: | ---: |
| Single solid | 23 | 23 | 0 | 0 |
| Multiple solids | 23 | 23 | 0 | 0 |
| Gradient | 13 | 13 | 0 | 0 |
| Gradient and single solid | 11 | 11 | 0 | 0 |
| Multiple solids and single solid | 4 | 4 | 0 | 0 |
| Gradient and multiple solids | 2 | 1 | 0 | 1 |
| Glass investigations | 5 | 4 | 0 | 1 |
| **Total** | **81** | **79** | **0** | **2** |

| Investigation | Previous result | v2 RMSE |
| --- | --- | ---: |
| `icatcher` | No interior samples | 2.45 |
| `netflix` | Unsupported shadow paint and non-finite glass fit | 3.37 |
| `siriusxm` | 28.94 | 4.29 |
| `moonfm` | 38.22 | 4.43 |
| `rssradio` | 9.53 | 4.28 |
| `xiaoyuzhou` | Unsupported paint or non-finite glass fit | 5.74 |

### Remaining candidates

- `jiosaavn` at 5.37. The single-color glass fit softens the white glyph. Its edges are recovered mostly by the low-resolution lightmap.
- `xiaoyuzhou` at 5.74. The far orbit appears as two sharp edges through the blue disc. ictool diffuses that orbit through the glass material blur.

### Adopted recipes

| Bundle | RMSE | Bundle | RMSE | Bundle | RMSE |
| --- | ---: | --- | ---: | --- | ---: |
| `amazonmusic` | 2.51 | `anghami` | 3.82 | `antennapod` | 2.95 |
| `audible` | 3.16 | `bbcsounds` | 2.42 | `bluesky` | 1.62 |
| `buymeacoffee` | 2.49 | `cashapp` | 1.79 | `castamatic` | 4.88 |
| `castbox` | 3.65 | `claromusica` | 2.93 | `curiocaster` | 3.28 |
| `deezer` | 1.85 | `discord` | 1.47 | `disctopia` | 2.12 |
| `downcast` | 2.90 | `facebook` | 1.43 | `fountain` | 1.95 |
| `globalplayer` | 1.55 | `goodpods` | 2.31 | `gpodder` | 3.00 |
| `greatpods` | 2.46 | `hark` | 1.08 | `hungama` | 2.07 |
| `icatcher` | 2.45 | `iheartradio` | 2.81 | `kick` | 1.76 |
| `kofi` | 2.53 | `linkedin` | 1.80 | `listennotes` | 3.50 |
| `mastodon` | 1.55 | `metacast` | 1.84 | `mixcloud` | 1.78 |
| `moonfm` | 4.43 | `netflix` | 3.37 | `neuecast` | 1.98 |
| `nostr` | 1.84 | `npr` | 2.16 | `parasocial` | 1.74 |
| `patreon` | 1.77 | `paypal` | 1.50 | `peertube` | 1.56 |
| `playapod` | 3.10 | `pocketcasts` | 3.88 | `podbean` | 1.79 |
| `podcastaddict` | 1.89 | `podcastguru` | 3.33 | `podcastindex` | 2.82 |
| `podchaser` | 2.60 | `podengine` | 2.72 | `podfriend` | 2.76 |
| `podkicker` | 2.59 | `podlp` | 3.41 | `podnews` | 2.07 |
| `podstation` | 2.69 | `podurama` | 1.98 | `podverse` | 2.04 |
| `reddit` | 2.16 | `rephonic` | 1.40 | `rss` | 4.91 |
| `rssradio` | 4.28 | `rumble` | 1.16 | `siriusxm` | 4.29 |
| `snipd` | 3.84 | `sonnet` | 2.18 | `soundcloud` | 1.86 |
| `spreaker` | 1.23 | `subscribebyemail` | 2.31 | `subscribeonandroid` | 1.55 |
| `substack` | 1.78 | `threads` | 3.31 | `tiktok` | 2.44 |
| `truefans` | 2.17 | `twitch` | 2.34 | `venmo` | 1.32 |
| `whatsapp` | 1.81 | `x` | 2.70 | `yoto` | 3.63 |
| `zvuk` | 1.84 |  |  |  |  |

The web build emits separate recipe chunks. AntennaPod, gPodder, and
Podbean exceed Vite's 500 kB minified chunk warning threshold and
compress to about 125, 75, and 82 kB respectively.

### Existing recipes

All 22 rebakes met their recorded RMSE plus 0.02. Sixteen matched
their recorded scores. Castro improved from 5.77 to 3.66, Listnr
from 4.28 to 4.13, Radio Thmanyah from 3.00 to 2.63, TuneIn from
2.33 to 2.15, and Wavlake from 2.30 to 2.17. Podcast Republic moved
from 4.45 to 4.46. The existing recipe files and recorded scores
were retained. With the shipped recipes, the regenerated engine
also reproduced their previous pixel hashes at 64 px and 1024 px.

## Lossless packing for stroke-heavy recipes (2026-12-07)

AntennaPod and gPodder approximate blur with stacks of offset strokes.
Podbean builds its glow with nine stroke widths over three contours.
The SVG reader samples each stroke into a polygon and stores every
straight edge as a cubic with repeated endpoint coordinates. Those
arrays account for 98.5–99.3% of each original recipe.

| Recipe | Painted paths | Straight / total segments | Path bytes | Gradient stop bytes | Lightmap bytes | Coverage bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| AntennaPod | 74 | 14,412 / 15,012 | 948,642 | 86 | 2,613 | 0 |
| gPodder | 58 | 8,760 / 9,008 | 567,345 | 521 | 1,763 | 0 |
| Podbean | 32 | 9,565 / 9,591 | 604,422 | 151 | 969 | 0 |

Path coordinates use up to three decimal places in 1024 px canvas units.
Each path gets its own coverage mask at render time. The table counts
the serialized coordinate arrays, gradient stop arrays (including the
canvas ramp endpoints), and the lightmap object.

The builder packs painted backgrounds with at least 8,192 coordinates.
The three outliers each have more than 72,000. Podurama has the next
largest painted background at 3,656 coordinates. RSSRadio's 40,276-byte
recipe is mostly glass geometry and gzips to 5,572 bytes.

The packed geometry retains the 0.001-unit grid as integers. For each
array length, the builder predicts a path from the previous two paths
of that length, using their difference as the next step. It then
delta-encodes successive x and y coordinates within the residual,
deflates the JSON arrays, and stores the compressed bytes as base64.
The engine decodes the arrays once per renderer before rasterizing them.
The other 98 recipe files are byte-identical.

| Recipe | Raw bytes before → after | Gzip bytes before → after | 1024 px RMSE before → after | Gate |
| --- | ---: | ---: | ---: | ---: |
| AntennaPod | 958,228 → 39,586 | 127,985 → 25,682 | 2.95 → 2.95 | 2.97 |
| gPodder | 575,925 → 51,960 | 77,157 → 35,743 | 3.00 → 3.00 | 3.02 |
| Podbean | 608,715 → 28,827 | 83,538 → 20,077 | 1.79 → 1.79 | 1.81 |
| **All 101 recipes** | **2,775,347 → 752,852** | **555,484 → 348,306** | | |

Gzip totals sum the size of each file compressed individually at level 9.
Each `build-recipes.mjs --rebake --only <slug> --work <scratch>` run
used the ictool 27.2 (143) Default macOS render. The 1024 px pass-one
and final images match the original recipe renders byte for byte. The
rebakes also passed side-by-side review against ictool.

Vite's 500 kB warning covered four chunks before packing and one
afterward. The app entry still measures 566.34 kB. The shared minified
engine grew from 17.88 to 18.27 kB.

| Recipe chunk | Minified kB before → after | Gzip kB before → after |
| --- | ---: | ---: |
| AntennaPod | 956.31 → 38.03 | 125.00 → 25.46 |
| gPodder | 574.23 → 50.52 | 75.38 → 35.42 |
| Podbean | 607.83 → 28.19 | 81.88 → 19.85 |

Rounding coordinates to one decimal saved about 24% of raw path bytes
and still left AntennaPod above 700 kB. Exact path deduplication saved
0–6.5% of raw geometry because each stroke width produces a different
outline. Deflating the original recipe JSON before base64 encoding
mainly moved compression from HTTP to the engine. AntennaPod's
payload was still about 129 kB after gzip in that trial.

## The two traced flats retraced from their layers (2026-12-07, `pipeline/trace-flat/`)

airshow and podcastparrot were the two worst flats against glass after
the regrade (8.50 and 5.72; the best other flats sit at 1–3), and the
regrade had already said why: their colours were as good as their
geometry allowed. Both are retraced from the bundle's own raster layer
by a new tracer, `pipeline/trace-flat/trace.py`. No QuiverAI: there is
no key and none will be added.

| Central RMSE at 256 | glass before → after | store before → after | bytes before → after (gzip) |
| --- | ---: | ---: | ---: |
| airshow | 8.50 → **2.99** | 8.62 → **3.01** | 18,904 → 35,646 (9,305) |
| podcastparrot | 5.72 → **2.62** | 5.69 → **2.58** | 10,475 → 18,860 (5,989) |

podcastparrot with the material off also reads 2.62. airshow is 67
paths and 55 gradients in 28 shapes; podcastparrot 29 paths and 23
gradients in 15 shapes. No raster is embedded.

```sh
python3 pipeline/trace-flat/trace.py airshow
python3 pipeline/trace-flat/trace.py podcastparrot
```

Each reads `pipeline/<id>-flat/trace.json` (layer, `icon.json`, plate,
overrides) and writes `platforms/<id>/icon.svg`; a rerun is byte
identical. Needs numpy, scipy, Pillow and contourpy from the shared
Python environment, and Chrome for the closing measurement.

**What the scores are made of.** The layer placed by the layer law over
the declared plate is the tracing target, and that composite already
reads 0.64 (airshow) and 0.73 (podcastparrot) against glass: glass
adds almost nothing to these two bundles, so everything above that was
the old traces' own error. Two measurements set the design:

- Half a pixel of misplacement at 1024 costs about 2.7. Borders have to
  be sub-pixel, so they are measured, not thresholded: a border pixel's
  colour is a mix of the two paints either side, and the mixing
  fraction is its coverage.
- Exact borders with one linear gradient per region still read about
  7.7 on both. The shading inside a region is two-dimensional and
  matters as much as the shapes.

**Method.** Stage by stage, all deterministic:

1. *Segment.* Connected areas of low colour gradient seed a watershed
   on the gradient magnitude, so every region border runs along an
   edge the raster has. An edge can be followed below the seed
   threshold (`g_lo`, hysteresis) and its small gaps sealed
   (`edge_close`).
2. *Paint.* Each region gets a stack of gradients fitted together by
   least squares: an opaque linear base on its best axis, translucent
   linear overlays on other axes, and radial overlays where the
   residual is a blob. An overlay is kept only if it takes enough
   squared error off its region.
3. *Features.* Crisp low-contrast detail a stack cannot carry (a
   fold's shadow, a chest feather) becomes a child shape painted as
   overlays on its parent's paint, so it fades where the raster fades.
4. *Matte and shapes.* Coverage fields per region, their 0.5 contours
   fitted with cubic Béziers (corners kept, tolerance 0.3 px of the
   1024 render on a visible border and 1 px on a hidden one). Regions
   are drawn back to front, each extended a few px under the next.
5. *Emit.* Coordinates in px of the 1024 render under one
   `scale(.03125)` group. A region with several layers is a masked
   group.

**The material layer.** There is none to re-apply. Neither platform
has a `VectorMaterial.json`, airshow's bundle has specular and glass
off, and podcastparrot's material-off figure equals its central figure
before and after. The plates are the ones the old flats declared.

**Tried and not taken.**

- *Solving the colours afterwards on Chrome renders*
  (`regrade-flat/recolour.py`, against the target): podcastparrot
  2.60 → 2.60. The paints are already least-squares fits to the same
  target, so the stage was removed from the tracer.
- *Residual-threshold shapes for the wing feathers.* Without `g_lo`
  the wing is one region and its feathers come out as blotches
  where the fit's residual is largest: 2.72, 23,071 bytes, and
  visibly worse than the old flat's scallops. With `g_lo: 3` the two
  feather rows are region borders: 2.57, 18,383 bytes, clean
  scallops. (Figures against the target.)
- *The same hysteresis on airshow* (`g_lo: 4`): 6.80, cause not
  pursued. airshow keeps the single threshold, raised to 9; at the
  default 6 the mauve rim along the silhouette becomes a hard strip.
- *Features as regions with their own opaque paint*: a hard seam
  wherever the raster's detail fades out. They are overlays now.
- *`clip-path` groups, and layers stacked on the same edge*: Chrome
  conflates their antialiasing (up to 64 levels on the border). A
  `<mask>` group is exact, at the cost of a few bytes.
- *Looser curves* (tolerance 0.3 → 0.5 px): about +0.25. *Fewer
  stops or overlays*: +0.2 to +0.9 for a few KB. *Four stops for
  regions under 8,000 px² instead of 3,000*: airshow 3.06 → 3.32.

**What is left.** Most of the remaining residual sits within a few px
of region borders, where the raster carries thin halo lines that no
flat region holds. Both files are about twice the size of the traces
they replace; that is the price of the two-dimensional shading.

**Removed.** `pipeline/airshow-flat/gen.mjs` (the September primitive
trace) and the eight stages of the podcastparrot refit
(`run`, `lib`, `compose`, `masks`, `segment`, `register`, `fit`,
`overlays`); both were last in the tree at `db82dab`. The
maintainer's `supplied.svg` stays as a record.

**Snapshot.** `apps/web/lib/facet-drift.json` patched for these two
slugs only (`central`, `store`, podcastparrot's `materialOff`).
airshow's `glassStore` read 14.1 and measures 1.12 today; it is
corrected in the same patch.

## Plate gradients fitted to glass: Moon FM, TuneIn, Overcast (2026-12-07)

The three flats carried the bundle's declared fill (or, for TuneIn, the
automatic-gradient's base colour as a solid), but ictool's lighting brightens
the plate: Moon FM's glass runs 254 → 245 where the flat ran 255 → 236; TuneIn's
automatic gradient lifts the top to ≈ (36,41,75) over a solid (27,31,64);
Overcast's glass is lighter at the top and redder at the bottom. Each plate is
now a vertical linear gradient whose stops (5, 3 and 5 knots, at even offsets
over 0–32) are a least-squares piecewise-linear fit to the glass master's
background, sampled row by row (60–965 px) on glyph-free columns — Moon FM and
Overcast on x 70–240, TuneIn on x 110–914 — with rows that leave the plate's
colour rejected by a robust quadratic. Fit residual: Moon FM 0.9, TuneIn 0.7,
Overcast 2.5 levels.

| | interior RMSE (40 px inset, 1024) | audit central vs glass | vs store |
|---|---:|---:|---:|
| moonfm | 7.25 → 6.35 | 6.97 → 7.31 | 7.10 → 7.54 |
| tunein | 5.61 → 1.93 | 4.97 → 1.22 | 1.45 → 5.50 |
| overcast | 6.50 → 6.18 | 3.68 → 3.79 | 4.43 → 4.43 |

The plates now match glass (difference maps are black off the glyph). The
audit's central crop is dominated by glyph edges, where Moon FM's and
Overcast's remaining error lives, so it moves little or the wrong way there.
TuneIn's store score rises because the store artwork is the flat solid colour.

## Apple Podcasts: the rim shadow, and the laws on the real backdrop (2026-12-07, `pipeline/apple-flat/`)

The Apple flat stood at 4.62 against glass with verbatim geometry, so
the loss was material. Measured before touching anything (difference
map against `packages/refraction/assets/apple.png`, shares of the
squared error in the audit's central crop at 256):

| region | share | RMSE |
| --- | ---: | ---: |
| person edge, ±10 px of 1024 | 41% | 12.3 |
| inner ring edge | 24% | 8.5 |
| outer ring edge | 7% | 7.1 |
| inner ring interior | 13% | 3.2 |
| person interior | 9% | 3.9 |
| outer ring annulus | 4% | 1.5 |
| plate | 0.3% | 1.3 |

Three quarters of it sat on the three edges, and most of that was not
the shadow: the rim's SHADE was painted in the plate's colour on all
three layers, though the inner ring's side edges lie over the outer
ring and the person's over both. The shadow came second.

**The shader's shadow law, as read** (`packages/engine/tools/metal/`):

- *Per group, each over what is beneath it.* `MetalPodcastsFull.swift`
  :128 and :130 draw each disk over the running colour, so the inner
  ring's shadow falls on the outer ring and the outer ring's on the
  plate; the person's is applied after both (:187–190).
- *The person: a blurred, shifted silhouette, outside the caster only.*
  The header (:17) says σ 23, dy 33; the texture is the person mask
  rolled down 29 px (the body's offset, not the header's) and
  box-blurred three times at radius 23
  (`build_displacement_field.py`:129–131, σ ≈ 23.5, isotropic, vertical
  offset only). The kernel takes it times `(1 − pm)` (:188): nothing
  under the person. The comment at :116–119 says why: the shadow "does
  not composite under the translucency-0.4 glass".
- *Neutral, and additive in the body.* :189 subtracts 17.385 per channel
  at dy 29, the same from every backdrop: no tint by layer or plate, no
  attenuation by translucency other than the knockout. The comment at
  :183–186 already records that the December A/B supersedes this.
- *The rings have no shadow term of their own.* `disk_layer` (:94–115)
  is one affine response `k·bg + c` over d ∈ [−40, 70] around the
  circle by angle, which "covers spec rims, dark contour, AND the drop
  shadow" (:16, :96). The ring's shadow is a band about its edge, never
  a filled disc seen through the ring.

**What ictool does today** (`apple-flat/ablate.mjs` renders one group's
shadow on and off with specular off; `shadow-law.py` fits the fractional
darkening):

1. *Black at an alpha.* The darkening is the same fraction of every
   channel (person .082/.080/.083 on a 166,88,205 backdrop). The
   additive constant stays refuted.
2. *Per group, on everything beneath it, lower glass layers included.*
   The colour is always black; nothing is tinted.
3. *It is the layer's RIM that casts it, not the filled silhouette.*
   Fits, rms of the darkening ×1000:

   | layer | no shadow | filled σ 23 dy 33 | filled, knocked out | rim, best | rim at (14, 18, 33) |
   | --- | ---: | ---: | ---: | ---: | ---: |
   | outer ring | 2.68 | 2.56 | 2.07 | 1.51 | 1.51 |
   | inner ring | 8.52 | 7.75 | 4.97 | 2.83 | 2.91 |
   | person (outside it) | 28.22 | 6.40 | 6.40 | 2.97 | 3.12 |

   rim = α · blur_σ( M · (1 − blur_s(M)) ) shifted down by dy, with M the
   layer's alpha: a soft band just inside the edge, blurred and dropped.
   One (s, σ, dy) = (14, 18, 33) px serves all three; (10, 16, 29) is
   0.3% better and needs α ≈ 1 on the person, so it is not taken.
   √(14² + 18²) = 22.8, so the header's σ 23 and dy 33 survive: they
   describe the far field. Below the person the filled Gaussian at
   α .15 matches from 20 px out (102/100, 84/71, 60/51, 30/30, 16/16
   ×1000 at 20, 32, 40, 50 and 60 px) and is 2–3× too dark at contact (47 measured
   against 133); beside it the field is 1.2× the Gaussian; above, nothing.
   That is the "thinner at contact" of the earlier pass and the
   negative tight term in the two-term fits.
4. *Its strength follows the layer's own alpha.* α = .058 / .190 / .747
   against shadow.opacity × layer alpha of .068 / .259 / .694 (ratios
   .85, .73, 1.08). The rings' near-transparent white is why their
   shadows are so faint at opacities of .4 and 1.44.
5. *Seen through its own caster only near the edge.* Inside the person
   the field reads about .35 of the filled Gaussian within 15 px of the
   edge and falls to nothing in the middle; inside a ring it peaks 40 px
   below the top edge at 1.7% and is gone by 85 px. A rim shadow drawn
   beneath a translucent layer does exactly this, with no knockout.
6. *A contact term.* In the first 3 px outside a side edge the backdrop
   is darker than the rim model by 0.094 × α (person 7.0%, inner ring
   1.8%, outer ring 0.8%). The shade band covers those pixels, so the
   term goes into the shade's backdrop and nowhere else.

**The generic law this replaces** for Apple: one filled Gaussian per
bundle, σ 32, dy 40, black at .004 / .018 / .052. Its person shadow had
a third of the measured strength and no rim.

**The other two terms, on the backdrop that is really there.** Both
frozen laws hold on this icon once they are given the right input:

| band | backdrop (specular off) | ictool | law | error |
| --- | --- | --- | --- | --- |
| outer ring, side | 135, 53, 178 | 103, 2, 156 | 102, 1, 155 | ≤ 1 |
| inner ring, side | 171, 91, 214 | 134, 36, 187 | 134, 35, 186 | ≤ 1 |
| person, head side | 205, 127, 237 | 162, 68, 202 | 162, 66, 201 | ≤ 2 |
| person, body side | 150, 80, 188 | 114, 28, 160 | 113, 26, 159 | ≤ 2 |

The flat drew every one of them as the plate through the law
(114, 5, 172 → 89, 0, 138), 30 levels too dark on the inner ring and the
person. The light law on the layer's own surface gives the first two
pixels inside an up-facing ring edge (outer ring 190, 100, 236 →
ictool 250…255, 149…152, 255; law 255, 143, 255); white at .28 gave
208, 143, 241. Opaque is the optimum on all three layers here (scanned
.6 … 1), unlike the translucent coloured layers of the second pass.

**What changed in `platforms/apple/icon.svg`** (`apple-flat/material.py`,
from the rimmed flat the recorded `specular-flat.mjs` command still
writes; paths, fades and band geometry are untouched except as noted):

- Shadows: `feGaussianBlur(SourceAlpha, 14)` → `feComposite out` (the
  rim) → `feGaussianBlur 18` → `feOffset dy 33` → `feFlood` black at
  .058 / .19 / .747 → `feComposite in`. Still a shadow-only `<use>`
  beneath each layer; no knockout mask.
- Fills: per row, C = (T − (1 − a)·B) / a over each layer's interior, T
  being ictool with specular off and nothing above the layer, B the
  flat's own backdrop, a the layer's fade. The unrimmed flat then reads
  1.43 against the spec-off render.
- The inner ring's fade is raised to .998 … .706 where its fill would
  pass 255: ictool's plus-lighter blue clips, a normal blend cannot.
- Shade: the law on the flat's own backdrop beneath each band, under
  the layer's shadow and contact term, as a vertical gradient (2, 3 and
  14 stops; the person's crosses both ring edges).
  (2026-12-08: the render it read had no shadow of the layer's own;
  see "A fault found on the way" in the refraction entry.)
- Light: the law on the layer's own surface, opaque, as a gradient.
- `pipeline/figma-svg.mjs` imports the rim chain as the filled shadow
  fitted to the same field: .19 of the flood opacity, the two sigmas in
  quadrature (reported as an approximation).

**Scores** (audit, central RMSE):

| | before | after |
| --- | ---: | ---: |
| vs glass | 4.62 | **1.97** |
| vs store | 5.61 | **3.89** |

Step by step, lab figures within 0.07 of the audit's: 4.69 → 3.55
(shade on the real backdrop) → 3.26 (light through the law) → 2.60
(person shadow at σ 23, dy 33, α .15, knocked out; fills refitted) →
2.35 (inner ring's fade) → 2.10 (rim shadows on all three) → 1.96
(contact term). The file grows from 9.6 to 12.3 KB. Chrome renders the
filter the same on every run; the sheet at 256 and at 32/64/128 shows
the halo and the softer rims, and no artefact at small sizes.

**Tried and dropped.** A second, deeper light band for the 5–12 px
glow inside the person's top and bottom edges (−0.03 for 0.5 KB). The
person's interior as a function of the row alone, the cheap stand-in
for refraction: worse (2.10 → 2.31); the translucent person over the
real rings is closer than a bake. A hard knockout under the filled
shadow: 2.60, beaten by the rim. Light and shade at partial opacity:
the optimum is at the laws.

**What is left** (each region set to ictool's own pixels, one at a
time, from 2.10): person interior 1.79, person edge 1.75, inner ring
edge 1.95, outer ring edge 1.98, ring interiors 1.96. No single term
remains; the largest is the rings refracted through the person, which
a flat does not carry.

**Should it be the general law?** Not applied to any other platform
here.

- *The shade's backdrop: yes, now.* It is the existing law used
  correctly. A glass layer over another glass layer takes shade from
  that layer's surface, not the plate; `specular-flat.mjs` defaults to
  the plate and nothing checks. Worth an audit of every flat with
  stacked glass layers.
- *The rim shadow: probably, after a held-out check.* It explains what
  the earlier passes recorded on other bundles (flatter at the edge
  than a Gaussian, the negative tight term, peak 20 px below the edge),
  and the far field keeps the header's constants. But it is fitted on
  one icon, two of whose layers are nearly transparent. Run
  `shadow-law.py`'s three fits on youtube, kkbox and an opaque dark
  layer (the `disk-shadow.py` instrument) before replacing
  `--shadow dy,σ,a`; the amplitude rule to test is α ≈ shadow.opacity ×
  layer alpha.
- *The opaque light and the refitted fills: no.* The light at full
  strength lost on the translucent coloured layers of the second pass,
  and the fill refit needs per-icon ictool ablations.

## Side shade on stacked layers (2026-12-07)

The sweep covered the five remaining flats with multiple recorded rim
layers and all other `VectorMaterial.json` bundles. Yoto qualified
because its glass face sits over a separate shadow layer. Audible,
Castbox, Pandora, Pocket Casts, RSS, and Snipd use full-bleed backdrop
artwork under their glass.

`--backdrop` accepts `base; selector => paint` and takes additional
regions in paint order. The selector splits the side band at the lower
artwork's silhouette. Each piece uses the existing shade law on its own
paint. Solid colours and gradient stops came from Chrome samples of
the composited flat below the rim. The fitted gradients approximate
continuous changes across translucent artwork and shadows.

Central RMSE at 256 px, before → trial. Adoption follows the Glass score.

| Flat | Glass | App Store | Result |
| --- | ---: | ---: | --- |
| castamatic | 3.344 → 3.313 | 4.218 → 4.202 | Adopted. Both crescents cross the center. |
| moonfm | 7.311 → 10.036 | 7.538 → 10.420 | Skipped. Additional shade around the chevrons darkened the M's perimeter. |
| netflix | 1.616 → 1.133 | 3.618 → 3.428 | Adopted. The diagonal shades the stems and their overlaid shadow, plus the exposed plate. |
| overcast | 3.7860 → 3.7865 | 4.428 → 4.437 | Skipped. Sampling the cream circle yielded essentially the same Glass score. |
| xiaoyuzhou | 5.627 → 5.043 | 5.568 → 5.014 | Adopted. The foreground ring shades the globe where they overlap. |
| yoto | 3.168 → 3.184 | 5.004 → 5.029 | Skipped. Including the baked shadow in the shade paint raised drift. |

## Apple Podcasts: the person's refraction as paths (2026-12-08, `pipeline/apple-flat/refract.py`)

The flat stood at 1.97 against glass, and the largest term left was
"the rings refracted through the person, which a flat does not carry".
It carries it now: the bowl where the outer ring's edge crosses the
person's foot, and the horns on the inner ring's edge, as five plain
paths under one mask. No `feDisplacementMap`, no raster.

**Ablation: the refraction is real in today's ictool, and it is the
person's.** `ablate.mjs` renders the bundle with the person's group at
`refractivity: {enabled: false, strength: 0, depth: 0}` (`refrOff`,
and `so_refrOff` with specular off too). RGB RMSE at 1024 against the
same render with refraction on:

| | canvas | central 60% | person | body | max | px over 8/255 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| as shipped | 1.02 | 0.85 | 3.66 | 4.42 | 43 | 4,424 |
| specular off | 0.80 | 0.76 | 2.84 | 3.41 | 21 | 4,146 |

All but about 100 of those pixels are inside the person (the rest are
its antialiased edge), rows 572–921: the body. The head changes by
nothing an edge would show. Three other spellings of "off" give the
same pixels exactly (`enabled: false` alone, `strength: 0` alone, the
key deleted), so the key is read; `depth: 0` at the declared strength
is 0.86 from the shipped render and 0.60 from off, and twice the
strength (0.78) is 0.91 from shipped. The inner ring declares
refractivity as well (strength 0.5, depth 0): switching it off moves
the canvas by 0.27, max 11, all of it within 7 px of that ring's own
edge. Only the person is drawn.

**The law.** A point p at depth d inside the body shows the backdrop at
q = p + g(d)·n, n the inward normal of the silhouette at the nearest
edge point and g the shader's Snell offset
(`MetalPodcastsFull.swift`:150–163) through its height profile:

    h(d) = A0·(1 − (1 − min(d/R0, 1))²)^pw,  s = h′(d),  nz = 1/√(1 + s²)
    coef = ETA·nz − √(1 − ETA²(1 − nz²)),  tz = −ETA + coef·nz,  ETA = 1/1.5
    g = −coef·(s·nz)/|tz|·h

Read directly first: the two bent edges were taken off the spec-off
render as contours, and for each contour point the g that puts
p + g·n on its circle was solved. Both rings give one curve of depth
(g at 13, 15, 17, 19, 21.5 and 24.5 px: 48.4 / 47.5, 39.2 / 38.0,
28.4 / 28.0, 20.5 / 20.2, 14.6 / 13.2, 7.9 / 7.2 for the inner / outer
edge), so a radial law holds. The shader's profile is close but not
today's:

| law | body | deeper than 2 px |
| --- | ---: | ---: |
| no refraction | 3.41 | 3.03 |
| the shader's field as shipped (A0 159.3, R0 26.1, pw 0.14, box blur 3 × 2, gather blur) | 1.48 | 0.97 |
| the shader's constants, no box blur | 1.53 | 1.14 |
| **refit: A0 223.8, R0 26.09, pw 0.065, no box blur** | **0.75** | **0.57** |
| the refit with the gather blur | 0.68 | 0.51 |
| a free curve g(d) on 17 knots | | 0.55 |

(RMSE at 1024 against ictool with specular off, of the refraction-off
render plus τ·(backdrop(q) − backdrop(p)); `refract.py --abl <dir>`
prints the first, third and fourth rows.) The box blur is what was
wrong: it pulls the offset down toward the edge (72 px at depth 0–1,
111 at 3–5), where ictool's keeps rising (146 at 3, 164 at 2, 180 at
1). The refit is held at g(1) below 1 px, where h′ diverges and
nothing can be measured. R0 did not move: nothing is bent deeper than
26 px. The gather blur (σ = 0.8 + 0.04·|off|) is worth 0.07 at 1024
and is not drawn. Depth is the exact distance to the layer's own path
(the calibration mask differs from it by 740 px of edge).

**The transmittance.** The band shows the backdrop through the person,
so the person's fade has to be its real one. Two pairs of renders that
differ only behind the person give it row by row, front = τ·behind:
the person over the rings against the person over the bare plate
(`specOff` − `so_personOnly` against `so_noPerson` − `so_plate`,
deeper than 30 px), and refraction on against off through the law
(the band below the outer ring). A cubic in y fits both to 0.011:
τ = 0.158, 0.170, 0.219, 0.288, 0.357, 0.409 at rows 400 … 900. That
is the layer's own alpha at the top (fill .88 × opacity .95 leaves
0.16) plus the translucency. The September fade let through 0.04 to
0.32, and the December fill had made up the difference with a step in
its gradient at each ring edge: correct for a straight edge, a false
line across a bent one.

**As paths** (`refract.py`, called by `material.py`; 1024-px units
under `scale(.03125)`, beneath the person's shadow and layer):

- A mask: the body's own path with its inset at R0 cut out (evenodd),
  so only the 26 px band is drawn and the middle still shows the real
  rings. A `<mask>`, not a `clip-path` (the tracer's antialiasing note).
- The band in the outer disk's paint; the *bowl* (points whose q leaves
  the outer disk) in the plate's; the bent inner disk (points whose q
  lands in it) in its own. Zero contours of |q − c| − R on a
  quarter-pixel grid, fitted with cubics to 0.15 px (the trace-flat
  fitter): 208 and 673 bytes, the inset 257.
- Two hairlines: the points whose q lands in a ring's 4 px light band.
  The map compresses that band to 0.3–1.8 px, in the light's own
  colour. They are the bright outline of the bowl.
- Each paint is a vertical gradient fitted per row to ictool, as the
  fills are: a band pixel is A + K·paint (two renders, band black and
  band white), so paint = (T − A)/K. Painted from the law alone (the
  flat's own backdrop sampled at q) the flat scores 1.99 without the
  hairlines, against 1.84 fitted: the glass is about 4 levels lighter
  along its top edge and 3 darker down its sides than in its middle,
  refraction or not, and the per-row fit takes that in.
- The person's fade is 1 − τ at its ten stops, and its fill is read
  only where nothing is bent (the head; the body deeper than R0). The
  fill's steps at the ring edges are gone (18 stops to 11).
- The head needs nothing: every q of every point in it stays in the
  inner disk (checked on each run; the script stops if that changes).

**A fault found on the way.** `material.py` fitted each fill, and
measured each fade's ceiling, against `build(parts, n, "shadow")`: the
flat up to the layer's own shadow. That render never contained the
shadow, because the `<use>` casting it points at a layer not yet in
the document. Under the person the backdrop was up to 24 levels
darker than the fit believed (99,736 px by more than 2; the inner
ring, 5), and the person's interior came out 3.5 too dark at the top
of the body. The layer now sits in `<defs>` for that render. The shade
keeps the bare backdrop: its constants and contact term were read on
it, and on the shadowed one the flat is 0.1 worse (1.96 against 1.87
without refraction). The 2026-12-07 entry's "under the layer's shadow"
described the intent, not the render.

**Scores** (audit, central RMSE at 256; the crop is the person's lower
body, x 404–620, y 640–932 of 1024, which the central 60% cuts off at
row 820, above the bowl):

| | before | fills on the shadowed backdrop | + refraction |
| --- | ---: | ---: | ---: |
| vs glass | 1.97 | 1.86 | **1.68** |
| vs store | 3.89 | 3.81 | **3.77** |
| lower body, at 256 | 4.23 | 4.03 | **2.03** |
| lower body, at 1024 | 5.38 | 5.21 | **3.72** |

Against glass by region at 1024 (whole canvas): the band, 3–26 px
deep, 7.09 → 2.76; the body's middle 2.93 → 1.70; the head 2.42 →
1.93; the body's edge, ±3 px, 12.43 → 12.19. The unrimmed flat reads
1.14 against the spec-off render (1.44). The file grows from 12.3 to
17.4 KB; two runs give the same bytes, and a rerun from fresh
ablations reproduces the committed file. Sheet: before, after and
glass at 256, and the person at 2× and 4×, rendered in headless
Chrome.

**Tried and not taken.** The person's old fade under the band (1.83
before the hairlines, but the bent edges at half their contrast and
the straight steps still in the fill). The old fade on the head only
(−0.02, for a kink in τ at the neck). The band above the person's own
shadow instead of beneath it (the same score once the paints are
fitted). The shade on the shadowed backdrop (above).

**What is left.** The bowl's top corners are sharper than ictool's
(the law ends with a kink at R0, and nothing is blurred); the
hairlines are crisper than the blurred ones in glass. The edges of
the three layers are still 60% of the central error: rim light and
shade, not refraction.

**Figma.** The band imports: `figma-svg.mjs` reports four masks (three
fades and the band) and the test asserts it. A fault that is not new
shows more with the measured fade: the .fig render of a fade-masked
layer is more transparent than Chrome's (the body, 19.9 RMSE before
and 27.9 now; 15.5 before with the shadows removed). The mask is a
white rect under a gradient of stop-opacities, imported as a
LUMINANCE mask, and the figures fit an alpha applied twice. Every
flat with a `-material-n-mask` has it. Not fixed here.

## The canvas rim on the flat shapes (measured 2026-12-08, `pipeline/shape-rim/`)

Every ictool render has a lit rim along the icon's OUTER edge. It is
not the groups' specular and not the two-band law above: it has its own
law, and since 2026-12-08 the two rounded flat shapes (`superellipse`,
`ios`) draw it. `square` does not.

**It is the canvas's, not the artwork's.** Six bundles as-is and with
specular off on every group (`ablate.mjs`; castbox, apple, spotify,
overcast, pocketcasts, youtube; Default and Dark): the 40 px frame band
differs by at most 10/255 where the interior differs by up to 112. An
icon that
is only a canvas fill, no groups at all, has the whole rim
(`plates.py`, 22 colours). A layer that covers the canvas edge, glass
or not, specular or not, gets the same rim on top of it (`bleed.py`: a
dark layer over a white canvas reads 40 − 19 at the side, 40 + 109 at
the top shoulder). So the reference is not an ablation but the plate's
own colour, and the rim belongs to the shape.

**The law** (1024 px; s = distance in from the outer edge; ψ = where
the edge point sits around the icon's centre, 0° top centre, 90° side,
180° bottom centre; `law.py`, off the gray-64 plate, which clips
neither way):

rim(s, ψ) = A(ψ) · P(s), added to every channel alike.

| s (px) | 0.5 | 1.5 | 2.5 | 3.5 | 4.5 | 5.5 | 6.5 | 7.5 | 8.5 | 9.5 | 10.5 | 15 | 20 | 30 | 38 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| top centre | +174 | +145 | +124 | +107 | +94 | +82 | +72 | +63 | +54 | +47 | +27 | +17 | +11 | +4 | 0 |
| bottom centre | +114 | +97 | +85 | +75 | +65 | +58 | +50 | +44 | +37 | +31 | +14 | +8 | +6 | +2 | 0 |
| side centre | −18 | −17 | −15 | −14 | −12 | −11 | −10 | −8 | −7 | −5 | 0 | 0 | 0 | 0 | 0 |

| ψ | 0° | 10° | 20° | 30° | 40° | 50° | 60° | 67.5° | 75° | 90° | 105° | 115° | 125° | 135° | 150° | 165° | 180° |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A | +173 | +161 | +138 | +106 | +70 | +40 | +15 | 0 | −10 | −21 | −13 | 0 | +17 | +41 | +80 | +104 | +117 |

1. **A band 10 px deep** (0.3125 of the 32-unit canvas, 2.5× the
   in-artwork band) with a hard inner edge. Inside it the profile is
   exponential, P(s) = e^(−(s − 0.5)/6.9), 1 → 0.27, the same at the
   top, the bottom and the sides. The light alone has a tail past the
   step: 0.16 of the edge value at s = 10.5, gone by 38.
2. **The amplitude follows position, not the edge normal.** Along the
   straight top run the normal never turns and the light still falls
   from 175 at the centre to 130 where the corner begins, then on down
   the corner without a break. Binned by ψ it is one smooth curve
   (separable fit residual ≤ 5.7/255 at the corner shoulder, ~1
   elsewhere). Light over the top (+173) and the bottom (+117), zero at
   67.5° and 115°, shade over the sides (−21): the opposite signs of
   the in-artwork law's bands sit on the same edges, but here both
   bands are INSIDE the silhouette and both follow one curve.
3. **Additive and neutral.** The same ±amount on black, white, gray,
   saturated and pale plates, in every channel, clipping at 0 and 255:
   black takes the whole light and no shade, white the shade and no
   light. No white switch (the in-artwork shade's exception is absent
   here) and no colour matrix. Saturated plates read a little more in
   the channels they lack (pure red: +191 G where a gray has +176): the
   sum is clipped in Display P3 before our P3 → sRGB conversion, as
   with the in-artwork shade.
4. **Dark is the same rim.** A Dark rendition without a dark fill
   paints the system canvas (22,23,24, lighter above) and puts the
   identical amounts on it (207 − 32 at the top centre, 22 − 19 at the
   side).

**The SVG form** (`shapes.<shape>.specularRim(size, idPrefix)` in
`packages/icons/src/core/shapes.ts`; drawn last inside the shape's
mask by `build-static.ts` and inside the clip by `<PlatformIcon>`):

- Four nested strokes of the shape's own outline, centred on it so the
  mask keeps the inner half: inner depths 3, 6.5, 10 and 26 px of 1024
  at opacities .352, .218, .208, .069. Three steps for the band, one
  for the tail. A stroke follows the outline exactly at any size, which
  an inset copy of a squircle path does not.
- Each ring is painted twice, through two radial gradients in user
  space: one centred on the top-centre point of the canvas, one on the
  bottom-centre point, radius 0.76 of the size. Distance from the top
  centre grows monotonically along the edge from the top centre to
  past the side's midpoint, so one gradient's stops ARE A(ψ) for the
  upper half: white for the light, black for the shade, with a doubled
  zero stop between so white never blends into black. The bottom twin
  does the lower half. The shade cross-fades between the two over
  82°–98°. Seven stops each.
- ictool adds and subtracts; source-over can only cover. White at
  alpha α adds α(255 − v), so no single α is right for every plate.
  For an additive ℓ·255 clipped at white, the least-squares α over a
  uniform backdrop is 1.5ℓ − 0.5ℓ³ (the same for the shade in black),
  and that is the mapping used, times one fitted gain.
- No filter, no blend mode, no image. Strokes and `<use>` are what
  `pipeline/outline-svg-strokes.mjs` already outlines for Figma;
  `figma-svg.test.mjs` takes a rimmed `-ios` icon through `.fig`: 8
  outlined strokes, 8 radial-gradient fills, no live stroke, pixel
  RMSE under the 2.5 bar.
- 1.9 KB per rounded static file: the 266 files grew from 1.86 MB to
  2.37 MB with the 133 square files unchanged.

**Constants.** The ring count was chosen on the plates (`sim.py`,
numpy composite against the 19 plates, edge band, mean RMSE, none
18.50): one ring 9.8, two 8.6, three 8.3, ten 8.1; three plus the tail
7.5. The residual is the alpha-for-additive limit, not the steps. The
gain was fitted on four real pairs and frozen (spotify, castbox,
youtube, apple; edge-band RMSE at 1024): .6/.7/.8/.9/1.0/1.1 → mean
7.11/6.03/**5.82**/6.09/6.67/7.54. Black and white plates want .7
(alpha equals the additive amount there), mid-tone plates 1.1.
`fit.py 0.8 0.02` prints the shipped constants.

**Results** (`score.py`: the built static flat with the rim and with
it stripped, against the light glass master; RMSE over pixels within
40 px of the master's edge and opaque on both sides; at 1024 / after a
4×4 box to 256):

| set | shape | none | rim |
| --- | --- | ---: | ---: |
| 4 training pairs | ios | 17.28 / 16.31 | **5.80 / 5.04** |
| 22 held-out pairs | ios | 19.26 / 18.17 | **5.68 / 4.85** |
| 12 pairs | superellipse | 15.12 / 12.48 | **9.71 / 7.99** |

None of the 38 is worse. Held out: overcast 18.57 → 8.35, pocketcasts
21.00 → 5.63, twitch 19.59 → 7.58, soundcloud 21.01 → 5.31, x 24.32 →
5.26, netflix 24.60 → 4.75, cashapp 26.13 → 7.97, icatcher 23.34 →
9.18, and the white plates (patreon, npr, listennotes) 2.16 → 0.63.

The superellipse gains less because its edge is not the master's:
its sides leave the frame sooner than the iOS mask's (6 px lower a
fifth of the side out from the top centre, 10 px at the shoulder), so
its rim,
which is on ITS edge as it must be, sits beside the master's there.
The audit shows the same (`audit-facet-drift.mjs --only <slug>
--reference glass`, which scores the superellipse): `central` is
untouched on all eight pairs run, as it must be (the rim ends 26 px in
and the crop starts 205 px in); `frame`, most of which is the two
masks' disagreement, reads spotify 12.91 → 13.09, castbox 11.41 →
10.47, youtube 15.17 → 15.19, apple 10.19 → 8.82, overcast 12.86 →
12.58, pocketcasts 11.25 → 10.37, soundcloud 12.31 → 11.80, netflix
11.70 → 11.40. The site's Compare view now draws the vector in the iOS
shape, the mask the glass wears, so the two rims register there.

**Small sizes.** The band is 0.31 px at 32 and 0.16 px at 16, so it
never resolves into a line. Averaged over the top pixel row at the
centre it is 17% white at 32 px and 8% at 16 px (1x), 11% and 6% along
the bottom, 1–2% black at the sides: a lift along the top edge, not an
outline. On a dark page it is what separates a black plate from the
background, as on the glass tile beside it (`sheet.py` draws the
comparison at 256, 32 and 16 px on both pages).

**Decision: on by default.** The rim is part of the two rounded shapes
in the static files and in `<PlatformIcon>`; `specular={false}` is the
React opt-out and `-square` the plain static file. No plain rounded
static file is kept. (Since the variants, below: the `flat` variant, `<id>-flat*.svg`
and `variant="flat"`, never draws it.)

**Not carried.** The tail's own angular lobe (it is wider than the
band's; the drawn tail borrows the band's). The P3 clip's extra
brightening on saturated plates. A backdrop-true rim (the additive
amount as a colour per plate, as the in-artwork shade does): the shape
does not know what artwork lies under its edge.

## Glass and flat variants: the markers (2026-12-08, `packages/icons/scripts/variants.ts`)

Every flat source (`platforms/<id>/icon.svg`) now ships in two variants.
**glass** (the default everywhere) is the source as it was: the artwork
plus the effects added on the ledger above to approximate Liquid Glass —
the in-artwork specular rims, the material shadows and translucency
fades, the shadows in the cutouts, Apple's drawn refraction, the plate
and layer fills refitted to glass renders — and, on the rounded shapes,
the canvas rim. **flat** is the same artwork without any of them and
without the canvas rim. Brand-authored shading stays in both. Many brand
guidelines forbid altering marks, and 62 of 115 active flats are
`official`; the flat variant is the one that leaves them as drawn.

**The markers.** Three attributes, on the elements that carry an effect:

| marker | glass variant | flat variant | used for |
| --- | --- | --- | --- |
| `data-variant="glass"` | kept | dropped, with its subtree | rim groups (`<id>-specular-<n>`), shadow `<use>`s, the refraction band |
| `data-variant="flat"` | dropped | kept | the brand fill a glass-fitted one replaced: a twin gradient `<gid>-flat` |
| `data-flat-<attr>="<value>"` | — | sets `<attr>`; an empty value removes it | `data-flat-mask=""` on a fade wrapper, `data-flat-filter=""` on a cutout-shadow wrapper, `data-flat-fill="url(#<gid>-flat)"` or a colour on a refitted fill |

Both variants strip the markers. glass is otherwise the source byte for
byte; flat also drops every resource (gradient, mask, filter, anything
in `<defs>`) that the source referenced and the flat no longer does.
String surgery, no DOM, so an unmarked source gives two identical
variants. A def is never marked: the pruning follows the references.

**Writing new effects.** `specular-flat.mjs` (rim group, shadow `<use>`,
cutout wrapper), `material-flat.mjs` (shadow `<use>`, fade wrapper) and
`apple-flat/material.py` (all of those, the refraction band, and a
flat-only twin of each fill it refits, taken from the rimmed flat before
the refit) emit the markers themselves. Anything added by hand takes
them by hand. A fill fitted to a glass render keeps the fill it replaced
as its flat fallback; that is the one kind of effect no heuristic can
see, so declare it when fitting.

**The one exception: Apple Podcasts' see-through person** (2026-12-08,
maintainer's call). Apple's flat is glass with the specular highlights and
shadows off but the refraction kept. Two flat-only pieces do it:
- Under the person, the refraction's own three fills, clipped to the
  whole body (`apple-person-body`) instead of the glass rim band: the body
  in `apple-refraction-outer` (the outer ring), the region above the
  notched shoulder line in `apple-refraction-inner` (the inner circle) and
  the foot's U in `apple-refraction-plate` (the plate). The refraction's
  two thin highlight outlines stay glass-only. The three gradients are
  listed in `brand-effects.json`.
- `apple-person-flat` is the glass person's own fill (`apple-person`)
  with the glass person's fade (`apple-material-3-fade`) baked in as
  `stop-opacity`, sampled at 17 stops over the fade's span (y 368–921 in
  the person's 1024 space). It is a plain translucent gradient, not a
  mask, so the Figma export stays exact.

`apple-flat/material.py` writes an opaque `apple-person-flat` and no
backdrop; rerunning it undoes this, so re-derive both afterwards.

**Validation.** `validate.mjs` derives the flat variant of every source
and fails on effect-looking markup that survives it: any `<filter>`, any
id naming a specular or refraction element, any `filter`/`mask`/
`clip-path` that points at an id naming a material, specular,
refraction, shadow, glow or baked effect (`pipeline/glass-markers.mjs`).
Brand-authored effects are listed in `pipeline/brand-effects.json` by
platform and element id, with the reason; a listed id the source no
longer has fails too.

**Outputs.** `codegen` writes `flatIconDataMap` beside `iconDataMap`,
only for the icons whose flat differs (ids prefixed `<id>-flat_` so both
variants can share a page); `getIconData(id, 'flat')` falls back to the
glass entry otherwise. `<PlatformIcon variant="flat">` never draws the
rim; `specular` stays the glass rim's switch. `build-static` writes
`<id>-flat.svg`, `<id>-flat-ios.svg` and `<id>-flat-square.svg` for
every platform, beside the unchanged `<id>.svg`, `<id>-ios.svg`,
`<id>-square.svg`. The variant precedes the shape: unsuffixed stays the
default, the shape stays the last modifier as it was, and the flat set
shares one `<id>-flat` prefix. `sync-web-assets.mjs` mirrors the whole
directory, so the site already serves `/flat/<id>-flat*.svg`.

**The audit.** Every active icon.svg with a filter, mask, or an effect
id, checked against the ledger and `git log` of the file (effects added
on 2026-09-19, b5aa3f9; 2026-10-21, 572dc03; 2026-12-06/07, 4305868,
e538925, 4a1db02, cf34844, 8339fc3, 9223414, 404e67b, 55ba76d, 4caaab1;
2026-12-08, c2fff77):

| platform (flatSource) | added by us — marked | brand-authored — kept |
| --- | --- | --- |
| apple (official) | 3 shadows, 3 fades, 3 rims, refraction band; ring 1, ring 2 and person fills refitted to glass (flat: the 079a580 material-off fills) | plate |
| overcast (official) | 2 shadows, 2 fades, 3 rims; plate gradient fitted to glass (flat: the bundle's P3 gradient) | |
| moonfm (official) | shadow, fade, 3 rims; plate gradient fitted to glass (flat: the developer's 255 → 236 gradient) | |
| tunein (official) | plate gradient fitted to glass (flat: the bundle's solid) | |
| castamatic (official) | 3 shadows, 3 fades, 2 rims | |
| xiaoyuzhou (official) | 2 shadows, 2 fades, 2 rims | |
| youtube (—), youtubemusic (drawn) | shadow, fade, cutout shadow, rim | |
| audible (official) | shadow, fade, rim | plate from the iOS icon |
| yoto (official) | shadow, fade, rim | the iOS icon's drop shadow and its knockout |
| castro, ivoox, listnr, pocketcasts, podcastapp, podimo, rss, sodes (official); kkbox, playerfm, podcastrepublic, radiothmanyah, rssradio, snipd (drawn); audacy, gaana, siriusxm (—) | shadow, fade, rim | |
| pandora (official) | layer-colour shadow, rim | |
| audiomack (drawn) | shadow, rim | |
| netflix (official) | 2 rims | the diagonal's shadow from the shipped stack |
| tidal (drawn) | fade, rim | |
| castbox (drawn) | rim | |
| icatcher (drawn), podhome, wavlake (official) | fade | |
| antennapod, gpodder, jiosaavn (official); queue (drawn); tunestr (—) | — | AntennaPod's shadow, gPodder's mascot blur, the store halo, Queue's emboss and inner shadow, Tunestr's filters |
| kofi (official); airshow, podcastparrot (drawn) | — | Ko-fi's own mask; the tracer's masked region stacks (`trace-flat/` traces the bundle layer over the declared plate, not the glass render) |

35 sources marked; 20 of them `official`. Netflix is the judgment call:
its shadow gradient carries the shipped stop-opacities × 0.353, ictool's
luminance of the mask colour, which is how the developer's own stack
renders in Icon Composer and on the store; it is kept as the brand's.

**Verification.** Glass: the 35 marked sources render identically to
the unmarked ones in headless Chrome at 256 and 32 px (max channel
difference 0), the 414 glass static files and `iconDataMap` are byte
identical to the build before the variants, and `sourceVariant(src,
'glass')` equals the old source for all 138. Flat: each marked source's
flat against the same file as it stood before its first effect commit
(Chrome, 256 px): 27 of 35 are pixel-identical (max 0). The rest differ
by later brand changes, not by effects — audible's plate from the iOS
icon (RMSE 3.95), castro's stale baked glow dropped (8.68), icatcher's
and podcastrepublic's plates moved to their declared fills (9.03, 10.15),
radiothmanyah re-registered (6.71) — and kkbox, listnr and tidal arrived
with their fades, so they have no earlier version. The flats total
106 KB against the glass sources' 262 KB for the 35.

**Not done.** `build-svg-icons.mjs` still splits the raw icon.svg into a
`flat-svg-split` bundle. Today's bundles predate the effects, but a
rebuild would hand ictool our rims and shadows on top of its own; it
should read `sourceVariant(svg, 'flat')`. Untested here: no ictool on
this machine.

## Subscribe on Android: the 3D Android head in Liquid Glass (2026-12-08)

The bundle's one layer (`SubscribeonAndroid.icon/Assets/icon.svg`) is now
Google's 3D Android head,
<https://developer.android.com/static/images/brand/android-head_3D.svg>,
in place of the flat head; the flat `icon.svg` is unchanged. The 3D
file's mask silhouette is the flat head's outline (aspect 1.718 vs
1.716), so it is placed by matching bounding boxes:
`translate(-.029 13.2818) scale(32/430)` on the white plate. Ids are
prefixed `aw3d-`. One fix for ictool: the five masks are
`mask-type:alpha` but filled `#34A853`; CoreSVG reads them as luminance
masks, which rendered the head at about half opacity (pale mint), so the
mask shapes are filled `#fff` (identical under alpha masking). ictool
renders the file's 27 blur filters and blend modes. Source
`official-svg`; the engine recipe was rebaked (RMSE 2.07, was 1.55 for
the flat head). The Android robot is Google's work, shared under
CC BY 3.0.

## Social app icon stacks (2026-12-08)

`ipatool` downloaded the current iPhone IPAs on 2026-12-08. Decant host
mode (`00d10ad`) extracted each primary `IconImageStack` from `Assets.car`.
The scratch copy of `build-icon.py` used frame size divided by the layer's
natural PNG dimensions or SVG viewBox for its scale. The light renders
match the width of the corresponding App Store mark within one pixel at
1024 px. See the [iOS stack provenance](../docs/social-platform-icons.md#ios-icon-stacks)
for build numbers, IPA timestamps, and foreground measurements.

| Platform | IPA version | App Store ID | Stack and outcome |
| --- | --- | --- | --- |
| Bluesky | 1.139.0 | 6444370199 | `ios_icon_default` has a shaded butterfly PNG over a blue automatic gradient and a gray dark gradient. The adopted stack preserves the baked shading and the disabled glass setting on the bitmap. The recipe builder skips the PNG. |
| Mastodon | 2026.08 | 1571998974 | `AppIcon` has a glass SVG mark and a dark and tinted glass PNG, with a purple light fill and a gray dark fill. CoreSVG omitted the SVG's inherited white fill on export. The decanted SVG restores it from the matching release source. The recipe builder skips the PNG. |
| Threads | 458.0.0 | 6446901002 | `Prod` has one glass SVG glyph with specular lighting over a black automatic gradient and a gray dark fill. The recipe scored 4.27 RMSE, above the 3.00 adoption limit. |
| Instagram | 458.0.0 | 389801252 | `Prod` has a glass PNG gradient layer for light appearance and two glass glyph layers. Light and tinted use the white SVG, and dark uses an SVG embedding the gradient glyph bitmap. The recipe builder skips the PNG. |

Against the App Store artwork, Bluesky's Default render improved from 68.52
to 14.53 RGB RMSE on the central 768 × 768 px crop of the 1024 px images
in sRGB.

All four bundles use `source: decanted` and carry their shipped dark
specializations. `build-assets --only` refreshed their Default renders and
hashes. The old Bluesky, Mastodon, and Threads recipes were retired with the
bundles they rendered.

## Shipped iPhone icon audit and Overcast shadows (2026-12-08)

`ipatool` fetched the current iPhone IPAs for the seven apps below. The
primary icon names come from `CFBundlePrimaryIcon` in each app's
`Info.plist`. `assetutil -I` found `Icon Image` records and PNGs for those
iPhone icons. WhatsApp's separate watchOS catalog also has an
`IconImageStack` with the same name. LiSTNR's version comes from the
[Australian App Store](https://apps.apple.com/au/app/listnr/id1462845202).

| Platform | Version (build) | Shipped icon | Outcome |
| --- | --- | --- | --- |
| WhatsApp | 26.47.74 (1129600208) | PNG `AppIcon` on iPhone, layered `AppIcon` on Watch | Kept the vector iPhone bundle. |
| PeerTube | 3.0.0 (38) | PNG `AppIcon` | Kept the vector bundle. |
| Venmo | 26.27.0 (7) | PNG `AppIcon` | Kept the vector bundle. |
| Rumble | 2.31.0 (937) | PNG `AppIcon` | Kept the vector bundle. |
| LiSTNR | 4.48.0 (App Store listing) | Unverified | Not downloadable from the configured storefront (AU-only, 4.48.0). Kept the existing bundle and flat. |
| Cash App | 5.81.0 (5810139) | PNG `AppIcon` | Kept the vector bundle. |
| Facebook | 590.0.0 (1133932202) | PNG `Icon-Production` | Kept the vector bundle. |
| Twitch | 32.4 (263380538299241667) | PNG `TwitchAppIcon` | Kept the vector bundle. |
| Overcast | 2026.8 (existing decant) | Layered `AppIcon` and `AppIconDark` | Refit the SVG glass variant's two shadows to the existing master and retained all three rims. |

Overcast's shadow fit uses each group's own ictool shadow-off ablation
and the SVG group's rendered alpha. For the waves, fit the cast shadow
on the cream circle. For the tower and circle, include the group's 90%
opacity in the alpha. A Gaussian drop shadow fitted to each ablation
gives `dy 33, σ 18, a .059` for the waves and `dy 32, σ 10, a .067`
for the tower and circle, in 1024 px units. In Chrome the shadow delta
error falls from 0.588 to 0.566 and from 0.789 to 0.708 RGB RMSE outside
the respective edges. Central `audit-facet-drift` RMSE falls from 3.79
to 3.70. The existing master scores 2.47 against the App Store artwork.
All 27 plain flat files across the nine platforms and three shapes are
byte-identical after rebuilding the icons package.

### Group shadows for vector bundles of shipped PNG icons

WhatsApp, PeerTube, Venmo, and Rumble use the Default App Store artwork
as the material reference. The first shadow grid tested both kinds at
opacity .05, .15, .30, .50, .75, and 1.00. Group shadows affected the
render once glass was enabled on the glyph. Finer opacity steps and
specular and translucency passes gave the following settings.

| Platform | Group shadow | Specular | Translucency | Liquid Glass ↔ App Store RMSE |
| --- | --- | --- | --- | --- |
| WhatsApp | neutral .525 | on | .03 | 6.70 → 2.08 |
| PeerTube | neutral .50 | off | off | 5.49 → 3.45 |
| Venmo | layer-color 1.00 | on | .03 | 4.93 → 1.95 |
| Rumble | layer-color .575 | on | .05 | 4.72 → 2.28 |

PeerTube's three colors sit in separate glass layers within one shadow
group. The single-layer candidate scored 3.43 against the store and
14.86 in the recipe bake. The split recipe scores 1.63. Venmo moves the
blue plate to the canvas so the glyph can cast a shadow. Rumble replaces
the baked shadow with a group shadow.

The SVG glass variants carry the fitted shadows and visible rims.
WhatsApp also samples the canvas gradient from its Default render.
The three plain flat shapes for all four platforms compare byte for byte
with their previous exports. To reproduce the recipe bakes, add
`--lm-res 512 --fit-glass-gradient` for WhatsApp and `--lm-res 256` for
Venmo. PeerTube and Rumble use the default bake settings.

#### Rumble glass SVG refit (2026-12-09)

The Liquid Glass master’s shadow peaks about 24 px below downward-facing
edges of both the mark and the play cutout. A single contour-cast shadow
fits both profiles with 12 px and 17 px blur stages, a 31 px downward
offset, and a `#407d03` tint. This uses the same filter chain as Apple
Podcasts, which the Figma importer approximates with a blurred copy.
`specular-flat.mjs` regenerated the rim from the resolved mark path. The
4.2 px light and inside-shade bands taper through narrower 1.3 px light
and 2 px shade bands, with cross margins of about 1 px. Central RMSE
against the master fell from 1.99 to 1.19 and full-frame RMSE from 15.03
to 15.00. All three plain flat exports match byte for byte.

## Rule: a redraw may replace official paths when it scores better (2026-12-08)

Maintainer's call. Official vector paths no longer have to ship verbatim
when the shipped app icon draws the mark differently (Patreon's App Store
blob has a different contour; Substack's bookmark is taller, with a
deeper notch). A measured redraw fit against the shipped artwork may
replace them whenever it lowers the store RMSE
(`audit-facet-drift.mjs --reference store`, and `glass-store` when the
bundle changes too). The flat and the bundle stay on the same drawing,
and the redraw ships `flatSource: "drawn"`. Tracing by eye remains out;
the playbook is `.claude/skills/icon-to-flat-svg`, "Redrawing to match
the shipped icon".

## Guard: every specular glass layer gets its rim (2026-12-08)

`validate.mjs` now fails when a bundle has specular on a visible glass
layer in the Default appearance (`pipeline/specular-rim-check.mjs`, the
same reading as `audit-facet-drift.mjs`'s `glassLayers()`) and the flat
carries no `<id>-specular-<n>` rim from `specular-flat.mjs`. A platform
without one must be listed in `pipeline/specular-exceptions.json` with the
reason; entries that stop applying fail too. Specular on a non-glass layer
(podcastparrot, tunein) does not count — ictool draws nothing there.
Instagram, Mastodon, and Threads cleared the 0.05 central RMSE gate
against the Default master and passed visual review. Their SVG rims
apply to the glyphs and are stripped from the plain flat variants.

## Cash App, Facebook, Twitch, and LiSTNR glass shadows (2026-12-08)

We swept neutral and layer-color shadow opacities from 0.125 to 1, then
refined the closest fits with specular and translucency trials. The glyph
layers use glass with specular lighting. Twitch's white face has its own
group with specular, shadow, and translucency off. This preserves both
glyph colors in the recipe and costs 0.005 RMSE against the App Store
compared with the best single-layer trial.

| Platform | Bundle shadow | Translucency | SVG shadow (dy, σ, opacity) | Liquid Glass vs. App Store |
| --- | --- | ---: | --- | ---: |
| Cash App | layer-color 1 | 0.035 | 38, 20, 0.080 | 4.40 → 2.10 |
| Facebook | layer-color 1 | 0.055 | 30, 22, 0.079 | 4.23 → 1.99 |
| Twitch | layer-color 0.26 | 0.05 | 30, 22, 0.086 | 3.42 → 1.89 |
| LiSTNR | neutral 0.375 | 0.24 | 40, 20, 0.053 | 4.63 → 4.53 |

The SVG shadows use black floods fitted to shadow-off renders. Their
offsets and blur widths are in 1024 px units. The marked glass effects
leave all 12 plain static SVGs byte-identical. Facebook's Dark and Tinted
renders also match their baselines. Rebakes used `build-recipes.mjs
--rebake --lm-res 256 --only <id>` for Cash App, Twitch, and LiSTNR, and
`--lm-res 512` for Facebook. All four recipes cleared `--adopt 3`.

## Five App Store background checks (2026-12-08)

All five listing PNGs have transparent corners. Plate fits used opaque
sRGB pixels at least 45 px inside the icon edge, with each glyph and its
shadow masked out at 1024 px.

- RSSRadio and KKBOX have two-stop vertical ramps with roughly 10% held
  at the top and bottom. The listings have a steeper ramp than the
  previous canvases. Both SVG variants and the Default bundles now use
  the measured ramps. The canvas also supplies the Dark glyph tint.
- Global Player's five-stop diagonal put both bright lobes on the same
  axis. A three-stop vertical base plus three elliptical radial gradients
  restores the upper-left and lower-right bright lobes and the lower-left
  shade. Both SVG variants and the bundle's plate layer carry the fit.
  The bundle adds one encoded red level to the stops to account for the
  difference between the CoreSVG and browser renders.
- Podcasts Tracker's developer vector and our bundle use the Android
  45° purple ramp. The iOS plate is solid `#984BF6`, with a smaller
  tower and a hard diagonal shadow. Yoto's older iOS ramp has a dip and
  rebound around 56–71% height. The current listing uses solid
  `#F45134` behind a smaller face. A plate-only swap brought the bare
  canvas closer in each case but raised central bundle-to-store RMSE
  from 61.36 to 62.04 and from 46.65 to 47.40, respectively.

| Platform | SVG Default vs. master | SVG Default vs. store | Master vs. store | Exposed plate, master vs. store |
| --- | ---: | ---: | ---: | ---: |
| RSSRadio | 1.98 → 1.92 | 5.92 → 5.60 | 5.67 → 5.39 | 3.22 → 1.06 |
| Global Player | 0.78 → 0.70 | 5.04 → 3.75 | 5.03 → 3.81 | 8.49 → 1.38 |
| KKBOX | 2.29 → 1.92 | 3.27 → 2.81 | 2.88 → 2.43 | 3.20 → 1.75 |

Global Player's recipe rebaked at 1.54 RMSE and cleared `--adopt 3`.
RSSRadio and KKBOX rebaked at 4.31 and 4.93 with the default settings,
and 3.51 and 3.15 at `--lm-res 512`. Both beat their previous recipes
(4.28 and 4.9), which were already above 3.00, so the `--lm-res 512`
recipes were adopted with `--adopt 4` rather than retired.

### Podcasts Tracker's current iPhone icon (2026-12-08)

Version 17.0 (build 202611111339) ships the 1024 px `appiconItunesArtwork.png`
in `Assets.car`. The primary `appicon` has no layered stack. A uniform
fit of the existing white tower paths to the PNG gives a 487 × 683 px
mark at (267, 195) on the 1024 px canvas. The measured `#8040D0` shadow
projects down and left at 45° to the canvas edges over a solid
`#984BF6` plate. It stays in both SVG variants. The rebuilt
`flat-svg-split` bundle separates the tower from the brand shadow.
Specular lighting on the tower matches the listing's edge shading and
the SVG rim is glass-only.

Central RMSE drops from 1.61 to 1.22 for SVG vs. master, 61.58 to
2.27 for SVG vs. App Store, and 61.36 to 2.14 for master vs. App
Store. The split recipe scored 4.10 at the default lightmap resolution
and 2.81 at `--lm-res 512`. The 512 bake cleared `--adopt 3`.

### Yoto's current iPhone icon (2026-12-08)

Version 4.5 (build 23690) ships the `Yoto` icon stack. The decant keeps
the shipped SVG, group settings, and light and dark colors. The
assembly reads the catalog Color records as solids and places the
327 × 319 px SVG at the extracted 654 × 638 px frame centered on the
canvas. The bundle registers the shared square platform. The flat uses
the verbatim white face path on the measured solid `#F45134` plate.
The old baked shadow is absent from the current artwork.

Central RMSE drops from 3.17 to 0.82 for SVG vs. master, 47.27 to
0.57 for SVG vs. App Store, and 46.65 to 0.81 for master vs. App
Store. The recipe scored 1.67 at the default lightmap resolution and
1.43 at `--lm-res 512`. The 512 bake cleared `--adopt 3`.

### LinkedIn's iPhone icon (2026-12-08)

The iPhone IPA (`com.linkedin.LinkedIn`, version `2026.1203.1359`,
build `9.32.6313`) ships a PNG `AppIcon`. We fitted the dot, stem, and
letter contours to its 1024 px marketing rendition and kept its white
and `#0A66C2` in the plain SVG. The `flat-svg-split` bundle uses Default
glass and specular lighting, 0.255 translucency, and a 0.90 layer-color
shadow. The glass SVG variant adds the rim, translucency fade, and a
shadow measured from the master (40 px down, σ 20 px, opacity 0.074).

Central RGB RMSE went from 1.39 to 1.89 for SVG vs. master, 10.56 to
2.25 for SVG vs. App Store, and 10.87 to 2.12 for master vs. App Store.
The recipe scored 4.24 at the default resolution and 2.68 at
`--lm-res 512`. The 512 bake cleared `--adopt 3`.

### Patreon's current iPhone icon (2026-12-08)

Version 126.50.0 (build 278560) ships the 1024 px `AppIcon.png` in
`Assets.car`. The primary icon has no layered stack. The
`flat-svg-split` bundle keeps the earlier contour fit and gives the
Default glyph specular glass, a `#F8F8F8` fill, and 0.23 translucency
over the black canvas. The SVG glass variant samples the glyph's
interior ramp from the render and adds its rim. The plain SVG exports
are byte-identical.

Central RMSE is 0.99 → 1.20 for SVG vs. master, 12.19 → 2.64 for SVG
vs. App Store, and 12.18 → 2.49 for master vs. App Store. The default
recipe bake scored 2.36. The adopted `--lm-res 512` bake scored 1.92
(previous recipe 2.08).

### YouTube's current iPhone icon (2026-12-08)

Version 21.49.5 (build 21.49.5) ships the 1024 px
`logo_youtube_2024_q4_color_1024pt_1x.png` in `Assets.car`. The
primary icon has no layered stack. Separate fits to the App Store
PNG's half-contrast edges shorten the red plate by about 4 px and move
the play cutout's left edge about 5 px to the right at 1024 px. Both
facets use that geometry (`flatSource: "drawn"`). The
`flat-svg-split` bundle gives the Default red layer a `#FF0A38` fill
and 0.215 translucency. The SVG glass variant samples the red ramp and
rebuilds the rim from the updated geometry. The plain SVG uses brand
red `#FF0033`.

Central RMSE is 3.04 → 2.85 for SVG vs. master, 12.23 → 3.20 for SVG
vs. App Store, and 11.60 → 1.79 for master vs. App Store. The default
recipe bake scored 3.36. The adopted `--lm-res 512` bake scored 2.65
(previous recipe 3.66).

## Playapod, Goodpods, and Hark iPhone artwork (2026-12-09)

The primary icon catalogs contain PNGs and no `IconImageStack`. Each
1024 px Default rendition matches its refreshed App Store PNG pixel
for pixel in sRGB. The listings are legacy squares. The review diff
excludes the 4% canvas rim band, as in `/dev`.

| Platform | iPhone version (build) | Catalog artwork |
| --- | --- | --- |
| Playapod | 2.6 (2602) | `AppIcon` → `ios-marketing.png` |
| Goodpods | 5.12.0 (1006) | `AppIcon` → `AppIcon-512@2x.png` |
| Hark | 1.8.3 (11013) | `HarkAppIcon` → `ItunesArtwork@2x.png`, `Icon-Dark-1024x1024.png` |

- Playapod replaces the earlier symmetric redraw with the shipped reel.
  Least-squares circles fit the roughly 800 px disc (previously 810 px),
  inner ring, axle, and three dots. Cubic splines fit the three slots
  and the tabbed hub to the PNG's half-coverage edges. One white path
  with cutouts keeps the bundle's automatic Dark tint.
- Goodpods keeps the measured `#FCDB00`, `#333333`, and white. The
  headphone mark and rays are about 8 px shorter at the same width.
  Cubic splines follow the measured outlines, including the white
  band and ear cups. The derived Dark uses those contours with the
  white band and ear cups punched out of the outline.
- Hark fits three semiellipses to the PNG's exposed edges. The gold arc
  is about 299 px tall at its measured width, down from 313 px. The
  light plate is `#F2E8DF`. A second glyph asset fits the shipped Dark
  PNG's smaller, offset arcs and restores its `#9E3218` outer arc.
  Dark central RGB RMSE at 1024 px drops from 5.34 to 0.83.

The SVGs and bundles use the same Default artwork. The canvas rim and
group material settings are retained. At 1024 px, after excluding the
rim band and 3 px around artwork edges, master-to-store RMSE is 0.49
for Playapod, 1.05 for Goodpods, and 0.93 for Hark.

| Platform | SVG vs. master | SVG vs. store | Master vs. store | Recipe 128 / 512 |
| --- | ---: | ---: | ---: | ---: |
| Playapod | 0.59 → 0.63 | 25.98 → 1.34 | 25.99 → 1.38 | 3.08 / **2.31** |
| Goodpods | 1.29 → 1.32 | 17.05 → 2.82 | 16.92 → 3.07 | 2.40 / **2.15** |
| Hark | 1.12 → 1.04 | 5.22 → 0.51 | 5.37 → 1.08 | 1.48 / **1.20** |

All three `--lm-res 512` recipes cleared `--adopt 3`.

### Five iPhone icon matches (2026-12-09)

- Deezer 11.28.1 (build 11.28.1.1) ships 1024 px Default and Dark
  `AppIcon` PNGs. The Default heart spans 606 px, begins about 100 px
  higher than the previous heart, and sits above the white wordmark.
  Both contours come from the Default PNG. Dark keeps the shipped
  heart-only composition.
- Podurama 7.0.4 (build 7.0.4.1) ships a 1024 px marketing PNG.
  The fitted iOS white mark is about 496 × 591 px with its top-left at
  (329, 180). The diagonal plate remains a separate SVG layer. The
  closest Default trial uses specular glass with translucency and
  shadow off. The glass SVG carries the rim.
- Parasocial 2.4.3 (build 391) ships an `AppIcon` stack with a blue
  capsule and three columns of dots. The decant preserves its SVG
  geometry, fills, 0.5 translucency, and neutral shadow. The assets'
  18-unit viewBoxes map to the 1024 px canvas. The glass SVG carries
  the measured vertical color ramps and a rim for each layer.
- Metacast 1.31.0 (build 971) ships a 1024 px marketing PNG. A uniform
  0.8753× fit and center-relative translation of (2.92, 21.16) px
  register the existing mark to the PNG. Both facets use the
  `#FF2D55` mark and `#191B1D` plate.
- Pocket Casts 8.26 (build 8.26.0.2) ships a single-layer `AppIcon`
  stack. The decant restores the native 727 px glyph and red canvas,
  with 0.3 translucency and a 0.5 neutral shadow. The SVG keeps the
  authored glyph ramp and adds a glass-only fade, rim, and shadow.

Central RGB RMSE and recipe bake scores

| Platform | SVG vs. master | SVG vs. App Store | Master vs. App Store | Default bake | Adopted 512 bake |
| --- | ---: | ---: | ---: | ---: | ---: |
| Deezer | 0.97 → 1.00 | 105.95 → 2.78 | 105.88 → 2.94 | 2.94 | 2.61 |
| Podurama | 0.94 → 1.25 | 71.83 → 2.61 | 71.84 → 2.85 | 2.81 | 2.15 |
| Parasocial | 0.85 → 2.43 | 67.78 → 2.50 | 67.86 → 1.29 | 5.62 | 2.89 |
| Metacast | 0.67 → 0.64 | 56.50 → 0.52 | 56.42 → 0.64 | 1.89 | 1.71 |
| Pocket Casts | 1.91 → 2.33 | 52.05 → 2.35 | 52.35 → 1.29 | 4.14 | 3.10 |

Parasocial's 512 bake scored 4.67 with the standard material fit and
2.89 with `--fit-glass-gradient`. Pocket Casts' 3.10 beat its previous
3.88 recipe. The other four adopted recipes scored below 3.00.

### Intentional deviations from the App Store (2026-12-09)

The maintainer keeps Deezer and Podurama on their earlier artwork, which
differs on purpose from the current iPhone icons. Deezer stays heart-only,
without the "DEEZER" wordmark under a raised heart: the heart is strong on
its own, and Podlink already names every platform. Podurama keeps its
larger glyph and earlier shading, because its current official artwork
looks defective. The .icon audit of 2026-12-08 matched
both to the store (commit 0daf966). Those changes were reverted, so
their high Liquid Glass vs App Store scores are expected. Audits should
skip both platforms and leave them unchanged.

**PayPal and Podcast Addict adopt Liquid Glass (2026-12-09).** Neither
store icon uses it, so their store scores rise by design; audits should
skip both. Scores are central RGB RMSE at 256 px.

- **PayPal:** two glass P layers over the navy plate, specular on, layer-color shadow at 1. The upper-left P sits on top (assets `upper-p.svg`, `lower-p.svg`) with 0.5 translucency, so the lower P shows through it and its stem fades toward the plate; the lower P is opaque. The flat keeps the brand stack, lower P on top. Master vs App Store 3.13 → 20.88; glass SVG vs master 2.70; recipe 2.87 (512).
- **Podcast Addict:** the long-shadow layer is gone; the white glyph is glass with specular, a neutral 0.75 shadow and 0.4 translucency, which warms its lower half toward the plate. The flat variant keeps the long shadow. Master vs Play Store 14.09 → 27.35; glass SVG vs master 2.60; recipe 3.78 (512).

Translucency sweep (2026-12-09). All seven bundles on this page and the
next were rendered at 0, 0.2, 0.4, 0.6 and 0.8. The effect is a vertical
blend toward the backdrop, near 0 at the top of the group and 0.75–0.95×
the value in its bottom tenth; on a black plate that reads as the mark
darkening downward, on a colored plate as the plate's color rising
through it. Every mark stayed legible at 64 px through 0.6, so each now
carries 0.4 (PayPal's upper P 0.5), with fill changes only where they
kept the top of the mark at its old brightness. In the glass SVGs the
translucency is a luminance fade read from the render
(`material-flat.mjs measure`), and the rim light fades with it where that
scored better. Recipes bake worse with translucency (the engine's
translucency is approximate), so each took the better of the 512
lightmap with and without `--fit-glass-gradient`.

**Castro (2026-12-09).** The baked glow and shadow stacks are gone
from the Dark and Tinted assets. The maintainer does not prioritise those
appearances. Default already rendered from the shadow-free
`light-material.svg`, so it is pixel-identical (RMSE 0 against the
previous render, 1.97 full-frame against the store, unchanged). Dark now
uses Icon Composer's chromatic shadow at 0.34 behind a grey caster
layer. Its shadow-region RMSE is 3.94 against the old baked shadow,
against 5.08 with no shadow. Tinted renders without the glow: full-frame
RMSE 10.15 for Tinted Light and 7.14 for Tinted Dark against the old
renders. That is expected; don't restore the stacks. The bundle shrank
from 79 KB to 11 KB. Default changed later: translucency 0.26 → 0.4 on 2026-12-10 (see
"Translucency on Audacy, Audiomack, Castbox, Castro, and Gaana" below).

**Audible (2026-12-09).** Icon Composer now draws the Default chevron
shadow in place of the baked glow in the iPhone 4.83.1 PNG. In the
`glass-store` sweep, `layer-color` at 1.04 scored 5.8123 central RMSE,
`neutral` at 0.52 scored 5.8165, and the shadow-off control scored 8.0234.
The shipped value is clamped to `layer-color` at 1.0, the top of Icon
Composer's range (5.82 central, a 0.01 difference).
The glass SVG fits the new shadow with a black flood at 0.102 opacity,
a 36 px downward offset, and a 16.26 px Gaussian blur at 1024 px.
`icon.svg` shrank from 53,382 to 7,775 bytes and `plate.svg` from 46,360
to 409 bytes. The plain static SVGs match byte for byte, and the Dark
renditions match pixel for pixel. The adopted 512 px recipe scores 2.62
against the new master, up from 2.31 against the previous master.

| Audible RGB RMSE at 256 px | Central crop | Full frame |
| --- | ---: | ---: |
| Glass SVG vs. master | 2.12 → 2.24 | 11.62 → 11.62 |
| Master vs. App Store | 2.62 → 5.81 | 2.16 → 4.00 |
| Glass SVG vs. App Store | 3.32 → 6.25 | 11.52 → 12.03 |

**Anytime Player, Snipd, and Tunestr (2026-12-09).** These three bundles
use SVG layers from the catalog's flat artwork. All nine plain static
SVGs for the three platforms rebuilt byte for byte.

- **Anytime Player** uses the measured ring and play mark as one stencil
  with white Default and orange Dark layer fills. The glass SVG drops
  the 1.5 px blur that imitated the raster edges.
- **Snipd** keeps the two half-disc silhouettes and fits their SVG
  gradients to renders of the decanted PNG layers. Icon Composer draws
  their specular rims and neutral 0.5 shadows, with 0.35 front and 0.44
  back translucency. The glass SVG has a regenerated rim for each lobe.
- **Tunestr** separates the plate, record, and note. Two radial opacity
  gradients reproduce the broad shadow that CoreSVG drops from the
  original filters. The note and record use solid underpaint to retain
  their saturated dark ends through CoreSVG's gradient stop clamping.
  The glass SVG uses colors fitted to that render. Tunestr has no App
  Store ID. Its new master scores 5.91 against the previous browser-based
  master.

Asset and source SVG sizes are in bytes. Facet and store scores are
central RGB RMSE at 256 px. Recipe scores are the adopted 512 px bakes.

| Platform | Bundle Assets | `icon.svg` | Glass SVG vs. master | Master vs. App Store | Recipe |
| --- | ---: | ---: | ---: | ---: | ---: |
| Anytime Player | 244,404 → 3,038 | 1,980 → 1,531 | 0.71 | 0.12 → 4.07 | 2.51 |
| Snipd | 132,217 → 1,763 | 8,856 → 7,774 | 2.97 | 1.39 → 2.35 | 2.50 |
| Tunestr | 444,722 → 11,292 | 6,970 → 11,778 | 1.88 | — | 2.23 |

**SVG-only bundles for Pandora, Airshow, Xiaoyuzhou, and Podcast Parrot (2026-12-09).**
These four bundles use editable SVG layers and retain their App Store IDs.

- Pandora keeps the brand-kit P contour. The shorter wave paths and linear
  gradients fit the App Store and plain palettes separately. The bundle
  uses colored SVG paint and a separate shadow made from offset contours.
  Rendering the multicolored mark as one native glass layer averaged its
  colors in the procedural recipe. The plain SVG shares the smaller wave
  geometry and keeps its own palette.
- Airshow keeps the balloon silhouette, alternating panels, and basket
  from the measured drawing. Fewer linear gradients soften the folds and
  highlights in both SVG variants. Icon Composer still supplies the
  purple Default plate and gray Dark plate.
- Xiaoyuzhou keeps the catalog orbit paths, glass, specular lighting,
  refraction, and shadows. The concentric rings and painted Dark layers
  use the measured vector geometry from `572dc03` with fewer gradient
  stops. The plain SVG is pixel-identical. The glass SVG retains both
  foreground rims and the blurred rear orbit, with fewer globe overlays.
- Podcast Parrot keeps the measured parrot contours and simplifies the
  body and feather gradients in both SVG variants. Its Default glyph
  remains non-glass and its Dark and Tinted glyphs use native glass.

The Airshow and Podcast Parrot PNG inputs for the earlier trace runs live
in Git history at `f535340`. Sizes below are in bytes. The two facet
comparisons use the central 60% crop at 256 px. The last column is the
adopted 512 px lightmap recipe's visible RGB RMSE against the new master.

| Platform | Bundle Assets before → after | `icon.svg` before → after | Glass SVG vs. master | Master vs. App Store before → after | Recipe |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pandora | 659,795 → 16,038 | 54,084 → 14,997 | 4.17 | 1.37 → 8.52 | 2.08 |
| Airshow | 815,374 → 13,881 | 36,641 → 14,629 | 2.00 | 1.12 → 6.82 | 1.98 |
| Xiaoyuzhou | 2,677,583 → 18,002 | 24,780 → 14,786 | 4.39 | 1.67 → 1.67 | 2.18 |
| Podcast Parrot | 693,331 → 11,328 | 19,192 → 11,690 | 1.34 | 2.38 → 4.33 | 1.63 |

Xiaoyuzhou used `--fit-glass-gradient` for the globe's measured color
ramp. Its 512 px rebake with a single glass color scored 4.82.

**All-vector bundles (2026-12-09).** Four bundles replace raster layers
with SVGs. The source is `flat-svg-split`, and each bundle retains its
App Store ID.

- **Instagram** uses fitted linear and radial gradients for the Default
  plate and Dark glyph. The Default glyph uses a warm fill, translucency,
  and a neutral shadow. Dark keeps its specular lighting. The plain SVG
  uses its own compact plate fit, within 2.13 central RGB RMSE of the
  previous plain SVG at 400 px.
- **Bluesky** registers the butterfly's lower wings to the App Store
  silhouette and shades the mark with mirrored radial gradients over a
  blue base. A separate radial-gradient layer supplies the soft shadow on
  the Default and Dark canvases. At 1024 px, 2× wing crops show smooth
  falloff. Across 857 inward edge normals, the 99th-percentile absolute
  red-channel second difference is 0.49 levels, compared with 0.98 for
  the App Store and 5.75 for the earlier stacked-contour trial. All three
  plain static SVGs rebuild byte for byte.
- **Mastodon** uses the shipped Default silhouette for every appearance,
  with a declared purple Dark fill. The Default master scores 0.10 RGB
  RMSE against the previous master over the central crop at 1024 px.
- **Queue** retains the measured Q and its blue sweep. A cutout glass
  plate casts the inset shadow in place of the painted emboss.

Sizes are bytes. The two facet columns use central RGB RMSE at 256 px.
The 512 px lightmap recipes are scored against their 1024 px masters.

| Platform | Bundle Assets, before → after | `icon.svg`, before → after | Glass SVG vs. master | Master vs. App Store, before → after | Recipe RMSE |
| --- | ---: | ---: | ---: | ---: | ---: |
| Instagram | 1,925,036 → 14,426 | 25,263 → 14,851 | 4.38 | 1.45 → 7.69 | 2.93 |
| Bluesky | 923,953 → 25,859 | 3,693 → 13,272 | 1.48 | 0.77 → 2.51 | 1.51 |
| Mastodon | 286,499 → 1,892 | 7,079 → 7,077 | 1.99 | 1.35 → 1.35 | 2.86 |
| Queue | 929,496 → 11,737 | 11,909 → 11,565 | 3.40 | 0.83 → 4.81 | 1.39 |

**Liquid Glass on Deezer, X, Kick, Substack, and SoundCloud (2026-12-09).**
These five matched App Store icons that never adopted Liquid Glass. The
maintainer wants them to adopt it anyway. Each mark is now a glass layer
(Default only; Dark and Tinted stay non-glass) over a plain plate in the
`icon.json` fill, with specular on. Deezer and X had the black plate baked
into their asset; it moved to the fill, which renders the same with glass
off. All 15 plain static SVGs are pixel-identical at 512 px in Chrome.
Audits should keep these settings and expect the store scores below.

- **Deezer**: heart-only, layer-color shadow 0.75 (a purple glow on black)
  and 0.4 translucency, which deepens the heart's lower half. The glass
  fill is lightened from #A238FF to #B25CFF so the top keeps its
  brightness; the flat keeps #A238FF.
- **X**: neutral shadow 0.5, which draws nothing on black; the glass SVG
  carries only the light rim. 0.4 translucency greys the lower X, so the
  bundle's baked grey gradient is gone and the asset is plain white.
- **Kick**: layer-color shadow 0.5, a faint green glow, and 0.4
  translucency. The bundle gradient is lightened (#51F717 → #60FF28 at
  the top) to offset the darker base.
- **Substack**: layer-color shadow 0.75 and 0.4 translucency (was 0.06);
  the plate's orange rises through the base of the bookmark.
- **SoundCloud**: neutral shadow 0.35 under the dark glyph and 0.4
  translucency, which browns the cloud's base. The glyph is #000 in the
  bundle (was #121212) so the top stays black; the flat keeps #121212.

The glass SVGs are scene sources with fitted shadows and derived rims.
Deezer and Kick shadows are additive glows on black, fitted as colored floods
(`shadowfit.py`'s black-flood model has no solution there). Their light
bands use the specular law's color for the glyph paint, which scored better
than white at 0.28 (Kick 2.60 → 1.77, Deezer 2.58 → 2.33). Central RGB RMSE
at 256 px; recipes use the smallest lightmap at or below 3, or 256 for
Deezer, where 512 still scored 3.06.

| Platform | Glass SVG vs. master | Master vs. App Store, before → after | Recipe RMSE (lightmap) |
| --- | ---: | ---: | ---: |
| Deezer | 2.33 | 105.88 → 105.73 (heart-only) | 1.85 → 3.29 (256) |
| X | 1.37 | 2.46 → 1.03 | 2.78 → 2.77 (512) |
| Kick | 1.77 | 3.92 → 3.61 | 1.80 → 2.89 (256) |
| Substack | 1.41 | 1.62 → 4.70 | 2.01 → 2.72 (512) |
| SoundCloud | 1.74 | 1.57 → 7.03 | 1.70 → 2.80 (256) |

With translucency (same day, after the sweep above). The fades expose the
layer's own shadow through the mark, which ictool does not, so Deezer,
Kick, Substack and SoundCloud set `knockout` on their shadows; PayPal and
Podcast Addict scored better without it.

| Platform | Glass SVG vs. master | Master vs. App Store | Recipe RMSE (lightmap) |
| --- | ---: | ---: | ---: |
| Deezer | 3.10 | 101.56 | 2.85 (512, glass gradient) |
| X | 1.59 | 13.27 | 2.69 (512) |
| Kick | 1.97 | 13.78 | 2.96 (512, glass gradient) |
| Substack | 2.21 | 18.92 | 3.22 (512) |
| SoundCloud | 2.28 | 14.81 | 4.09 (512, glass gradient) |

**Liquid Glass on AntennaPod, Downcast, Podbean, and Podverse (2026-12-09).**
Same treatment as the five above: each was matched to a store icon without
Liquid Glass, so their store scores rise by design and audits should skip
them. The mark is one Default-only glass layer over a plain plate in the
`icon.json` fill, with specular on; baked shadows and plate layers left the
bundles. All four migrated to scene sources and all 12 flat static SVGs are
pixel-identical at 512 px. Translucency was swept 0–0.8; every mark held at
64 px through 0.6. Scores are central RGB RMSE at 256 px (glass SVG vs master,
master vs store before → after); recipes are the better 512 bake.

- **AntennaPod:** neutral shadow 0.5, translucency 0.4, which blues the tower's lower legs; fills unchanged. The asset drops its 12-step baked shadow (9,381 → 1,272 B); the flat keeps the official branding shadow as a flat-only artwork item (`shadow.svg`). Glass SVG 2.91; Play Store 1.89 → 12.73; recipe 2.95 → 3.85.
- **Downcast:** neutral shadow 0.5, translucency 0.4, which turns the lower glyph pink. `plate.svg` is gone, so the plate is the fill's two-stop ramp (#E60000 → #B40000); the flat keeps its drawn six-stop ramp. Glass SVG 2.91; App Store 1.18 → 19.94; recipe 2.90 → 2.76.
- **Podbean:** layer-color shadow 0.75, a green glow that replaces the baked stroke glow (kept in the flat as `glow.svg`), and translucency 0.3, because at 0.4 the white dot at the bottom of the ramp went grey. The glass fills are lifted (#77A637 → #7BAC39, #81B43A → #86BB3C, #8EC63F → #99D444, dot #F4F4F4 → #FFF) to offset the dimming, and the plate layer became the fill (#2E2731 → #1D181F). Glass SVG 2.77; App Store 3.84 → 9.05; recipe 1.79 → 4.26.
- **Podverse:** layer-color shadow 0.75, a blue glow on black, and translucency 0.4; the glass fill is #0D81BB (flat #0D7AB3) so the headband keeps its brightness. The only one of the four whose glass SVG gains from `translucentEdge` (2.61 → 2.07). Glass SVG 2.07; App Store 1.53 → 12.74; recipe 2.04 → 3.12 (glass gradient).

**Liquid Glass on Podkicker, Podchaser, Podcast Index, and Podurama (2026-12-10).**
Same treatment: Default-only glass with specular on, translucency swept at
0–0.8 and every value legible at 64 px. All four migrate to scene sources;
their 12 plain static SVGs are pixel-identical at 512 px. Audits should keep
these settings. Scores: glass SVG vs master, central RGB RMSE at 256 px;
recipe, the adopted 512 lightmap (was 1.98–2.82 before glass).

- **Podkicker**: layer-color 0.5 glow on black, 0.3 translucency (0.4 turned the lower arc olive-brown; lowered the same day, with the fade deficit refitted to ×0.61). The bundle gradient's foot goes #FFB84B → #FFC860 so the base stays amber, not olive; the flat keeps #FFB84B. Glass SVG 2.66, no translucent edge (it scored worse); recipe 4.38 (glass gradient).
- **Podchaser**: two glass layers on navy, the pink ring and the white P (the white ring opened by the tail, as one contour); the navy centre and tail are now plate. Neutral 0.5, 0.4 translucency. The flat keeps the stacked discs. Glass SVG 2.64 with the translucent edge on the P (2.67 without); recipe 3.61 (glass gradient).
- **Podcast Index**: neutral 0.5 on white, 0.5 translucency (0.4 barely showed on white), which turns the stem foot pink. The glass SVG paint gains a little blue low down (#f00 → #ff0010), as ictool's blend raises blue before green. Glass SVG 2.30, no translucent edge; recipe 3.55.
- **Podurama**: the earlier artwork kept. The diagonal plate cannot be a fill (fills run top to bottom), so it stays a non-glass layer in its own group under the glass glyph group; the glass does not stack on the plate's shading. The stroked arcs need an explicit `fill="none"`, or the glass fills their chords. Neutral 0.5, 0.4 translucency. Glass SVG 2.41 with the translucent edge (2.46 without); recipe 2.64 (glass gradient).

**Translucency on Audacy, Audiomack, Castbox, Castro, and Gaana (2026-12-10).**
None of these iPhone icons ships Liquid Glass (Castro only on an alternate
Halloween icon), so their store scores rise by design and audits should keep
these settings. Each already had a Default-only glass layer; Audacy, Gaana and
Castro carried barely visible translucency (0.25–0.26), Audiomack and Castbox
none. Swept at 0–0.8 with Dark and Tinted left off; shadows, specular and fills
are unchanged. In the glass SVGs the fade is the measured weight unscaled
(×0.8 and ×1.2 both scored worse). Scores: glass SVG vs master, central RGB
RMSE at 256 px, before → after; recipe, the adopted 512 lightmap, before → after.

- **Audacy**: 0.25 → 0.4; the A and dot turn peach toward the base. Shadow knockout, and the rim light fades to half opacity at the bottom. Glass SVG 1.51 → 1.61 with the translucent edge (1.64 without); recipe 3.56 → 3.15.
- **Audiomack**: 0.3. At 0.4 the foot of the tall stroke went brown on the near-black plate, and no fill lift can offset it because red is already at full. The rim light fades to 0.3× at the bottom. Glass SVG 2.03 → 2.13, no translucent edge; recipe 3.18 → 2.43 (glass gradient).
- **Castbox**: 0.4; the plate's orange rises through the lower bars. Translucency fades toward the "Preserved background" plate group, and the Default shadow stays off. Glass SVG 0.98 → 1.13, no translucent edge; recipe 3.65 → 1.99 (glass gradient).
- **Castro**: 0.26 → 0.4; the arc's feet turn green. Shadow knockout, with the rim light at half opacity at the bottom. Glass SVG 1.92 → 2.16 with the translucent edge (2.18 without); recipe 2.57 → 2.71.
- **Gaana**: 0.25 → 0.4; the g's tail turns pink. The rim light fades to 0.75× at the bottom; knockout scored worse. Glass SVG 1.47 → 1.64, no translucent edge; recipe 3.03 → 2.46.

**Stronger translucency on iVoox, KKBOX, LiSTNR, Patreon, and Player FM (2026-12-10).**
These five already had glass marks with 0.23–0.25 translucency, too faint
to notice. iVoox, Patreon and Player FM ship PNG icons on the App Store,
and KKBOX and LiSTNR (Taiwan and Australia storefronts) are assumed to as
well, so like the batches above, this is an intentional deviation. A sweep at
0, 0.2, 0.4, 0.6 and 0.8 kept every mark legible at 64 px through 0.6. All
five now use 0.4. Shadows and rims are unchanged. Each glass SVG fade is
remeasured (`material-flat.mjs measure --translucency-only`) and then
refined stop by stop. All 15 flat static SVGs are byte-identical. Scores
are glass SVG vs. master central RMSE at 256 px before → after, then the
adopted 512 recipe before → after.

- **iVoox**: the lower V turns peach. Glass SVG 1.78 → 2.10, no translucent edge; recipe 3.71 → 3.13.
- **KKBOX**: the hexagon's foot and the K's legs take on the cyan. Glass SVG 1.93 → 2.12, no translucent edge; recipe 3.15 → 4.16 (128 and 256 bakes scored worse, at 5.66 and 4.79).
- **LiSTNR**: the dark arc's tail and the dot lighten toward the mint. The fade deficit fits at ×1.1 of the measured weights. Glass SVG 1.66 → 1.71, no translucent edge; recipe 2.90 → 1.99 (glass gradient).
- **Patreon**: the P darkens toward a grey foot on black. 0.5 and above read as a grey blob, so 0.4 is the ceiling. The bundle fill lifts #F8F8F8 → #FFF to keep the top white. The glass SVG keeps its fitted vertical gradient (#fdfdfd → #a3a3a3, was #f7f7f7 → #d7d7d7), not a fade. Glass SVG 1.20 → 1.57, no translucent edge; recipe 1.92 → 1.86.
- **Player FM**: the lower ring turns pink. A white translucent edge (σ 0.15, dy 0.28, opacity 0.12) gains 0.02. Glass SVG 1.67 → 2.07; recipe 3.97 → 3.20.

**Stronger translucency on Podcast App, Podcasts Tracker, Podimo, Radio Thmanyah, and RSS (2026-12-10).**
These five already had glass layers with specular on. Podcasts Tracker's
translucency was off; the other four carried 0.235–0.28, fitted to match
store PNGs that do not use Liquid Glass. RSS is the generic feed mark with
no app. All five now carry 0.4, so their store scores rise by design and
audits should keep these settings. The sweep (0–0.8) held every mark at
64 px through 0.6; the white marks need no fill lift, and shadows and
rims are unchanged in the bundles. Each glass SVG's fade is the
`material-flat.mjs measure` weight curve at ×1.0 (×0.96 for Podcast App and
Podcasts Tracker, a tie), not the ×0.6–0.7 deficit of earlier fits. All 15
flat static SVGs are pixel-identical at 512 px. Scores: glass SVG vs
master, central RGB RMSE at 256 px, before → after the change (the old SVG
against the new render reads 7.6–10.1); recipes are the adopted 512 bakes.

- **Podcast App:** 0.235 → 0.4; the lower cradle blues. The rim light drops to 0.8 opacity (2.14 → 2.02). Glass SVG 1.86 → 2.02, no translucent edge; recipe 2.86 → 3.01.
- **Podcasts Tracker:** off → 0.4; the tower's base takes on the plate and the long shadow's edge shows through it. Gains a fade and the only translucent edge of the five (1.62 → 1.53); the imported rim is kept. Glass SVG 1.22 → 1.53; recipe 2.81 → 2.98.
- **Podimo:** 0.25 → 0.4; the dot and arc feet turn lavender. The shadow takes `knockout` (2.17 → 1.77). Glass SVG 1.65 → 1.77, no translucent edge; recipe 3.43 → 2.96.
- **Radio Thmanyah:** 0.28 → 0.4; the feet turn pink. The shadow takes `knockout` (2.15 → 1.71). Glass SVG 1.68 → 1.71, no translucent edge; recipe 3.00 → 1.94.
- **RSS:** 0.25 → 0.4; the dot and arc feet turn peach over the diagonal plate. The imported rim is kept. Glass SVG 2.68 → 2.88, no translucent edge; recipe 4.91 → 3.28 (glass gradient).

**More translucency on RSSRadio, SiriusXM, TIDAL, YouTube, and YouTube Music (2026-12-10).**
All five ship PNG icons on iOS, so the glass is ours. Their bundles already
had translucency at the store-matched 0.215–0.3, which barely shows. Swept
at 0–0.8; RSSRadio, SiriusXM and TIDAL were legible at 64 px through 0.6
and move to 0.4, the batch norm. No fill changes: the marks are white, so
the top cannot be brightened and the lower tint is the plate's. Plain
static SVGs are byte-identical. Scores: glass SVG vs its own master,
central RGB RMSE at 256 px; recipe, the adopted 512 lightmap.

- **RSSRadio** 0.24 → 0.4: the dot and lower arcs warm to peach. The glass paint ramp is resampled from the new master (foot #ffe7df → #ffc3b4), which edged out a fade over a white paint (2.79 vs 2.81); shadow 0.079 → 0.12 and a translucent edge (2.26 → 2.23). Imported rim kept. Glass SVG 2.67 → 2.23; recipe 3.17 → 3.29.
- **SiriusXM** 0.3 → 0.4: the lower S turns lavender. Fade refitted to the measured weights (foot 0.807 → 0.682); shadow `knockout` (2.11 → 1.92); no translucent edge (no candidate gained). Imported rim kept. Glass SVG 1.89 → 1.92; recipe 4.29 → 3.72.
- **TIDAL** 0.25 → 0.4: the bottom diamond greys toward the black plate. Fade refitted (foot 0.863 → 0.687) and a translucent edge (1.45 → 1.34). Glass SVG 0.95 → 1.34; recipe 3.20 → 2.71.
- **YouTube** stays at 0.215 and **YouTube Music** at 0.28. On a white plate translucency can only pink the red: the base of the mark goes from about (255, 35, 77) to (255, 87, 119) at 0.4. No fill can offset that, because green and blue would have to drop below zero. Unchanged.

**Liquid Glass on iHeartRadio and Metacast, more translucency on Wavlake (2026-12-10).**
iHeart 10.68.0, Metacast 1.31.0 and Wavlake 1.1.8 ship raster iPhone icons
without Liquid Glass, so this is an intentional deviation; audits should keep
these settings. Swept at 0–0.8 with Dark and Tinted left non-glass. iHeart and
Metacast become scene sources; all nine flat static SVGs are pixel-identical at
512 px (Wavlake's byte-identical). Scores: glass SVG vs its master, central RGB
RMSE at 256 px, before (old SVG vs old render) → after; recipe, the adopted 512
lightmap, before → after.

- **iHeartRadio**: the white heart is one Default glass layer with specular, a neutral 0.5 shadow and 0.4 translucency, which pinks the heart's lower half; the store-fitted vignette stays a non-glass layer under it. No fill change (white cannot lift). Glass SVG: black drop shadow with `knockout`, rim light 0.8, shade #ad0000, and a white translucent edge (σ 0.1, dy 0.2, 0.15; 2.26 → 2.21). Glass SVG 1.21 → 2.15; recipe 2.81 → 3.02 (the glass-gradient bake scored 3.90).
- **Metacast**: the pink mark is one Default glass layer with specular and a layer-color 0.5 shadow, a pink glow on the charcoal plate. Translucency 0.3: at 0.4 the mark's foot dulled from (255, 44, 85) to (188, 38, 66), and red is already at full, so no fill lift can offset it (the Audiomack case). The glass SVG's shadow is a colour flood (#c62342 at 0.271, `knockout`); no translucent edge (every candidate scored worse). Glass SVG 0.64 → 2.34; recipe 1.71 → 2.78 (glass gradient).
- **Wavlake**: 0.25 → 0.4; the feet grey toward the black plate. Specular stays off and the neutral shadow draws nothing on black, so the glass SVG is only the refitted fade (measured weights, refined stop by stop); no translucent edge. Glass SVG 1.28 → 1.29; recipe 2.30 → 1.74.

**Liquid Glass on Zvuk, Spreaker, and Supercast (2026-12-10).**
Spreaker 7.95.8 and Supercast 1.0.19 ship raster iPhone icons without
Liquid Glass; Zvuk's iOS app could not be checked and is assumed to as
well. As in the batches above, the glass is ours: each mark is a
Default-only glass layer with specular on, so store scores rise by design
and audits should keep these settings. Translucency was swept at 0–0.8.
All three migrate to scene sources; their nine plain static SVGs are
pixel-identical at 512 px. Each glass SVG fade is the
`material-flat.mjs measure` weight curve at ×1.0 (×0.8–1.35 scored worse).
Scores: glass SVG vs its own master, central RGB RMSE at 256 px, before →
after; recipe, the adopted 512 lightmap, before → after.

- **Zvuk**: neutral 0.5 and 0.4 translucency; the black mark's lower half turns deep green. No fill change, because the mark is already near black. The glass SVG's outer rim band is a darker green (#00923a) and its light band white at 0.2. The shadow takes `knockout`. No translucent edge (it gained 0.01). Glass SVG 1.02 → 2.14; recipe 1.84 → 3.21 (glass gradient; 3.22 without).
- **Spreaker**: the star is glass over the plate ramp and orange glow, which stay a non-glass layer in their own group, because a radial glow cannot be a fill. Neutral 0.5. Translucency is 0.3: at 0.4 the star's foot went from (222, 139, 1) to a tan (220, 163, 67), and darkening the fill turned it salmon, because blue cannot drop below zero. At 0.3 the bundle's star ramp is darkened row by row against the measured weight (foot rgb(222,139,4) → rgb(220,125,0)), so the foot renders (218, 135, 38) and stays orange. The flat keeps the measured ramp. The source stays `adaptive-icon`: the star was already a vector layer. In the glass SVG, the rim light is #ffd84a at 0.7 with no shade, and the shadow takes `knockout`. A translucent edge (#ffa800 at 0.7, σ 0.15, dy 0.1) gains 0.15. Glass SVG 0.92 → 2.82; recipe 1.23 → 2.51 (glass gradient; 2.84 without).
- **Supercast**: neutral 0.5 and 0.4 translucency; the lower bars turn pink. The white mark needs no fill change. In the glass SVG, the outer rim band is #d82020 and the light band is white at full opacity. `knockout` scored worse, so the shadow does not use it. A white translucent edge (0.2, σ 0.1, dy 0.35) gains 0.09. Glass SVG 0.75 → 1.84; recipe 1.60 → 2.70 (3.14 with the glass gradient).

**Liquid Glass on TrueFans, Sonnet, and Global Player (2026-12-10).**
None of the three ships Liquid Glass: TrueFans FM 1.02's iOS icon is a
raster, Sonnet is Android-only, and Global Player 184.0 has no glass stack
in its primary or 35 alternate icons. The maintainer wants them to adopt
it, so their store scores rise by design and audits should keep these
settings. Each mark is Default-only glass (Dark and Tinted stay non-glass)
with specular on. Translucency was swept at 0–0.8; every mark held at 64 px
through 0.6. All three migrate to scene sources; their nine flat static SVGs
are pixel-identical at 512 px. Scores: glass SVG vs its own master, central
RGB RMSE at 256 px, before → after; recipe, the adopted 512 lightmap with
`--fit-glass-gradient` (better than without for all three).

- **TrueFans**: layer-color 0.5 (a faint darkening on the purple), 0.3 translucency; at 0.4 the shoulders went grey-lavender (205,181,251 → 160,139,200 low down) with no blue headroom to lift. The bundle lifts the mark's foot (#CDB5FB → #DCC8FF) so the shoulders stay lavender; the flat keeps #CDB5FB. A two-stop fill cannot hold the six-stop plate ramp (the best fit misses by up to 32 levels of blue), so the plate stays a non-glass layer in its own group under the glass group, as Podurama's does. Shadow knockout, rim light only (the shade band scored 4.17 → 2.70 when dropped), no translucent edge (2.74 at best). Glass SVG 1.06 → 2.66; recipe 2.17 → 2.36.
- **Sonnet**: two glass layers in one group on white, the yellow disc (its outer contour, whole under the arcs, which closes the trace's slivers) and the blue arcs; neutral 0.5, 0.4 translucency. The disc's lower third pales toward the plate (254,206,0 → 252,217,70) and the arcs lighten (0,73,148 → 29,92,156); yellow has no blue to give back, so no fill changes. Translucency fades the group toward the plate, not toward the disc, so the glass SVG paints the arcs with a ramp sampled from the master instead of a fade over the yellow; the arcs carry a small drop shadow (σ 0.4, dy 0.4, 0.1) for the disc's shading around them, and a light-blue rim light with no shade. Disc shadow knockout. No translucent edge (worse on both layers). The flat keeps the traced stack. Glass SVG 0.83 → 3.23 (the arcs' edges carry most of the residual); recipe 2.18 → 3.93.
- **Global Player**: neutral 0.5, 0.4 translucency, which turns the foot of the white mark light blue; no fill change. The plate (a vertical ramp under three radial glows) cannot be a fill, so it is a non-glass layer in its own group, still hidden in Dark; the Dark rendition is pixel-identical to the previous one. Shadow knockout, rim light 0.9; the translucent edge gained 0.01, under the bar. Glass SVG 0.70 → 2.28; recipe 1.54 → 2.60.

### Eight refreshed App Store matches (2026-12-09)

Discord `357.0` (build `125982`) and Snipd `4.3.31` (build `4331`)
ship `AppIcon` stacks. The decants retain the shipped Clyde SVG and
Snipd's two PNG glass layers. The glass SVGs use the shipped Clyde path
and the two circles fitted to Snipd's layer alpha, with separately
generated rims. Central master-to-store RMSE is 5.62 → 1.22 for
Discord and 6.34 → 1.39 for Snipd. Snipd's PNG layers make its old
procedural recipe ineligible for a rebake.

Fountain, JioSaavn, Pandora, RSSRadio, and SoundCloud ship PNG icons.
iCatcher's paid IPA requires a license, so its refreshed App Store
PNG supplied the measurements. All eight glass SVGs score below 5
against their Default masters. The plain SVGs keep their brand colours.

| Platform | Default bundle change | Master vs. App Store |
| --- | --- | ---: |
| iCatcher | Refit the arc contours and separate the opaque play button from the softly shaded waves | 7.33 → 4.22 |
| JioSaavn | Fit the disc and three leaf contours to the iPhone artwork | 6.08 → 3.61 |
| Pandora | Use the source PNG for the P at native scale with specular, 0.05 translucency, and a 0.50 layer-color shadow | 5.74 → 1.37 |
| Fountain | Fit each drop independently and give each layer specular and 0.10 translucency | 5.66 → 4.35 |
| RSSRadio | Adjust the dot and mark placement and use a warm-white glyph with 0.24 translucency and a 0.52 neutral shadow | 5.39 → 4.18 |
| SoundCloud | Fit the glyph width, height, and position to the iPhone artwork | 5.29 → 1.56 |

The 512 lightmap recipes score 2.21 for iCatcher, 2.50 for JioSaavn,
2.38 for Fountain, 2.69 for Discord, 3.17 for RSSRadio (previously 3.51),
and 1.70 for SoundCloud. Pandora's bundle still used PNG layers at this
stage.

### Five glass SVGs against their Default masters (2026-12-09)

Signed RGB residuals and edge-distance maps located the drift at 1024 px.
Shadow-off renders isolated the profiles below each glyph. The central
and full-frame scores use `audit-facet-drift.mjs` at 256 px.

| Platform | Glass SVG fit | Central RMSE | Full-frame RMSE |
| --- | --- | ---: | ---: |
| Castamatic | Blur the crescent edges for their shadows, narrow the center shadow, and refit the stacked rims and fades | 3.31 → 2.46 | 10.83 → 10.73 |
| Pandora | Rebuild the highlight at 3 px and soften shadow contact with a white pass over the layer-color blur. The fitted 1024 px shadow-profile RMS fell from 1.06 for one component to 0.40 with two. | 3.30 → 2.81 | 15.18 → 15.11 |
| YouTube Music | Let the red disc cast one edge shadow through the ring and play cutouts, then fit two highlight bands and adjust the fade | 3.15 → 2.25 | 15.23 → 15.07 |
| Airshow | Sample the plate ramp from the master. The material-off render matches the master, and the traced balloon edges still account for most of the error. | 2.99 → 2.95 | 10.50 → 10.39 |
| YouTube | Let the red plate cast one edge shadow through the play cutout, then fit two highlight bands and adjust the red ramp | 2.85 → 1.72 | 15.17 → 15.04 |

The blurred-edge filters follow the Apple Podcasts chain above.
`specular-flat.mjs` generated the rim bands from the existing contours
and Castamatic kept its local backdrops. The marked effects preserve
byte-identical plain SVGs in all three static shapes.

### Five podcast icons against their iPhone artwork (2026-12-09)

The primary icons came from the current iPhone IPAs. The PNG names below
are the 1024 px renditions in the apps’ asset catalogs.

| Platform | Version (build) | Shipped primary |
| --- | --- | --- |
| Podcast Guru | 1.0.40 (135) | PNG `ic_launcher_white_bg.png` |
| Podcast App | 7.26.0 (9828) | PNG `ItunesArtwork@2x.png` |
| Audible | 4.83.1 (2049) | PNG `IOS_AppStore_1024x1024.png` |
| The Podcast App | 3.0.641 (641) | PNG `Icon-App-1024x1024@1x.png` |
| Xiaoyuzhou | 3.6.2 (5336) | Light, Dark, and Tinted `AppIcon` stacks |

- Podcast Guru uses the developer’s paths. The flower was registered
  separately from the microphone, which moved about 9 px left and 8 px
  up at 1024 px. Both use the same transforms in the SVG and bundle.
- Podcast App’s 584 × 606 px mark comes from cubic fits to the PNG’s
  half-coverage contours. The cradle tips rise 31 px. The Default
  bundle uses specular glass, 0.235 translucency, a `#FBFBFD` glyph fill,
  and a neutral shadow at 0.50. The glass SVG carries the sampled fade,
  a rim, and a shadow fitted at dy 32, σ 20, opacity 0.115. The plain SVG
  uses white on `#354FEE`.
- Audible’s four contours come from the PNG’s half-coverage edges.
  The chevron spans 820 × 504 px including the arcs. The plate keeps the
  diagonal as an SVG layer. The baked halo uses opacity contours from
  two Gaussian fits to the catalog shadow (σ 6 and 23 px at 1024 px). The Default chevron uses opaque specular glass. Its SVG
  rim and fitted plate and halo use glass-variant markers.
- The Podcast App’s bundle uses the catalog painting at its native
  1024 px size. The SVG traces 128 colors on a 512 px working grid and
  underpaints the same contours to close antialias seams. The new SVG
  is about 807 KB. The 32 KB trace it replaces scored 18.60 against the
  current listing.
- Xiaoyuzhou’s `decanted` bundle preserves the four groups, appearance
  artwork, and catalog refraction settings. The front orbit uses 0.50
  translucency, and the globe uses 0.40 translucency and a layer-color
  shadow at 0.80. The glass SVG fits the orbit’s fade and shadow and the
  globe’s gradient and shadow from isolated renders. It rebuilds the
  two foreground rims and samples the rear orbit’s softened glass
  appearance through the globe.

Central RGB RMSE uses the 60% crop of the 256 px downsampled renders.
Bold recipe scores are the adopted 512 px bakes.

| Platform | SVG vs. master | SVG vs. store | Master vs. store | Recipe 128 / 512 |
| --- | ---: | ---: | ---: | --- |
| Podcast Guru | 1.51 → 1.61 | 50.33 → 3.28 | 50.50 → 3.18 | 3.38 / **2.95** (was 3.33) |
| Podcast App | 1.79 → 1.86 | 25.21 → 2.55 | 25.00 → 1.93 | 4.39 / **2.86** (was 4.37) |
| Audible | 2.84 → 2.12 | 18.65 → 3.32 | 19.03 → 2.62 | 2.94 / **2.31** (was 3.16) |
| The Podcast App | 0.76 → 4.83 | 18.60 → 4.80 | 18.65 → 0.62 | Retired 2.21 recipe after adopting the PNG |
| Xiaoyuzhou | 4.66 → 4.82 | 16.02 → 4.87 | 16.09 → 1.67 | PNG layers are outside the baker’s supported inputs |

### The Podcast App removed (2026-12-09)

The .icon audit adopted the shipped painting as the bundle. It also
retraced the flat in 128 colours to keep flat vs master at 4.83. That
trace was 807 KB, about 15× the next-largest flat. The maintainer chose
to remove the platform instead, before any release.

### iCatcher!'s wave fade (2026-12-09)

The waves group had 0.2 translucency. The blue plate showed through it,
which deepened the fade and turned it blue. The App Store artwork holds
about 250 through the upper half, then falls to a neutral (242,243,245).
The new fit uses 0.1 translucency and starts the gradient at y 0.4 of the
layer. It runs from srgb (0.981,0.982,0.984) to (0.937,0.940,0.945).
Sampled rows come within about one level of the store, and glyph RMSE
falls from 6.77 to 2.56. The central master vs App Store RMSE falls from
4.22 to 1.76, and glass SVG vs master from 4.00 to 1.42. The SVG's own
gradient already tracked the fade and is unchanged. The recipe was
rebaked at 2.20.

### ’sodes and Twitch glass SVG shadows and rims (2026-12-09)

Default, shadow-off, and specular-off renders isolated the two effects.
The 1024 px profiles peaked beyond the lower edge of each glyph, so both
shadows use the Apple rim-shadow filter chain. It blurs the silhouette's
edge before offsetting it and flooding it with black. The edge-blur σ,
cast-blur σ, offset, and flood opacity are **13.8, 18, 31, 1.0** for
’sodes and **10.8, 18, 30, 0.62** for Twitch.

`specular-flat.mjs apply` generated both sets of fitted bands. ’sodes uses
two highlight bands with a sampled color ramp and a refitted fade across
the apostrophe. Twitch uses three nested highlight bands along the black
outline. The eye and face differences remained in the specular-off
render, and subpixel shifts increased the SVG error there.

| Platform | Central RMSE | Full-frame RMSE |
| --- | ---: | ---: |
| ’sodes | 3.64 → 1.44 | 12.54 → 12.30 |
| Twitch | 1.76 → 1.02 | 10.47 → 10.42 |

### Five glass SVGs against their Default masters (2026-12-09)

Signed RGB differences, glyph edge maps, and shadow-off renders at
1024 px separated glyph lighting from exposed plate paint. Both
central and full-frame RMSE fell for each fit in `audit-facet-drift.mjs`.

- **Snipd** — The lobe edges carried 62% of the central squared error at
  1024 px. Moved the rear lobe 1.05 px right and 0.72 px down, regenerated
  the 2.4 px rims with mint highlights, and fitted rim-cast shadows and
  interior gradient stops. Central RMSE fell from 4.89 to 3.14.
- **Xiaoyuzhou** — The front orbit's shadow 16–30 px below the edge was
  7.5/8.5/8.8 RGB levels deep in the SVG and 13.4/15.4/15.8 in the
  master. Fitted the orbit to a 32 px offset and 18.3 px blur, used a
  tinted rim-cast shadow for the globe, and tuned the globe rim, orbit
  fade, and rear orbit refraction. Central RMSE fell from 4.82 to 3.64.
- **Moon FM** — The M's edges carried 84% of the central squared error.
  Regenerated the three rims at 2.4 px, fitted separate strengths for
  the pink and blue highlights, and adjusted the fade and cast-shadow
  offset. Central RMSE fell from 4.82 to 3.53.
- **Podcast Republic** — The ring and play edges carried 96% of the
  central squared error. Used the bundle's placed quadratic contours
  for the glass glyph, regenerated the rim, and fitted a rim-cast
  shadow and the glyph fade. Central RMSE fell from 4.71 to 1.49.
- **Subscribe on Android** — The head and antenna shading was softer in
  Chrome than in the master. Removing foreground blur from the glass
  SVG gave the closest match in the blur sweep. Central RMSE fell from
  4.25 to 1.53.

All 15 plain static SVGs compare byte for byte with their baselines.

## Translucent glass edges (2026-12-09)

Temporary Icon Composer bundles rendered at 1024 px in macOS Default,
design generation 27. Pairs switched translucency, shadow, and specular
independently. Probes used 256–640 px rectangles, 8 and 32 px bars, a
circle, a diamond, a cutout, and a 16 px gap. Samples below are signed
sRGB channel levels. Enabled with value zero reproduced disabled exactly.

- **Specular.** With shadow and specular off, turning translucency on
  changed the fill uniformly across a row, within one level. With
  specular on, a white glyph on black at translucency 0.4 gained
  `[87, 62, 45, 31, 10, 6, 4, 1]` at inward depths
  `[0, 1, 2, 3, 4, 6, 8, 12]` from the bottom edge. At 0.1, 0.2,
  and 0.8 the first-pixel gain was 7, 27, and 87. The profile adds
  light up to channel headroom: the 0.4 peak falls to 44 on gray and
  becomes RGB `[6, 44, 74]` on orange. Blue glass on black gained
  `[73, 87, 118]`. The gray-plate diamond gains about 18 on a lower
  diagonal. Vertical faces gain 0–1. The 32 px bar keeps the 4–12 px
  falloff, while the 8 px bar truncates it.
- **Shadow.** At 0.4, a 0.75 neutral shadow on gray beneath white glass
  gives roughly `[-6, -7, -5, -3, -1, 0]` at inward side depths
  `[0, 8, 20, 32, 40, 64]`. Bottom shade fades by 24 px. Top shade
  peaks around 40 px inward and fades by 80–96 px. Cutout walls show
  the side profile. A 16 px gap raises the peak from −7 to −9. The
  8 px bar has 0–1 level of neutral shade through its center.
- **Paint response.** At matched side depth (8 px) and height (90%),
  the gray/white neutral probe loses 2, 4, 7, and 11 levels at
  translucency 0.1, 0.2, 0.4, and 0.8, about `0.08 × value` as black
  opacity. Layer-color shadow on black can reverse sign with height.
  For white, an empirical side gain is `46T − min(20t, 6)` levels,
  where `t` is translucency and `T` is the local plate fraction.
  At 0.4, white gives −6 near the top and +8 near the bottom. Blue
  gives RGB `[-4,-7,-9]` and `[0,1,4]` at the same samples.

The SVG tints `S × (1 − shift(blur(S)))` for unfaded artwork alpha `S`.
A narrow fit can carry the specular tail. Enable `effects.translucentEdge`
and set the paint, blur, and offset in `fit.layers.<id>.translucentEdge`.
The glass marker lets flat prune the overlay, mask, filter, and paint.

It is adopted on 19 scene platforms where it lowers the glass variant's
central RMSE against the Default master by at least 0.02. Apple, Cash App,
Facebook, Rumble, Twitch and Venmo gained less than that (0.003–0.018)
for about 500 B each, so they keep their earlier glass SVGs. Xiaoyuzhou
got worse with every candidate.

## Glass variant shadow and edge fits (2026-12-09)

On the 1024 px Default masters, signed RGB and distance-to-edge maps
separated the plate, glyph interior, and shadow. The audit scores below
use the central 60% crop and full frame at 256 px. All 351 plain static
SVGs rebuilt byte for byte.

| Platform | Central RMSE | Full-frame RMSE |
| --- | ---: | ---: |
| Bluesky | 4.18 → 4.12 | 12.87 → 12.84 |
| Anytime Player | 4.01 → 3.69 | 13.75 → 13.58 |
| Overcast | 3.70 → 2.61 | 12.56 → 12.29 |
| Podlink | 3.51 → 1.04 | 10.32 → 10.07 |
| Instagram | 3.36 → 3.00 | 12.94 → 12.86 |

- **Bluesky.** The butterfly's 6 px edge band accounted for 89% of
  central error at native size. Switching off the bundle's shadow or
  specular produced identical pixels. The halo and blue inner shading
  come from the bitmap. Refit the existing lower halo to σ 3.27 px and
  dy 0.95 px, and refit both inner tints. The raster contour still
  dominates the residual.
- **Anytime Player.** The solid fills matched to within one channel
  level in the crop. The master lost about 71 blue levels just inside
  downward-facing edges and gained 30 just outside. Soften the measured
  paths by σ 1.5 px to match the PNG's edge ramp.
- **Overcast.** Reapply the rim with `--d .109 --light .22` on the
  tower and waves. The tower's inner rim takes the cream disc as its
  backdrop. Its outer rim takes the orange plate. Fit the tower's dark
  gradient from interior rows, where the master averaged 4–7 levels
  lighter per channel. Shadow-off comparisons supported the December 8
  shadow fit.
- **Podlink.** The shadow-off ablation isolates the blue halo. The master
  loses about 15 blue levels 14–24 px below the microphone. A black
  Gaussian at dy 34.9 px, σ 23.7 px, and opacity .093 matches the halo.
  The glass plate uses the measured median `#325fff`.
- **Instagram.** The master shadow peaks 16–24 px below the glyph,
  then lightens going into the edge. A blurred contour fits the isolated
  shadow to 0.81 RGB RMSE, down from 1.71 with a filled Gaussian. Blur
  the source alpha by 14.5 px, subtract it from the source alpha, blur the
  resulting contour by 17.6 px, and offset it by 31.7 px. Reapply the
  glyph rim with `--d .109 --light .9 --backdrop none --inside-shade .48`.

### SoundCarrot retraced from the official icon (2026-12-09)

SoundCarrot's flat was a hand-drawn approximation: 25 KB in 42 paths,
with heavier outlines that drifted from the art (central RMSE 17.31,
full-frame 12.04 against the official
soundcarrot.com/icons/icon-512-v3.png at 512 px). It is now a
QuiverAI Arrow 2 trace of that raster: 4.9 KB in 17 paths and 6
circles, central 7.47 and full-frame 5.12. It is plated on the bundle
fill #4559b4, and `flatSource` is `drawn`. The bundle's glyph layer is
the same artwork without the plate (24.7 KB → 4.5 KB). Vector vs master
is 0.88 central, and the recipe was re-adopted at 2.46 (was 2.06).
There is no store raster to compare against.

## Fediverse icon (2026-12-10)

The plain SVG keeps the CC0 graphic pack's white asterism and diagonal
purple gradient on a full-bleed square. Icon Composer 27.2 uses both
source colors in the canvas fill and renders the ramp vertically.
Default uses specular glass, 0.3 translucency, and a layer-color shadow
at 0.5 opacity. For translucency 0, 0.2, 0.3, 0.4, 0.6, and 0.8, central
RMSE against the official flat was 8.70, 9.76, 12.77, 17.54, 30.65, and
45.14. The neutral shadow scored 9.20, 10.23, 13.15, 17.93, 31.20, and
45.90. At 0.3 the lower arms stay legible with a lavender tint.

The plate, fade, shadow, rim, and inner-edge fit bring the 256 px audit
to 3.00 central and 7.25 full-frame RGB RMSE against the Default render.
The 512 px lightmap recipe scores 2.95 at 1024 px. [Artwork and
measurements](../docs/fediverse-icon.md).

## Tripod's shipped Liquid Glass stack (2026-12-10)

Tripod 2026.8 ships two white raster layers over a charcoal-to-black
gradient. The decanted bundle keeps the two glass groups, individual
specular lighting, neutral shadows at 0.5, and translucency at 0.5.
SVG contours fitted to the PNG layers pass the raster replacement bar
at 3.47 Default and 3.50 Dark central RMSE. Transparent corner paths
preserve the full-layer bounds that Icon Composer uses for the fade.

The flat uses those contours and the declared canvas gradient. The fitted
SVG adds marked plate, fade, shadow, and rim effects. Central drift falls
from 18.32 to 3.50 against Liquid Glass and from 18.50 to 3.78 against
the App Store. The native render and the App Store score 1.94 against
each other. The procedural recipe scores 4.52 at 1024 px. See the source
hashes and rendition scores in [Tripod provenance](../docs/tripod-icon.md).

## Wherever.Audio added (2026-12-10)

The iPhone 2.6.0 app ships Default, Dark and Tinted raster art. The flat
scene registers Bitknits LLC's published vector against the Default
catalog image and uses the iPhone's cyan palette. The assembled `.icon`
uses glass for the earcups in Default, with specular and a `layer-color`
shadow at 0.5. A translucency of 0.3 keeps the lower earcups charcoal with
a cyan tint. A measured fade, specular bands and a rim-cast shadow lower
glass SVG drift against the master from 5.68 to 2.18 central RGB RMSE at
256 px. Glass SVG vs. the App Store scores 6.96, and the adopted recipe
scores 2.65 at 1024 px. [Sources and sweep](../docs/wherever-icon.md).

## Brink’s shipped Liquid Glass stack (2026-12-10)

Brink 1.2.48 ships six SVG waveform bars. The decanted bundle keeps
individual specular lighting, a neutral shadow at 0.45, and translucency
at 0.2. The flat scene uses the original strokes, layer geometry, and
declared P3 colors. The glass SVG adds a fitted plate, fade, shadow, and
rim. At 256 px, central RMSE drops from 7.69 to 1.83 against the Liquid
Glass render and from 7.78 to 2.46 against the App Store. The 512 px
lightmap recipe scores 2.46 at 1024 px. [Brink provenance](../docs/brink-icon.md).

## Himalaya added (2026-12-10)

Himalaya 2.44.0 ships a raster launcher icon. Cubic contours fitted to
the catalog PNG bring flat SVG drift against the App Store from 30.60 for
the registered website vector to 1.12 central RGB RMSE at 256 px. The
assembled Default bundle uses specular glass, a `layer-color` shadow at
0.5, and translucency 0.2. The fitted glass SVG scores 1.57 against the
Liquid Glass render and 9.02 against the App Store. The 512 px lightmap
recipe scores 2.26 at 1024 px. [Himalaya provenance](../docs/himalaya-icon.md).

## Round-capped strokes in outlined glyphs (2026-12-11)

At `aaa618cb`, a scan of all 120 flat square SVGs fitted straight segments,
circular arcs and circles to sampled path contours. Seven candidate marks
were rebuilt in isolation with the existing serializer and regenerated
glass rims where applicable. The control build matched all 42 originals
byte for byte. No source artwork changed.

Sizes below are bytes per default superellipse export, with gzip at level 9.
The last column compares each flat prototype to its current export in
Chrome 159 at 512 px (RGB RMSE on a 0–255 scale, lower is closer).

| Icon | Flat bytes | Flat gzip | Glass bytes | Glass gzip | Flat RMSE |
| --- | ---: | ---: | ---: | ---: | ---: |
| Castbox | 1,562 → 1,239 | 691 → 643 | 7,208 → 6,890 | 1,898 → 1,865 | 0.05 |
| Podbean | 2,448 → 1,934 | 872 → 694 | 5,388 → 5,182 | 1,877 → 1,804 | 0.99 |
| Supercast | 3,382 → 824 | 1,289 → 495 | 11,749 → 9,355 | 3,202 → 2,226 | 1.22 |
| Podhome | 2,223 → 649 | 832 → 428 | 3,631 → 2,407 | 1,145 → 769 | 1.51 |
| Spotify | 2,880 → 965 | 1,490 → 557 | 4,164 → 2,249 | 1,766 → 803 | 0.96 |
| Player FM | 1,262 → 994 | 637 → 540 | 6,946 → 6,709 | 2,303 → 2,261 | 1.30 |
| Podkicker | 1,343 → 1,031 | 653 → 551 | 6,366 → 6,069 | 2,183 → 2,094 | 1.75 |

Across the three shapes and both styles, these 42 files saved 42,253 bytes
(24.0% of the sample, 1.39% of all 720 exports), 15,146 bytes with gzip
and 13,187 with Brotli quality 11. Supercast, Spotify and Podhome accounted
for 82% of the raw savings. Spotify's version paints black arcs over green
and depends on its opaque black plate.

- **Castbox.** Six `M…V…` segments share a 2.1099-unit round-capped stroke.
  Keep the three inward-curving bridges as one filled path. At 512 px the
  largest channel difference at the joins was 8. Replacing the bridges with
  straight strokes raised it to 196.
- **Podbean.** The two fitted arcs use widths 3.153 and 3.169. All nine glow
  passes reuse the centerlines with 3.16 added to each old outline width.
  A filled circle at (16, 22.127) with radius 3.84 and stroke width 2.4
  preserves the 2.64 and 5.04 radii. Replacing just the foreground while
  retaining the original glow outlines added 96 bytes in the flat SVG.

Use the fits to flag candidates for review. Chrome comparisons at 16, 32,
64, 128, 256, 512 and 1024 px showed edge differences even for near-circular
caps. A single short capsule can also cost more to stroke (Parasocial
flat grew by 24 bytes in a direct substitution).

## More round-capped glyphs and flat cutouts (2026-12-11)

Another five prototypes at `aaa618cb` used the same three shapes, two
styles and seven Chrome raster sizes. The control build matched all 30
current files. Sizes are bytes per default superellipse export. The last
column gives flat RGB RMSE against the current SVG at 32 and 512 px on a
0–255 scale. The other shapes are included in the totals below.

| Icon | Flat | Flat gzip | Glass | Glass gzip | Flat RMSE, 32 / 512 px |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sonnet | 4,005 → 1,328 | 1,956 → 743 | 7,542 → 6,191 | 2,809 → 2,127 | 11.84 / 3.62 |
| Tripod | 2,573 → 1,259 | 1,222 → 648 | 8,478 → 6,868 | 3,009 → 2,346 | 10.35 / 4.18 |
| Podcast App | 1,494 → 705 | 790 → 424 | 5,724 → 5,237 | 2,125 → 1,850 | 6.25 / 1.49 |
| Overcast | 3,557 → 2,522 | 1,520 → 1,047 | 12,452 → 11,113 | 4,190 → 3,577 | 3.69 / 1.18 |
| iHeartRadio | 3,062 → 2,007 | 1,378 → 941 | 10,388 → 9,339 | 3,644 → 3,180 | 9.78 / 1.39 |

The 30 files saved 38,074 bytes raw, 17,137 with gzip level 9 and 14,928
with Brotli quality 11. These are research prototypes with measurable
edge changes. No production artwork changed.

- **Sonnet** uses three strokes on the full yellow disk. Sharing the
  original outline instead gives a closer flat match (below).
- **Tripod** uses six curved centerlines. The traces have flatter tips.
  Round caps scored 4.18 at 512 px and square caps scored 8.23. Keep the
  outlines if preserving those tips is important.
- **Podcast App** uses a stroked capsule and cradle plus a dot. Painting
  a blue center over a white capsule took 811 bytes versus 705 for the
  open capsule.
- **Overcast** uses two pairs of cubic curves with separate vertical
  scales. Their 512 px error fell from 1.78 for circular arcs to 1.18.
- **iHeartRadio** uses four black strokes in a luminance mask to reveal
  the vignette. This experiment replaced the heart markup after scene
  assembly and kept its original glass rim. The other four prototypes
  regenerated their rims from scene geometry. Outline Mode excludes
  anchors inside masks.

### Painting over a flat shape

A winding and containment scan of the 120 default flat exports flagged
90 possible holes in 48 compound paths across 40 icons. This screen
does not resolve every group, clip or overlap. In 17 examples with a
solid local backdrop, moving the same contours into foreground paths
of that color increased raw size in 16 cases. Combined sizes went from
26,490 to 26,813 bytes raw and from 13,634 to 13,617 with gzip. The one
raw reduction, PodEngine, included dropping redundant fill and clip rules.

| Spotify flat experiment | Bytes | Gzip | 512 px RMSE |
| --- | ---: | ---: | ---: |
| Current compound path | 2,880 | 1,490 | 0 |
| Same wave contours painted black | 2,911 | 1,494 | 0.09 |
| Compact circular arc cutouts | 1,073 | 610 | 0.95 |
| Three black centerline strokes | 965 | 557 | 0.96 |

Most of Spotify's saving comes from simplifying the curves. Black strokes
save an additional 108 bytes raw and 53 with gzip over the fitted cutouts.
They depend on the black plate. On iHeartRadio, solid red waves cost 1,815
bytes versus 2,007 with the mask. They miss the shading by up to 9 channel
values at 512 px. Restoring the vignette in a second pass cost 2,089 bytes.

Sonnet's flat disk has holes under its blue arcs. Filling the disk and
drawing the original arcs once cost 2,528 bytes with 512 px RMSE 2.50.
Defining the blue outline once and drawing it in white, then blue, cost
2,617 bytes (1,324 gzip) at RMSE 0.60. This preserves the light edge
more closely than the smaller stroke version. Test the color immediately
behind the opening, especially when it differs from the plate, as on
Twitch or YouTube Music.

## Adopted stroke and cutout optimizations (2026-12-11)

Compared with `aaa618cb`, 48 of 720 exports changed. The 33 flat files
saved 35,063 bytes and the 15 glass files saved 21,501 bytes. Together
these files went from 196,323 to 139,759 bytes (−28.8%). The whole
collection went from 3,036,949 to 2,980,385 bytes (−1.86%). Compressing
each file separately saved 21,993 bytes with gzip level 9 and 19,154
with Brotli quality 11. The package's `dist/core/index.js` went from
756,279 to 739,354 bytes.

Sizes are raw bytes for the default superellipse. Flat error compares
the old and new exports in Chrome at 512 px. Glass error is the central
RGB RMSE from `node pipeline/audit-facet-drift.mjs --only <id>` against
the same Liquid Glass master before and after the change. Lower is closer.

| Icon | Flat bytes | Flat error | Glass bytes | Glass error |
| --- | ---: | ---: | ---: | ---: |
| Castbox | 1,562 → 1,239 | 0.05 | 7,208 → 6,890 | 1.139 → 1.138 |
| Overcast | 3,557 → 2,522 | 1.18 | 12,452 → 11,113 | 2.652 → 2.629 |
| Podhome | 2,223 → 649 | 1.51 | 3,631 → 2,407 | 1.124 → 1.078 |
| Spotify | 2,880 → 953 | 0.75 | 4,164 → 2,237 | 1.123 → 0.980 |
| Supercast | 3,382 → 854 | 1.24 | 11,749 → 9,390 | 1.847 → 1.822 |
| iHeartRadio | 3,062 → 2,025 | 1.39 | unchanged | unchanged |
| Player FM | 1,262 → 994 | 1.30 | unchanged | unchanged |
| Podbean | 2,448 → 1,934 | 0.99 | unchanged | unchanged |
| Podcast App | 1,494 → 705 | 1.49 | unchanged | unchanged |
| Podkicker | 1,343 → 1,031 | 1.75 | unchanged | unchanged |
| Sonnet | 4,005 → 2,628 | 0.60 | unchanged | unchanged |

The centerlines come from the existing vector contours. Castbox keeps
its three filled bridges. Overcast keeps both cap aspect ratios. Supercast
uses the source bar centers and a shared width of 3.8. Spotify paints its
three arcs in the solid plate color. Revisit those strokes if the plate
changes. The original vector assets remain in the unchanged bundles.

The other six marks keep their glass contours and rims. In flat, Podbean
shares the arc geometry with the glow, and Sonnet paints the same outline
in white and then blue. iHeartRadio uses an opaque version of the red
plate and vignette for its signal strokes. The `signals` gradient is the
`vignette` gradient in heart coordinates with black at 0.6281 opacity
composited over `#C6002B`. Recalculate it if the plate, vignette or heart
transform changes. Tripod retains its flattened tips in both styles.

Raster comparisons covered all 48 changed files at 16, 32, 64, 128, 256,
512 and 1024 px. The fits change edge coverage, especially at small sizes.
The remaining 672 exports matched byte for byte.

## Stroke candidates and layered borders (2026-12-11)

Run the audit after generating the exports. It samples one square SVG per
platform in the selected style to avoid counting the three canvas shapes
and their rims. Tests use checked-in artwork and synthetic paths.

```sh
pnpm --filter @podlink/icons build:static
python3 pipeline/audit-strokes.py
python3 pipeline/audit-strokes.py --variant glass
python3 pipeline/audit-strokes.py --only podchaser --json
python3 -m unittest pipeline/test_audit_strokes.py
```

The scan found 30 candidates in 18 of 120 flat icons and 44 in 22 of
120 glass icons. The sets overlap. The tool reports geometry in local
path units. Path and contour indices start at zero, excluding paths in
definitions, masks and other non-rendered containers. It does not expand
`use` elements, simulate compositing, rewrite artwork or estimate savings.

- For round-ended lines, circular arcs with round or flat ends, rings and
  other closed bands, the peak sampled deviation must be within 2% of
  the estimated width. Closed bands respect winding and fill rules.
  A `closed` result still needs a centerline fit.
- A `border-behind` is a larger silhouette immediately behind a smaller
  one. A `stack` remeasures consecutive borders against the innermost
  fill and lists the full SVG stroke widths in paint order. This caught
  both Ko-fi and Podchaser in flat. Paint the strokes before the fill.
- A `border-above` is a separate outline around an earlier fill. The
  `intervening` count includes sibling elements such as `use`. Moving
  the stroke onto the fill may let later details obscure it.
- Border matches allow for mitered corners. The 95th percentile and peak
  absolute deviations must be below 10% and 60% of the median edge gap,
  respectively. Check the actual rendered result, particularly at joins.

These trials used isolated builds. No artwork changes were adopted.
Sizes are raw bytes for default superellipses. Flat error is Chrome RGB
RMSE against the current SVG at 512 px. Glass error is central RGB RMSE
against the same Liquid Glass master before and after each trial. Lower
is closer. The flat comparisons also covered 16–1024 px in powers of two.

| Trial | Flat bytes | Flat error | Glass bytes | Glass error |
| --- | ---: | ---: | ---: | ---: |
| Ko-fi, white rim | 2,996 → 2,458 | 0.85 | 4,234 → 3,696 | 1.314 → 1.335 |
| Ko-fi, white rim and two-decimal coordinates | 2,996 → 2,125 | 1.38 | 4,234 → 3,363 | 1.314 → 1.376 |
| Ko-fi, both strokes on the white mug | 2,996 → 2,129 | 4.79 | 4,234 → 3,352 | 1.314 → 5.060 |
| Ko-fi, refitted mug and one-decimal coordinates | 2,996 → 1,720 | 3.59 | 4,234 → 2,943 | 1.314 → 3.394 |
| Podfriend, outlines drawn last | 2,410 → 1,955 | 4.03 | 3,688 → 3,218 | 1.211 → 3.699 |
| Instagram, closed frame and circular lens | 7,627 → 6,857 | 2.21 | 10,107 → 9,365 | 4.384 → 4.345 |
| Pocket Casts, butt caps | 1,721 → 942 | 2.46 | 6,368 → 5,430 | 2.081 → 1.927 |
| Pocket Casts, compact arcs with softened corners | 1,721 → 1,161 | 2.31 | 6,368 → 5,786 | 2.081 → 1.879 |

Ko-fi's white mug has a charcoal (#202020) band and a white rim. To
reproduce the three nested fills with one path, stroke it in white at
64.5 units, then charcoal at 34.1, then fill white. The original charcoal
band varies from about 16.53 to 17.56 units. The largest departure is
on the lower-left curve. Fitting all three edges reduces the error but
still changes the silhouette. The outer rim alone varies from 15.15 to
15.22 units. Painting a 30.4-unit white stroke with round joins behind
the charcoal path preserves the inner edge. Rounding alone to two
decimals gave 2,522 flat bytes and 1.11 error.

Podfriend's teeth and iris overlap the borders if strokes move to the
fills (1,767 flat bytes, 9.61 error). Drawing the strokes last improves
the fit but still shifts the edges. Keep the original outlines.

Instagram's two bands are about 90.1 units wide. The frame trial
averaged corresponding Bézier controls after reversing and aligning the
inner contour. The flash remains a solid dot. Pocket Casts has 270°
arcs with small fillets at the ends. Compact filled arcs preserve those
corners for 219 more flat bytes than plain butt caps.

## Adopted strokes below 5 RMSE (2026-12-11)

For the four icons in the preceding study, select the smallest tested
export below 5 RGB RMSE at 512 px against its previous SVG. Also check
that the default glass SVG stays below 5 central RMSE against the Liquid
Glass master with `node pipeline/audit-facet-drift.mjs --only <id>`.
This supersedes the earlier preference for the closest fit on Ko-fi
and Podfriend. The original artwork remains in the unchanged bundles.

Default superellipse sizes in bytes and errors after the final refits:

| Icon | Flat bytes | Flat RMSE at 512 px | Glass bytes | Glass RMSE at 512 px | Glass central RMSE vs master |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ko-fi | 2,996 → 1,119 | 3.82 | 4,234 → 2,357 | 3.82 | 3.25 |
| Pocket Casts | 1,721 → 832 | 2.88 | 6,368 → 5,071 | 2.51 | 2.09 |
| Podfriend | 2,410 → 1,405 | 4.30 | 3,688 → 2,693 | 4.30 | 3.57 |
| Instagram | 7,627 → 6,276 | 2.65 | 10,107 → 8,784 | 2.28 | 4.39 |

- Ko-fi reuses a fitted mug path. A white stroke 6.42 canvas units wide
  sits behind a 3.39-unit charcoal stroke. Painting the white fill last
  hides the inner half of each stroke. The rectangular edge mask is gone.
- Podfriend reuses the eye and mouth paths after the iris and teeth.
  The original details stay between the fills and black outlines.
- Instagram uses two cubic segments per quadrant for the frame and a
  circular lens with the same width. Both use the original glass gradient
  or flat white. The flash is a filled circle.
- Pocket Casts keeps the original ramp on both 270° arcs. The butt caps
  drop the tiny corner fillets. The rim was regenerated from the strokes.

All three shapes in both styles were compared in Chrome against their
previous exports, composited over #888. Across the 24 files the maximum
RMSE was 4.30 at 512 px. All samples at 64, 128, 256, 512 and 1024 px
were below 5. At 16 and 32 px differences in edge coverage reached
11.27 and 9.16 respectively. The cutoff applies to the 512 px comparison.

The 24 exports went from 114,471 to 82,607 bytes (−27.8%). Savings were
15,388 bytes in flat and 16,476 in glass. Compressing files separately
saved 13,465 bytes at gzip level 9 and 12,220 bytes at Brotli quality 11.
The other 696 exports matched byte for byte. The core JavaScript bundle
went from 739,354 to 731,618 bytes.

The follow-up scan found 22 flat and 36 glass candidates. None of the
four updated icons still triggered the detector.

## Collection-wide stroke sweep (2026-12-11)

Run both styles after building the static exports. The first scan allows
2% peak contour deviation relative to stroke width. The wider pass allows
5% to catch less regular outlines. Layered borders have separate fit tests.

```sh
pnpm --filter @podlink/icons build:static
python3 pipeline/audit-strokes.py --variant both
python3 pipeline/audit-strokes.py --variant both --max-deviation 0.05 --json
```

Across 120 platforms the first pass found 58 potential matches on 19
platforms. The wider pass found 71 on 22, adding podStation, Reddit and
TrueFans. Each style counts separately. Both commands are read-only.
The combined JSON includes a `variant` field for each match.

Compare actual exported bytes after serialization. Test all three shapes
in Chrome over #888, keeping smaller files below 5 RGB RMSE at 512 px
against the immediately preceding SVG. Also check the default glass export
against the central crop of its Liquid Glass master. The geometric search
tolerance and the rendered error limit are independent.

| Updated exports | Files | Before | After | Saved | Gzip saved | Brotli saved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flat | 51 | 82,695 | 52,299 | 30,396 | 12,500 | 11,601 |
| Glass | 63 | 375,714 | 311,515 | 64,199 | 27,905 | 24,854 |
| Both | 114 | 458,409 | 363,814 | 94,595 | 40,405 | 36,455 |

All sizes are bytes. Compression was measured per file at gzip level 9
and Brotli quality 11. The other 606 files were byte-identical. The core
JavaScript bundle went from 731,618 to 702,976 bytes. The changed SVGs
went from 10,257 to 7,560 outline anchors across all three shapes.

The maximum RMSE was 4.73 at 512 px and 4.86 against the glass masters.
Other sizes are diagnostic. The largest difference was Sonnet flat at
16 px (18.54), where the new arcs omit a white underlay that affected
antialiasing. At 1024 px the highest error was Podcast Index flat (5.84).

- Sonnet uses three round-capped arcs and a disc. Audiomack and Playapod
  combine a recovered stroke with shorter fits of the remaining contours.
  The savings include simplification of the glass rims where applicable.
- Podchaser uses a stroked ring in both styles. The rim generator expands
  a stroked backdrop before transforming it, keeping the hole out of the
  shade region. The ring and the white P retain separate glass effects.
- Subscribe on Android and Reddit keep the vendored files intact. The
  scene records reviewed strokes keyed by the first 16 hex digits of the
  SHA-256 of each original path tag with LF line endings. Compilation
  rejects missing or ambiguous matches and keeps the original groups.
- The 2% scan still reports seven matches. Parasocial's pill stayed
  smaller as a fill. RSS keeps the dot and two different-width arcs in
  one path. YouTube Music retains the glass cutouts for the disc shadow.
  The 5% scan reports nine matches, adding Podcast Index's asymmetric
  wave in both styles. A stroke there and a circular ring for TrueFans
  exceeded the error limit, so both use compact filled contours.

## Nearly solid gradients and small-size rendering (2026-12-11)

The serializer replaces an opaque two-stop linear gradient with its
rounded sRGB midpoint when the endpoints differ by at most eight levels
in every channel. Each stop is then at most four levels from the solid
color. Run this after resource deduplication and before shortening IDs.
Only direct fill and stroke references qualify. Keep gradients used in
masks, gradient templates, CSS or fallback paints. Preserve radial
gradients, non-sRGB stops and varying opacity.

This saves 51,634 bytes across 48 exports for 11 platforms. Queue
accounts for 42,302 bytes. Its sweep keeps a separate color per wedge.
The largest gradient-only RMSE was 0.62 at 512 px and 0.80 or less at
16, 24 and 32 px against the preceding exports.

Four refinements add back 795 bytes across 15 exports. Three of those
also changed in the gradient pass. Flat Sonnet paints the same arcs in
white before blue to keep the disc out of the edge pixels. Flat Podchaser
overlaps pink and white discs and restores the navy center and notch,
while glass retains its stroked ring. Flat iCatcher splits the outer
wave at its apex. Sharing that change with glass raised Chrome RMSE to
5.16, so glass keeps its original waves. Listen Notes shifts the lens
center by 0.01 and narrows the radio strokes from 1.4 to 1.38 in both
styles. This brought Firefox's 512 px RMSE from 5.53 to 4.93.

| Exports in this pass | Files | Before | After | Saved | Gzip saved | Brotli saved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Flat | 27 | 127,420 | 103,402 | 24,018 | 3,047 | 2,284 |
| Glass | 33 | 255,876 | 229,055 | 26,821 | 2,965 | 2,271 |
| Both | 60 | 383,296 | 332,457 | 50,839 | 6,012 | 4,555 |

Sizes are bytes, compressed per file at gzip level 9 or Brotli quality
11. Of the 60 files, 48 shrank and 12 grew. The other 660 were unchanged.
The core JavaScript bundle fell from 702,976 to 686,690 bytes. Outline
anchors in the 60 files went from 7,614 to 7,635.

For all 213 exports changed since `aaa618cb`, render the matching old
and new SVGs at 16, 24, 32 and 512 px in Chrome, Firefox and macOS
WKWebView. Use an sRGB canvas over #888, with explicit SVG dimensions
and no resampling. The WebKit check used the system engine because
Safari remote automation was disabled. All three shapes passed the
512 px RGB RMSE limit of 5 in each engine. The largest change was 3.22
against the preceding exports and 4.93 against the last merge. The
largest difference between engines was 4.36 at 512 px. Separately, the
37 changed default glass icons had central RMSE at most 4.75 against
their Liquid Glass masters using the facet drift audit at 1024 → 256 px.

Small sizes are diagnostic. For each default flat icon, pool the nine
equally weighted squared RMSEs at 16, 24 and 32 px across the three
engines, then take the square root. Against the last merge, Sonnet went
from 14.68 to 9.44, Podchaser from 9.77 to 3.80, iCatcher from 8.07 to
7.52 and Listen Notes from 8.41 to 8.40. Antialiasing can still differ
visibly, particularly on Sonnet at 16 px.

## Solid backgrounds beneath gradients (2026-12-11)

Checked all 720 exported SVGs for a gradient painted over a solid fill.
Resolve groups, transforms and `<use>` references in paint order. Compare
matching geometry and check canvas coverage with `isPointInFill` on a
5 × 5 grid including the corners just inside the viewport. This catches
different path spellings and oversized backgrounds. Review masks, filters,
opacity and intervening paint before combining a pair. The scan found
15 matching files before the changes and none afterward.

- **iHeartRadio** uses the same radial gradient for the background and
  flat signal strokes. Compositing black at 0.6281 opacity over `#C6002B`
  gives the inner stop `#4A0010`. Move the four signal centerlines into
  the 32-unit canvas so their stroke samples the same coordinates. The
  Icon Composer bundle keeps its separate vignette.
- **Instagram glass** combines the first linear gradient with `#ff00c3`
  at each stop. The old second radial wash had a center at x = 51.2
  and a maximum radius of 6.541. Its visible area lay entirely outside
  the 32-unit canvas, so it was removed. Instagram flat is unchanged.
- **Spreaker** had an opaque linear gradient covering the white base.
  Map the gradient and the independent orange glow from the oversized
  448-unit artwork to the visible square. Keep the glow separate.

The 15 SVGs went from 89,805 to 84,951 bytes, removing 18 paint operations
across all shapes. Per-file compression saved 878 bytes at gzip level 9
and 722 bytes at Brotli quality 11. The other 705 files were byte-identical.

Compared with the preceding exports over #888 at 512 px, maximum RGB
RMSE was 1.00 in Chrome, 0.99 in Firefox and 1.68 in macOS WKWebView.
Central RMSE against the Liquid Glass masters was 2.17 for iHeartRadio,
4.36 for Instagram and 2.82 for Spreaker. Diagnostic renders covered
16, 24, 32, 64, 128, 256 and 1024 px too. At 16 px the changed edge
coverage on flat Spreaker measured 7.48 against the previous WebKit
render. WebKit's difference from Chrome fell from 8.22 to 3.37 there.

## Flat SVG layer and path review (2026-12-11)

Reviewed 120 default flat drawings in Exploded and Outline views. Tested
each of 625 paint operations by removing it alone. A low whole-icon error
can hide a missing detail. For example, removing Sonnet's white backing
scores 2.26 in Chrome at 512 px and 13.51 at 16 px. Keep it, along with
Podbean's glow and the colors of Queue's individual wedges.

The flat drawings now have 593 paint operations, 6,143 unique outline
anchors (previously 6,183) and 475 gradient stops (previously 534).
The largest individual reductions across all three shapes are Podcast
Guru (8,605 bytes), Airshow (6,689) and Wherever.Audio (5,267).

- Use flat-specific paints for selected small gradients in Airshow, Apple
  Podcasts, Pandora and Podcast Parrot. Fit the solid color to the visible
  pixels after compositing. The source retains the glass gradients.
- Share Podcast Guru's flower outline across both black passes and the
  shading. Move Wherever.Audio's halo onto the plate and share earcup
  transforms. Omit Moon FM's white backings, PodLP's duplicate background
  circle and Spreaker's inner star highlight from flat.
- Combine reviewed adjacent paths with matching attributes. Tripod goes
  from seven layers to two and SoundCarrot from 24 to 13. Preserve each
  subpath's starting position. Equal paint alone does not establish that
  merging is safe, especially for overlapping paths and even-odd fills.
- Drop unused group IDs, neutral wrappers and redundant gradient attributes.
  Carry inherited fill on the outer masked group. Rounded flat downloads
  use the default mask region, retaining user-space coordinates. Omitting
  explicit mask bounds saved 8,400 bytes with identical pixels at every
  tested size. The square downloads still have no canvas mask.

The build applies the reviewed path rewrites in
`packages/icons/scripts/flat-profiles.ts` only when the normalized flat
source matches its recorded SHA-256 prefix. Decimal precision is local to
the artwork's coordinate system. The serializer keeps the shortest of
the original path and the packed original, relative and absolute forms.
It leaves mask and clip geometry alone. When a drawing changes, remove
its profile or repeat the render comparison before updating the hash
from `flatSourceHash(sourceVariant(source, 'flat'))`. The profile test
flags stale entries. Keep Spotify's plain official artwork shared.

Measured against the exports immediately before this pass. Compress
each file separately with gzip level 9 or Brotli quality 11.

| Output | Before | After | Saved |
| --- | ---: | ---: | ---: |
| Flat superellipse | 261,192 | 226,206 | 34,986 |
| Flat iOS | 309,412 | 273,886 | 35,526 |
| Flat square | 235,381 | 204,490 | 30,891 |
| Flat total | 805,985 | 704,582 | 101,403 |
| Flat gzip | 338,630 | 309,153 | 29,477 |
| Flat Brotli | 299,373 | 274,534 | 24,839 |
| Core ESM | 685,080 | 669,896 | 15,184 |
| Core ESM gzip | 202,859 | 194,821 | 8,038 |
| Core ESM Brotli | 136,451 | 148,380 | −11,929 |

342 downloads shrank and 18 stayed byte-identical. No gzip file grew.
The square NPR and iOS Reddit downloads grew by two and three bytes
respectively under Brotli. Codegen compares serialized variants and
shares repeated long path strings between them. More icons now need
distinct flat entries, which increases Brotli size for the core bundle.
All 360 glass downloads and all 120 glass library entries are unchanged.

For every changed export, compare RGB over #888 at native resolution
in Chrome, Firefox and macOS WKWebView. The extra sizes exposed 18
drawings above 1 RMSE in the initial four-size selection. Retain more
precision or skip the path rewrite for these. The final maximum across
all three shapes and all three engines stays below 1 at each size.
150 changed downloads matched all tested pixels.

| Size (px) | 16 | 24 | 32 | 64 | 128 | 256 | 512 | 1024 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Maximum RGB RMSE | 0.959 | 0.813 | 0.869 | 0.831 | 0.891 | 0.950 | 0.979 | 0.994 |

## 2026-12-11 — Exploded View follow-up

Compared with the preceding flat pass, 18 of 720 SVGs shrank by 6,119 bytes
(1,411 gzip at level 9). The other 702 were byte-identical. Tested the three
download shapes over #888 in Chrome, Firefox and macOS WKWebView at 16, 24,
32, 64, 128, 256, 512 and 1024 px.

| Artwork | Styles | Bytes saved | Gzip saved | Maximum RGB RMSE |
| --- | --- | ---: | ---: | ---: |
| Queue | Both | 2,040 | 322 | 0 |
| Moon FM | Glass | 1,164 | 429 | 0 |
| Netflix | Both | 1,646 | 534 | 0.233 |
| Podbean | Flat | 1,269 | 126 | 0.985 |

Queue keeps all 34 wedges. Straight outer edges remain outside the clip.
Moon FM omits the zero-opacity underlay highlight and retains the imported
shade contour. Netflix reuses the stems with the rotated shadow gradient
in stem coordinates. That second placement adds 17 standalone outline
anchors per style. Central RMSE against the glass masters went from 1.140
to 1.135 for Netflix and stayed at 3.587 for Moon FM and 3.426 for Queue.
Podbean uses three glow passes at widths 7, 5.6 and 4.1. A single pass
reached 2.351 RMSE. Sonnet and Podcast Guru keep their repeated paints
because they change edge coverage.

Exploded View counts 587 flat and 1,206 glass paints. In 8 flat and 36 glass
stacks, the default view composites sibling paints that share a filter,
mask or opacity. Split groups exposes the input paints with the original
layer numbers and geometric clips. The outer silhouette still clips each
plane separately. Reassembling planes can therefore differ at the outer
edge. In the 512 px Chrome check, flat Queue went from 5.52 to 0.04 RMSE
and glass Moon FM from 10.56 to 0.53. These are inspection diagnostics,
separate from the download comparisons above.

## Flat symbols and wordmarks (2026-12-12)

Measured the default flat SVGs against the preceding exports. Across the
three shapes the 12 files shrank from 36,489 to 19,684 bytes, or 13,644 to
8,811 bytes with each file gzipped separately at level 9. The other 708
downloads, including every glass export, were byte-identical.

| Icon | Before (B) | After (B) | Peak RGB RMSE |
| --- | ---: | ---: | ---: |
| Fediverse | 1,512 | 877 | 4.255 |
| Podcast Guru | 7,089 | 3,655 | 4.901 |
| TuneIn | 2,349 | 803 | 1.791 |
| RSS | 931 | 915 | 0.051 |

- Fediverse draws the top asterisk once and places two translated copies
  below it. Outline View still shows all 30 vertices at each placement.
- Podcast Guru rotates one petal into eight positions. The last four
  retain their individual 80% fills. Two black shapes back the flower.
  The microphone keeps an offset silhouette, gradient face and black
  outline with cutouts. Painting a light stroke over solid black changed
  edge coverage too much at small sizes. Exploded View now has 15 paints,
  down from 18.
- TuneIn keeps the navy plate and one teal even-odd path. With the original
  letter contours, splitting the teal frame, navy rectangle, TUNE and IN
  into separate elements took 2,364 bytes. Reusing the N in that version
  brought it to 2,238. The compact path uses straight letter corners, two
  elliptical arcs for the U and a shared N in the scene source.
- RSS has 34- and 35-unit bands in the 256-unit source. A circle and two
  strokes took 959 bytes. Sharing a width of 34.5 took 924 bytes but
  exceeded 6 RMSE. Starting the filled arcs at the left and moving the
  scale onto the mark kept both widths.

Compare RGB over #888 in Chrome, Firefox and macOS WKWebView at 16, 24,
32, 64, 128, 256, 512 and 1024 px for all three shapes. For the default
shape also check every integer size from 16 through 128 px and 144, 152,
180, 192, 200, 384 and 768 px. Podcast Guru's peak occurred at 43 px in
Chrome. All reviewed comparisons stayed below 5.

## 2026-12-12 — Goodpods flat headphones

Keep the iPhone drawing's uneven headband, earcups and six sound marks.
The older badge adds a charcoal stroke that thickens the mark. Even without
that stroke, the aligned badge reached 7.04 RGB RMSE at 16 px in Firefox.

For flat, convert the original arcs to cubics, round both foreground paths
on a 608 × 608 grid and scale them back together by 1/19. Straighten
near-linear segments, combine collinear lines and drop the retraced segment
that encloses no area. Glass keeps the original paths.

The default SVG shrank from 6,341 to 3,046 bytes. Across all three shapes
the total fell from 19,200 to 9,315 bytes (9,042 to 4,442 gzipped separately
at level 9). The other 717 downloads were byte-identical. The core ESM
bundle now stores separate flat artwork, adding 2,816 bytes (1,261 gzip).

Compared with the previous flat downloads over #888 in Chrome, Firefox and
macOS WKWebView at every integer size from 16 through 128 px, plus 144, 152,
180, 192, 200, 256, 384, 512, 768 and 1024 px, the peak RGB RMSE across all
three shapes was 4.358 in Firefox at 1024 px.

## 2026-12-12 — Zvuk flat centerlines

Fitting the two edges of each inner band gave widths of 37.77 and 37.83
in the Android vector's 432-unit space. Both become 2.8 on the 32-unit
canvas. Use one stroke with two circular arcs and extend the butt ends
into the frame. Stroking the frame too changed small-size edge coverage
in Chrome and Firefox beyond the 5 RMSE target. Keep it filled, with
circular corners on the outer contour and four cubics on the inner one.
Glass retains the original Android path and derived rim.

Using the same 123 sizes, three shapes and three renderers as Goodpods,
peak RGB RMSE against the previous flat exports was 4.913 at 19 px in
Chrome. The default SVG shrank from 1,608 to 800 bytes. All three flat
files together fell from 5,009 to 2,585 bytes (2,496 to 1,433 gzipped
separately at level 9). The other 717 downloads were byte-identical.

## 2026-12-12 — Airshow flat balloon

The flat drawing in `platforms/airshow/scene.ts` follows the orthographic
logo camera in `Airshow.blend` (SHA-256 prefix `2911d20686c2c529`). Project
the mesh vertices into the camera's 314 × 423 frame, center it on a
512-unit square, and scale its height to 404 units. The canopy curves
follow the visible panel boundaries. The two rear yellow panels peek
over the shoulders. Two elliptical arcs form the inner wall of the lip
behind the basket opening. Paint the three stays above the basket and
beneath the collar. The side stays meet the sockets at (211, 390) and
(301, 390), and the rear stay ends at (256, 369) on the far rim.

The ten balloon paths and the plate keep their original geometry and
paint order. The 39 gradients in `fit.json` supply the base colors,
translucent shading and edge lighting. Linear and elliptical radial
gradients were fitted to the visible areas of the render with L-BFGS-B.
The compiler reuses paths for the overlays and strokes only the final
fill of each balloon path. Exploded View shows 29 paint layers. The
build needs neither Blender nor the reference image.

To reproduce the comparison, place the Blender logo render
(`svg/reference.png`, SHA-256 prefix `09f48f368f2f5cad`) at (2.528, 2.528)
with width and height 26.944 in the default icon's 32-unit viewBox.
Keep the mask and vertical plate gradient from `#0c0715` to `#261444`.
Render both SVGs at 1024 × 1024 with librsvg 2.63.4 and compute RMSE over
all RGB channels on the 0–255 scale. The solid drawing scored 27.14,
the earlier detailed SVG scored 5.59 and the fitted export scores 3.27.

The flat downloads are 27,163 bytes for the default shape, 27,757 for
square and 28,002 for iOS. The other 717 downloads, including every
glass shape, stayed byte-identical.

## 2026-12-12 — Shared Airshow balloon for Flat and Liquid Glass

The selected fit from 275 trials uses 14 gradients with 61 stops and
13 paint layers, including the plate. It preserves the ten balloon paths
above. Only the sides and gold panels need a second fill. The square
exports are identical after normalizing IDs. Rounded Glass exports add
the standard canvas rim. The package stores the artwork once.

| SVG | Default | iOS | Square | Default gzip level 9 |
| --- | ---: | ---: | ---: | ---: |
| Flat | 6,832 B | 7,351 B | 6,866 B | 1,633 B |
| Liquid Glass | 7,988 B | 8,555 B | 6,696 B | 1,821 B |

Both default exports score 4.893 RGB RMSE against the 1024 px Blender
reference above, with the same rim applied to the Glass reference.
The Flat export scores 4.958 in Chrome, 4.945 in Firefox and 4.995 in
WebKit. The other 714 SVG downloads stayed byte-identical.

`pipeline/airshow-flat/balloon.ts` generates the Icon Composer layer
from the same scene, leaving its two native backgrounds intact.
The 512 px recipe scores 1.79 against the native render, down from 1.98.
In the separate central-crop audit, Flat and the native light render
score 2.72 against each other (previously 2.00). Both moved closer to
the App Store raster, from 6.57 to 5.79 for Flat and 6.82 to 6.46 for
the native render.

## 2026-12-12 — JioSaavn and circle candidates

The JioSaavn Flat scene uses a circle at (16, 16) with radius 16 in
the existing transform. Its radius on the canvas is 10.28125, matching
the two halo circles. The petals, filters and Liquid Glass artwork stayed
unchanged. Each Flat export saves 60 bytes, or 107 bytes in total when
gzipped separately at level 9. The default is 2,286 bytes. Peak RGB RMSE
was 4.009 at 29 px in Chrome. All 717 other exports were byte-identical.

```sh
pnpm --filter @podlink/icons build:static
python3 pipeline/audit-strokes.py --circles --variant both
python3 pipeline/audit-strokes.py --circles --only gpodder --json
```

The read-only circle scan checks one square export per style. It fits the
center of the local bounding box and the mean of its two radii. The default
`--max-deviation` allows up to 2% of that radius. It skips compound paths,
open or dashed strokes and repeated laps. A match still needs a render check.

After the JioSaavn change the scan found 27 paths in 240 SVGs. A separate
check of the source before Flat path joining found two more discs in
LiSTNR and Global Player. A check for equal ellipse radii found four in
Wherever.Audio Glass. The following are trials only. Savings are raw bytes
across all three shapes per style. Peak RGB RMSE compares each trial with
its preceding SVG on #888 in Chrome, Firefox and WebKit at every size from
16 through 128 px plus 144, 152, 180, 192, 200, 256, 384, 512, 768 and 1024 px.

| Platform | Flat bytes saved | Glass bytes saved | Peak RMSE |
| --- | ---: | ---: | ---: |
| gPodder | 849 | 849 | 2.64 |
| LiSTNR | 375 | 486 | 3.76 |
| Xiaoyuzhou | 402 | 450 | 4.05 |
| Apple Podcasts | 336 | 456 | 2.32 |
| Global Player | 159 | 537 | 2.31 |
| Overcast | 216 | 303 | 1.65 |
| JioSaavn | Already applied | 180 | 4.46 |
| Podimo | 78 | 78 | 2.41 |
| Wherever.Audio | — | 144 | 0.31 |

Those trials save 5,898 bytes (2,181 gzipped separately). Spotify's disc
deviates from a circle by only 0.03% of its radius but replacing it in
either style reached 7.22 RMSE at 19 px in Chrome, above the limit of 5.

## 2026-12-12 — Adopted circles and Spotify edge rendering

Applied the nine passing candidates above. The 21 Flat exports save
2,469 bytes and the 27 Liquid Glass exports save 4,182 bytes, in addition
to the earlier JioSaavn Flat change. These 48 files save 2,564 bytes when
compressed separately with Node zlib at gzip level 9. The other 672 files
were byte-identical. The highest RMSE across the same sizes, engines and
shapes was 4.464 for JioSaavn Glass at 19 px in Chrome.

Regenerating the specular rims from the new geometry changed the final
size of several Glass exports. Apple’s refraction calculation now reads
the native circles directly. Their centers and radii match the previous
calculation exactly, and both inputs produced identical raw refraction
paths. Retain the compact versions in `derived.json`. Xiaoyuzhou’s globe
now matches the existing refraction clip at (16, 16) with radius 9.08.
Its rear orbit, clip and imported refraction contours stayed unchanged.

The separate native comparison uses the central crop of a 256 px image.
All nine stayed below 5 against the local native masters. The largest
increase was gPodder, from 1.30 to 1.75. The dev snapshot now includes
the current results for these nine. Several previous Store scores differed
from a fresh run on the original exports. Comparing old and new SVGs
against the same local Store images gave a maximum increase of 0.03.

Spotify stayed unchanged. At 19 px the four-cubic disc deviates from the
fitted circle by at most 0.0024 px radially. The first point lies 2.28°
clockwise from the top. In Chrome, replacing it with a standard four-cubic
approximation starting at that same angle scored 0.23. Starting at the
top scored 5.41. A native circle scored 7.22 with or without the black
waves. All differences were within 0.75 px of the disc boundary. Rendering
at 2432 px and averaging each 128 × 128 block into one pixel reduced the
circle score to 0.085. Direct small-size rasterization dominates this error.

A separate trial used integer coordinates and smooth cubic commands to
keep the four segments in their original orientation. It saved 133 bytes
per export and peaked at 3.321 across the six exports, three engines and
123 sizes. Only the trial uses this path.

## 2026-12-13 — Spotify disc

Replaced the four cubic curves with a circle centered at (337.185, 337.189)
with radius 336.588 in the original group. The three waves are unchanged.
The six Flat and Liquid Glass SVGs saved 1,002 bytes (477 bytes compressed
separately at gzip level 9). Against the preceding exports at 1024 × 1024,
RGB RMSE was 1.605 in Chrome, 1.284 in Firefox and 0.213 in WebKit for
each style and shape. Antialiasing at smaller sizes can vary by renderer.
