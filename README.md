# refraction

Podcast platform icons from [Podlink](https://pod.link), in two facets:
flat vectors for the web and Liquid Glass icons rendered by Apple's own
renderer. It covers 115 platforms: podcast apps, music services,
membership, support and social platforms. The project is in the spirit of
[svgl](https://github.com/pheralb/svgl).

| Facet | What it is | How it ships |
| --- | --- | --- |
| **Flat** | 32×32 vectors in three shapes (superellipse, iOS and square), each as `glass` (approximating Liquid Glass) and `flat` | [`@podlink/icons`](packages/icons): React components, SVG strings and static SVGs |
| **Liquid Glass** | Each platform's `.icon` bundle, rendered by Icon Composer (Default appearance) | Downloads on [icons.podlink.com](https://icons.podlink.com), served from `icon-assets.podlink.com/<version>/` |

```sh
npm i @podlink/icons
```

## Contributing an icon

Each platform is one folder, `platforms/<id>/`. Adding a platform means
adding that folder. [CONTRIBUTING.md](CONTRIBUTING.md) covers the artwork
rules, `meta.json`, the flat `icon.svg` and the checks to run. If you can't
open a PR, [request an icon](../../issues/new?template=request-icon.yml).
App developers can [submit their `.icon` file](../../issues/new?template=submit-icon.yml).

## Repository layout

```
platforms/<id>/       source of truth: meta.json, icon.svg, <Name>.icon/
packages/icons        @podlink/icons, the published flat icon library
packages/refraction   Liquid Glass render staging (private; holds the release version)
packages/engine       procedural recipes that re-render the bundles in JS (research)
apps/web              directory site and static JSON API (icons.podlink.com)
pipeline/             validation, generators, maintainer tools, measurement ledger
docs/                 icon format reference and per-release provenance records
.claude/skills/       agent playbooks: sourcing, flat assembly, glass-to-recipe
```

## Develop

```sh
pnpm install
pnpm validate                          # structural checks (CI runs these)
pnpm --filter @podlink/icons build     # flat icons: codegen, static SVGs, lib
pnpm --filter @podlink/icons test
pnpm dev                               # site on http://localhost:4173
```

Everything above runs on any OS. Rendering Liquid Glass needs macOS with
Icon Composer, and only maintainers do it, at release time. See
[pipeline/README.md](pipeline/README.md) for the generators.

## Credits and artwork

The site design follows [svgl](https://github.com/pheralb/svgl) (MIT) by
[@pheralb](https://github.com/pheralb). Bundle extraction uses
[decant](https://github.com/kylebshr/decant). The code is MIT. **Icon
artwork belongs to each platform's owner.** It is reproduced only to
identify the platform. We act on takedown requests promptly; see
[CONTRIBUTING.md](CONTRIBUTING.md#artwork-policy).
