# Figma component library

From the repository root, using Node 24 and the project's pnpm version:

```sh
pnpm install
pnpm export:figma
# Optional destination:
pnpm export:figma --out ./dist/Podcast-Apps.fig
# Full repository collection, including tools and other platforms:
pnpm export:figma --all
```

Import `dist/figma/Podcast-Apps.fig` into Figma. Each platform has its own named
component set with one 32 × 32 **Square** variant. The default collection has
65 component sets.
Use Figma's Scale tool to resize instances.

Each component set has a clickable documentation link to the platform's `url`
from `platforms/<id>/meta.json`, labeled with the platform name and “website”.
The sets match the supplied `component-set-example.fig`: native Figma variant-set
metadata and a purple dashed outline with 5 px corners.
The exporter explicitly writes Figma's `isStateGroup` and
`stateGroupPropertyValueOrders` fields because OpenPencil 0.16's default writer
only marks newly created component sets through its own plugin metadata.

## Podcast linkapp scope

The default export includes 39 platforms/actions from
[Linktree's published Podcast list](https://linktr.ee/help/en/articles/5471369-supported-platforms-for-music-and-podcast-links)
that are represented in this repository, plus 26 additional destinations.
Sonnet is included. Discontinued services and creator tools from the published
list are not restored. This is a design-library selection, not a claim that
Linktree has implemented the additions or that every service accepts every feed.

The additions are AntennaPod, Anytime Player, Audacy, Castamatic, Downcast,
Fountain, Global Player, Hark, iCatcher, Moon FM, Netflix, Neuecast, Playapod,
Podcast App, Podimo, Podkicker, Podurama, Podverse, Queue, Radio Thmanyah,
RSSRadio, SiriusXM, Snipd, TrueFans, Xiaoyuzhou, and Yoto. Evidence covers public
show links, feed subscription links, app URL schemes, and official podcast
catalogs. Queue, Neuecast, Netflix, and Yoto are included by explicit user request.
App-only schemes and subscription/market restrictions still need integration handling.

[figma-podcast-linkapp.json](figma-podcast-linkapp.json) records the selection,
sources, and exclusions, reviewed October 17, 2026. Research/discovery services,
hosting tools, email utilities, and unrelated or narrowly focused ecosystems are
outside this export except for the explicitly included Netflix and Yoto.
Airshow and ’sodes are held for verification
of a show/feed handoff; this does not mark them discontinued. New repository
platforms stay out until explicitly added to the manifest. Queue and Neuecast
are included while verification of their show/feed handoffs remains pending.

gPodder, podStation, CurioCaster, Wavlake, PodLP, Parasocial, Podcast Parrot,
and Metacast are excluded from this scope by explicit user request. They remain
in the full repository catalog; exclusion does not mark them discontinued.

`--all` exports every active repository platform to
`dist/figma/Podcast-Apps-All.fig`. `--out` works with either scope. The website
and icon packages continue to use the full catalog.

## Artwork and verification

Apple Podcasts embeds the 1024 × 1024 Liquid Glass master at
`packages/refraction/assets/apple.png`. It displays at 32 × 32 with its
native squircle silhouette, and the `.fig` preserves the original PNG bytes.
If the master is missing, run `node pipeline/build-assets.mjs --only apple`
before exporting.

The exporter rebuilds the static Square SVGs and imports them as editable
vector artwork for every other platform.
It outlines every SVG stroke before transforms and preserves its paint, caps,
and joins. This includes inherited strokes on reused shapes. The source SVGs
retain their authored strokes. It imports paths, gradients, clipping and masks as
editable vector layers. All generation is
local and requires no Figma account or API token.

Alongside the `.fig`, it writes:

- `.png`: a preview rendered from the serialized file after reading it back.
- `.json`: scope, inclusion/exclusion reasons, source assets and their raster/vector
  formats, embedded image hashes and dimensions, counts, and SVG filters approximated as native
  effects. Complex shadows on Castro, Queue, and Tunestr may differ from the SVG.

The export validates each platform's native Figma component-set flag, variant
metadata, documentation link, outline, and Square variant. It also checks
that Apple's embedded PNG matches its master and that every other platform uses
vector artwork with outlined strokes. The checks read the serialized file back
through the pinned OpenPencil `.fig` library.

Run the mask and gradient regression checks with:

```sh
node --test pipeline/figma-svg.test.mjs pipeline/figma-component-set.test.mjs
```
