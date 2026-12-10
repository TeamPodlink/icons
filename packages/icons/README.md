# @podlink/icons

Podcast platform icons as React components, SVG strings and static SVG
files. It covers podcast apps, music services, membership, support and
social platforms. The directory is [icons.podlink.com](https://icons.podlink.com).

```sh
npm i @podlink/icons
```

No runtime dependencies. React is an optional peer dependency, needed only
for `@podlink/icons/react`.

## React

```tsx
import { PlatformIcon } from '@podlink/icons/react'

<PlatformIcon platform="overcast" />
<PlatformIcon platform="pocketcasts" shape="ios" size={48} />
<PlatformIcon platform="spotify" variant="flat" decorative />
```

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `platform` | `string` | required | Platform id or alias |
| `shape` | `'superellipse' \| 'ios' \| 'square'` | `'superellipse'` | Outer shape. `ios` is the Liquid Glass app-icon outline |
| `size` | `number` | `32` | Width and height in px |
| `variant` | `'glass' \| 'flat'` | `'glass'` | `glass` adds the effects that approximate Liquid Glass. `flat` draws the plain artwork |
| `specular` | `boolean` | `true` | The rim of light along the top and bottom edges of the rounded shapes, in the glass variant |
| `aria-label` | `string` | `"{name} icon"` | Accessible label |
| `decorative` | `boolean` | `false` | Hides the icon from assistive technology |
| `className`, `style` | | | Passed to the `<svg>` |

Components take props only, with no context or browser APIs, so they
render in React Server Components.

## Core

```ts
import { getIconData, getPlatform, resolvePlatformId, getPlatformsByCategory } from '@podlink/icons'

getIconData('overcast')          // { viewBox, content, ... } SVG strings
getIconData('overcast', 'flat')  // without the glass effects
getPlatform('Pocket Casts')      // { id, name, active, categories, ... }
resolvePlatformId('amazon')      // 'amazonmusic'
getPlatformsByCategory('music').filter((p) => p.active)
```

Lookups accept ids and aliases in any script, ignoring case, accents,
spaces and punctuation.
Use `platforms` for the full list and `PLATFORM_CATEGORIES` for the
category order. `shapes.<shape>` gives the outline and rim markup for
custom renderers.

Filter on `active` when you show platforms someone can choose from. A
deprecated platform has `active: false` and a `deprecated.reason`. Its id
still resolves until the next major release.

## Static SVGs

```
@podlink/icons/static/icons/<id>.svg          superellipse
@podlink/icons/static/icons/<id>-ios.svg      iOS
@podlink/icons/static/icons/<id>-square.svg   square
```

Each also comes as `-flat` (`<id>-flat.svg`, `<id>-flat-ios.svg`,
`<id>-flat-square.svg`).

## Liquid Glass

The real Liquid Glass renders aren't in this package. Download them from
[icons.podlink.com](https://icons.podlink.com), or embed them from the
immutable CDN described in the site's guide.

## License

The code is MIT. Platform names and artwork belong to their owners and
are reproduced only to identify the platform; see
[NOTICE.md](NOTICE.md). [CHANGELOG.md](CHANGELOG.md) lists changes and
breaking removals.

To add or fix a platform, see
[CONTRIBUTING.md](https://github.com/TeamPodlink/icons/blob/main/CONTRIBUTING.md).
