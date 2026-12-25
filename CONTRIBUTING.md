# Contributing

Each platform lives in one folder, `platforms/<id>/`. Adding a platform
means adding that folder; everything else (the npm package, static SVGs,
the site and the JSON API) is generated from it.

There are three ways to contribute, depending on what you have:

| You have | Do this |
| --- | --- |
| A platform we're missing, and no artwork | Open a [Request an icon](../../issues/new?template=request-icon.yml) issue with the store link. Maintainers source the artwork. |
| Your own app's `.icon` file (you're the developer) | Attach it to a [Submit an icon](../../issues/new?template=submit-icon.yml) issue, or open a PR ([Liquid Glass bundles](#liquid-glass-bundles)). |
| An official vector of the platform's icon | Open a PR adding the platform folder, following [Add a platform](#add-a-platform). |

## Artwork policy

- **Official artwork only.** Artwork must come from the platform itself.
  That means the icon its app ships, or the brand assets it publishes.
  We don't accept fan redesigns, mockups or freehand recreations.
- **Measured drawings are a maintainer step.** Some platforms have no
  official vector, or one that doesn't match the shipped icon. For these,
  maintainers fit a drawing to the shipped icon and keep it only if it
  measures closer. [Measured redraws](#measured-redraws-and-glass-effects)
  explains how.
- **The artwork isn't ours.** It belongs to each platform's owner and is
  reproduced only to identify the platform. Code is MIT; artwork is not
  (see [packages/icons/NOTICE.md](packages/icons/NOTICE.md)). If you own
  an icon here and want it changed or removed, open an issue or email the
  maintainer, and we'll act promptly.
- **Current platforms only.** A platform must be live and have a podcast
  use: listening, membership, support, social, video or a podcast resource.
  See [Retire a platform](#retire-a-platform) for services that close.

## Add a platform

### 1. Choose an id

Use flat lowercase alphanumerics, with no hyphens: `pocketcasts`,
`bbcsounds`. The id is permanent: published ids are a public API. Put
other spellings in `aliases`.

### 2. Write `meta.json`

```json
{
  "name": "Pocket Casts",
  "active": true,
  "categories": ["podcasts"],
  "url": "https://pocketcasts.com",
  "guidelinesUrl": "https://pocketcasts.com/podcast-producers/",
  "flatSource": "official",
  "added": "2026-12-10"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `name` | yes | Display name with the brand's own capitalisation (`TIDAL`, `’sodes`) |
| `active` | yes | `true`. Set `false` only when [retiring](#retire-a-platform) a platform |
| `categories` | yes | One or more of `podcasts`, `music`, `membership`, `support`, `social`, `video`, `resources` ([platform-categories.json](packages/icons/src/data/platform-categories.json)). Put the primary category first |
| `url` | yes | The platform's `https://` home page |
| `flatSource` | with `icon.svg` | `"official"` if the paths come from the platform's own vector; `"drawn"` if they were measured or traced |
| `added` | yes | The date the platform was added, `YYYY-MM-DD` |
| `guidelinesUrl` | no | The brand or linking guidelines page |
| `aliases` | no | Other names that should resolve to this platform (`amazon` → `amazonmusic`). Case, spaces and hyphens are already normalised, so `Pocket Casts` needs no alias |
| `liquidGlass.bundles` | maintainers | Liquid Glass bundle entries; see [below](#liquid-glass-bundles) |

### 3. Add `icon.svg`

The flat icon is a full-bleed 32×32 square. The library applies the
outer shape, so don't round the corners yourself.

- Set `xmlns="http://www.w3.org/2000/svg"` and `viewBox="0 0 32 32"`.
- Paint the background plate edge to edge (`<path d="M0 0h32v32H0z"/>`).
  Put the mark on top, scaled uniformly from the official vector.
- Keep the official paths and colours. Put any placement in a
  `transform`, not in rewritten coordinates.
- Use plain sRGB hex colours. If you write `color(display-p3 …)`,
  validation checks that it is a real P3 value.
- Optionally start with a comment naming the source URL and retrieval
  date. Don't put `--` inside it: that makes the XML invalid and
  renderers drop the file.
- Don't add shadows, blurs or other effects that imitate Liquid Glass.
  Maintainers add those, with markers, in a later step.

The superellipse, iOS and square shapes all come from this one file. Use
the optional `icon-superellipse.svg`, `icon-ios.svg` or `icon-square.svg`
only when the mark must be redrawn for one shape. They take the same
`viewBox`. See [vector shapes](pipeline/vector-shapes.md).

### 4. Check it

```sh
pnpm install
pnpm validate                          # structure, metadata, colours, markers
pnpm --filter @podlink/icons test      # generates the library, then tests every icon
pnpm --filter @podlink/icons validate  # icon sources (after test or build)
pnpm dev                               # look at it on http://localhost:4173
```

CI runs the same checks, plus the package and site builds. Look at the
new icon on the site in all three shapes, at small and large sizes.

### 5. Open the PR

- Add a line under `## Unreleased` → `### Added` in
  [packages/icons/CHANGELOG.md](packages/icons/CHANGELOG.md).
- In the PR description, link the official source for the artwork and
  say when you retrieved it.
- Don't commit generated files: renders, `static/`, `dist/` or `*.gen.json`
  files. `.gitignore` covers them.

## Liquid Glass bundles

An `.icon` bundle is the Icon Composer source of an app's Liquid Glass
icon. Every platform has one, at `platforms/<id>/<Name>.icon/`.

**App developers:** export the `.icon` from Icon Composer or your Xcode
project. Add it to the platform folder with no `.DS_Store` files, under
8 MB. Then register it in `meta.json`:

```json
"liquidGlass": {
  "bundles": [
    { "slug": "myapp", "title": "My App", "variant": null, "file": "MyApp.icon" }
  ]
}
```

The `slug` is the platform id. An alternate icon adds a suffix
(`myapp-dark`), though none ship today. Submitting your own bundle also
gives us permission to include the icon.

`pnpm validate` then reports `never rendered (no renderHash)`. **That
failure is expected.** A maintainer renders the bundle on a Mac, which
records `renderHash`, `hasDark`, `source` and the store ids. Don't
commit rendered images.

**Everyone else:** you don't need to provide a bundle. Maintainers either
extract the shipped one from the app or build one from `icon.svg`.

## Update or retire a platform

### Update an icon

When a platform redesigns, replace the artwork and say what changed in
the CHANGELOG under `### Changed`. Two cases need care:

- If `platforms/<id>/scene.ts` exists, **`icon.svg` is generated.** Edit
  `scene.ts` or `fit.json`, then run `node pipeline/scene/compile.ts --only <id>`.
  CI fails if `icon.svg` was edited by hand. See
  [Scene sources](pipeline/README.md#scene-sources).
- If the bundle changes, it must be rendered again before validation
  passes.

### Retire a platform

When a service closes or drops podcasts:

- **Published in an npm release:** deprecate it. Set `"active": false`
  and `"deprecated": { "since": "<next version>", "reason": "…" }`. The
  site hides it, and the id keeps resolving until the next major release,
  when it is removed. Update the pinned list in
  [removed.test.ts](packages/icons/src/core/removed.test.ts).
- **Never published:** delete the folder, its engine recipe
  (`packages/engine/recipes/<slug>.mjs` and its `recipeSlugs` entry),
  its NOTICE entry and any test pins.

Record either under `### Deprecated` or `### Breaking` in the CHANGELOG.

## Maintainers

Everything below runs on a maintainer Mac. It needs Icon Composer
(`ictool`), Chrome, and a Python environment with numpy and Pillow.
Sourcing also needs `ipatool`, `decant` and `apktool`.

### Bringing a new platform to parity

Each step has a playbook in `.claude/skills/`, written for agents and
just as usable by hand:

1. **Source**: find the icon the app actually ships (iOS via
   `ipatool`/`decant`, Android via the APK). Playbook:
   [ipatool](.claude/skills/ipatool/SKILL.md).
2. **Bundle**: adopt the decanted `.icon`, or build one from `icon.svg`
   with `pipeline/build-svg-icons.mjs`.
3. **Render**: `node pipeline/build-assets.mjs --only <slug>` records
   `renderHash`.
4. **Flat**: assemble or redraw `icon.svg` from the bundle and score it.
   Playbook: [icon-to-flat-svg](.claude/skills/icon-to-flat-svg/SKILL.md).
5. **Recipe**: `node pipeline/build-recipes.mjs --only <slug>`, then
   `--adopt <maxRmse>`. Playbook:
   [glass-to-lut](.claude/skills/glass-to-lut/SKILL.md).

### Measured redraws and glass effects

The `glass` variant of a flat icon approximates its Liquid Glass render:
specular rims, shadows and translucency fades. Each added effect carries
a `data-variant="glass"` or `data-flat-<attr>` marker, so the `flat`
variant can drop it. Validation fails on unmarked effects. If the brand
itself drew an effect, list it in
[brand-effects.json](pipeline/brand-effects.json).

Redraws and effects are kept only if they lower the score from
`node pipeline/audit-facet-drift.mjs --only <id>`. The score compares the
flat icon with the render of its bundle or with the store artwork. Record
the result in [pipeline/README.md](pipeline/README.md).

### Release

```sh
pnpm release            # or: pnpm release major|minor|patch|<x.y.z>
```

Run it from a clean, up-to-date `main`. It picks the version from
`## Unreleased` in the CHANGELOG: `### Breaking` is a major release,
`### Added` a minor one, anything else a patch. Then it:

1. bumps the versions, renders every bundle and runs the checks
2. publishes the rasters to R2 and verifies every file
3. pushes `main`, which deploys the site
4. pushes the tag, which publishes to npm from
   [release.yml](.github/workflows/release.yml), and creates the GitHub release

If it stops, fix the cause and run it again. It resumes the same version
and never overwrites published files. `--dry-run` checks the logins and
prints the version.

There are no keys or one-time passwords. It uses the logins that `gh`,
`cf` and Wrangler keep on the Mac, and names the one to renew if it has
expired. npm trusts the workflow file itself (trusted publishing). To set
that up again:
`npm trust github @podlink/icons --file release.yml --repo TeamPodlink/icons --allow-publish`.

An icon merged between releases offers only SVGs on the site. Its PNG,
AVIF and WebP downloads appear with the next release.

## Where things are written down

| Topic | Where |
| --- | --- |
| Script reference, scene sources, the measurement ledger | [pipeline/README.md](pipeline/README.md) (long; search for the platform id or a heading) |
| The `.icon` format, as observed | [docs/icon-format.md](docs/icon-format.md) |
| Sources and hashes for each batch of additions | [docs/](docs/README.md), [pipeline/platform-additions-2026-10/](pipeline/platform-additions-2026-10/README.md) |
| Procedural recipes and calibration | [packages/engine/README.md](packages/engine/README.md) |
| Agent playbooks | [.claude/skills/](.claude/skills) |
