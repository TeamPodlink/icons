# Podcast Icon Studio

[Browse 120 platform icons](https://icons.podlink.com) from [Podlink](https://pod.link),
including podcast players, music services, membership platforms and social apps.

| Format | When to use it | Where to get it |
| --- | --- | --- |
| Flat SVG | You want the artwork without added lighting or shadows. | [Studio](https://icons.podlink.com) or [`@podlink/icons`](packages/icons) |
| Glass SVG | You want a scalable approximation of Apple’s Liquid Glass lighting. | [Studio](https://icons.podlink.com) or [`@podlink/icons`](packages/icons) |
| Liquid Glass PNG, AVIF or WebP | You want the image Apple’s Icon Composer renders from the app’s `.icon` bundle. | [Studio downloads and embeds](https://icons.podlink.com/docs/guide) |

## Inspect or download an icon

Open an icon such as [Overcast](https://icons.podlink.com/icon/overcast)
and switch between **Liquid Glass** and **Flat**. Zoom in, press
**Ctrl+Y** to inspect SVG outlines, or use **Exploded view** to see the
layers separately.

Copy or download the selected SVG. With **Liquid Glass** selected, you can
also download a 1024 px PNG, choose an AVIF or WebP size, or use
**Copy → Embed HTML** for a responsive `<picture>` element served from
Podlink’s versioned CDN.

## Use the icons in code

```sh
npm install @podlink/icons
```

```tsx
import { PlatformIcon } from '@podlink/icons/react'

export function OvercastIcon() {
  return <PlatformIcon platform="overcast" variant="flat" shape="ios" size={48} />
}
```

By default, `PlatformIcon` renders a 32 px `glass` SVG with a
`superellipse` outline. The package also includes `ios` and `square` shapes.

React is optional. You can use the core API or load a complete static SVG
such as `@podlink/icons/static/icons/overcast-flat-ios.svg`.

```ts
import { getIconData, getPlatform } from '@podlink/icons'

const platform = getPlatform('Pocket Casts') // platform?.id is 'pocketcasts'
const artwork = getIconData('overcast', 'flat') // SVG content and viewBox
```

See the [package README](packages/icons/README.md) for component props,
platform aliases and static filenames.

## Develop locally

For the same setup as CI, use the latest Node.js 22 release and pnpm 10.15.0. The dev command builds the icon
package and generates the site data before starting [Vite](http://localhost:4173).

```sh
pnpm install --frozen-lockfile
pnpm dev
```

After installing dependencies, run the CI checks.

```sh
pnpm validate
node pipeline/scene/compile.ts --check
pnpm --filter @podlink/icons build
pnpm --filter @podlink/icons test
pnpm --filter web build
```

Only maintainers rendering new Liquid Glass assets need macOS and Icon Composer.

## Contribute an icon

[Request a missing icon](https://github.com/TeamPodlink/icons/issues/new?template=request-icon.yml)
with a store link, or [submit your app’s .icon bundle](https://github.com/TeamPodlink/icons/issues/new?template=submit-icon.yml).

To add or fix artwork in a pull request, start with the platform’s folder
in [`platforms/`](platforms). The [contributing guide](CONTRIBUTING.md)
covers artwork sources, metadata and validation. Check the
[pipeline guide](pipeline/README.md) before editing a generated `icon.svg`.

## Repository layout

| Directory | Contents |
| --- | --- |
| [`platforms/`](platforms) | Metadata, SVG artwork, scene sources and Icon Composer bundles |
| [`packages/icons/`](packages/icons) | Published SVG library and React components |
| [`packages/refraction/`](packages/refraction) | Liquid Glass release version and render staging |
| [`packages/engine/`](packages/engine) | Experimental JavaScript renderer |
| [`apps/web/`](apps/web) | Podcast Icon Studio |
| [`pipeline/`](pipeline) | Generators, validation and artwork measurements |
| [`docs/`](docs) | Icon format reference and release provenance |

## Credits and artwork

The site design follows [svgl](https://github.com/pheralb/svgl) (MIT) by
[@pheralb](https://github.com/pheralb). Bundle extraction uses
[decant](https://github.com/kylebshr/decant). The code is MIT. **Icon
artwork belongs to each platform's owner.** It is reproduced only to
identify the platform. We act on takedown requests promptly. See
[CONTRIBUTING.md](CONTRIBUTING.md#artwork-policy).
