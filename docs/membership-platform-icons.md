# Membership platform icons

Retrieved December 8, 2026. All five flats use official vector geometry on
32 × 32 full-bleed plates. Each mark is uniformly scaled and centered.

| ID | Official vector source | Flat treatment and placement |
| --- | --- | --- |
| `supercast` | [Plated waveform SVG](https://cdn.prod.website-files.com/614de09034e9eb7ea9d96614/66c48e88457d14248b2af589_sc-logo-1.svg), referenced by the [homepage stylesheet](https://cdn.prod.website-files.com/614de09034e9eb7ea9d96614/css/supercast-new.webflow.shared.37e3d2973.min.css) | White on the SVG's coral `#F65F5A`. Translate (−3.34051, −3.23), scale 0.6. |
| `memberful` | `memberful-mark-black.svg` in the [official download](https://memberful.com/memberful-brand.zip) from [Memberful Brand](https://memberful.com/brand) | The current `#121212` M on white `#FFFFFF`, matching the [touch icon](https://memberful.com/apple-icon.png?apple-icon.20vwhq52b7qvq.png). Translate (3.87646, 7.90415), scale 0.7. The mark is 16 px tall at the 32 px icon size. |
| `supportingcast` | Six shapes from the [developer site's logo SVG](https://media.supportingcast.fm/images/logos/SC_logo_white.svg?d=1613502623) | Original colors on the [homepage stylesheet's](https://cdn.prod.website-files.com/5e951f9a53bc521f4c97d83c/css/supporting-cast-new.webflow.shared.d49aed7ba.css) white `#FFFFFF` page background. Translate (5.074, 5.056), scale 0.18. The Dark glass variant keeps all six original colors, as `SC_logo_white.svg` (the developer site's logo for dark backgrounds) does; the [homepage footer logo](https://cdn.prod.website-files.com/5e951f9a53bc521f4c97d83c/64b1a480155380f72858fd68_Logo.png.webp) whitens four shapes instead, which loses the mark (maintainer's call, 2026-12-08). |
| `glow` | The whole logo, one path verbatim, from [Glow's website logo SVG](https://cdn.prod.website-files.com/5ccc82f437a19df3b2dd50e8/5cd5a4a2899e70a2598489bb_GLOW-logo-RGB-turquoise.svg) (turquoise `#69FFDB` badge with "glow" knocked out), referenced in the March 22, 2025 homepage capture in [Common Crawl CC-MAIN-2025-13](https://index.commoncrawl.org/CC-MAIN-2025-13-index?url=www.glow.fm%2F&output=json) | On royal purple `#5A32D6`, sampled from the [archived homepage's touch icon](https://cdn.prod.website-files.com/5ccc82f437a19df3b2dd50e8/5cdc4b8da4217ff03e1710b9_GLOW-G-RGB-royal-webclip.png), so the knocked-out letters read purple. 26 wide, centred: translate (3, 5.31454), scale 0.05511. |
| `acastplus` | **Drawn.** Acast's wordmark, verbatim from the [acast.com](https://www.acast.com/) header SVG, plus a `+` traced from Acast's ["Acast+ Access" lockup](https://images.typeform.com/images/n7zF9ayJeRFU/image/default) with "Access" dropped | Cream `#FFF7E4` measured from that lockup, on navy `#0A0A21` from Acast's [sign-in favicon](https://cdn.acast.com/images/favicons/favicon-32x32.png). Lockup 25 wide, centred. |

Glow's homepage now redirects to Libsyn. The flat first used the lowercase g
alone; at small sizes it was not distinct enough, so the flat now carries the
whole badge logo (2026-12-08).

The Acast+ homepage and the two public show links checked redirect to Acast's
shared sign-in page. The lockup was registered against the raster: the
vector wordmark matches it to 0.35/255 away from edges (scale 0.66487,
translate (17.485, 14.452) in raster pixels). The `+` is two identical
ribbons, one turned 180° onto the other, split by a 45.7° gap; each arm fades
linearly from opacity 1 at its end to 0.661 at the fold, where the vertical
stem is opaque. Fit parametrically (rounded polygon with measured fillets)
against the raster's alpha: RMSE 3.97/255 over the `+` box, 3.06 away from
edges. Because the `+` is traced, `flatSource` is `drawn`.

## Source SHA-256

| File | SHA-256 |
| --- | --- |
| `sc-logo-1.svg` | `67972674620d6e6c0988c23310cdea8106e8bcf3de1bbd5f9aad274d6a81ea9e` |
| Supercast homepage CSS | `a0f395729f554a2bfb0b23eff279d44965f6d811ad5ac8bc10253e2e429f5b45` |
| `memberful-brand.zip` | `2cbfe354cc27967a643454cccec9bd98d95a4f0f1c36995a0e78d5821bb0242f` |
| `memberful-mark-black.svg` | `e6ff3259fb8b851db7d18284bc44dab5fde74ff68b4511e7da650ba083bada5d` |
| Memberful touch icon PNG | `2f0b1375faad9c1eb79aed99f0794231d06a147ea5e0f15d37f9c2d6f96ec7ad` |
| `SC_logo_white.svg` | `a1ab071473db96c59a891f028d194ca5c4f1951167112a920ebe7488edabe7ae` |
| Supporting Cast homepage CSS | `03a3fe168e1e631b3d7c34ec8eb64cea934d38846bac0cc26d05e0f7fe1c4a54` |
| Supporting Cast footer WebP | `0a290dd592a004307238b722a4c52ad426db3570ffdec6821d3b9e2e4e9bf64b` |
| Glow archived homepage HTML | `75255568f22475c40b058a5930ccd27fa8ef82f7721c054d32dde4209ac3ddd0` |
| `GLOW-logo-RGB-turquoise.svg` | `324283060dcbb2aee15d17bb1b49298a9dd0bea603ed20f7b614914bd641c47d` |
| `GLOW-G-RGB-royal-webclip.png` | `400435bcd0f287c85b92666bef8bb845abda753fea018957a15d08996a85d23a` |
| Retrieved Acast sign-in HTML, including per-request OAuth parameters | `50b59140d346ade46927f6968997fb0ad7b6699400d591da18b0627631c71a02` |
| Acast sign-in `<svg>` element, extracted byte for byte | `bc211e3f17b16e707425402229e376838e95001bb3f467df2c010dcc01d70028` |
| Acast `favicon-32x32.png` | `1b9cb83f592dc4b28230ffd507894f6fe856678cb3a4a6fa1d1bed795099711b` |
| acast.com header wordmark `<svg>`, extracted byte for byte | `37a0e0a00a891d21fe2650649fece9a43f8696f03a58b7a68b9102e4d21a6e2c` |
| "Acast+ Access" lockup PNG | `f315513f4a9af6b0956f3f6bdcddcf0ae7101a0e6667bad594db4771334ae3ad` |

## Deprecated (2026-12-10)

`glow` and `acastplus` are deprecated (`active: false`, `deprecated.since` 0.8.0): Glow shut down on August 31, 2025, and Acast retired Acast+, both moving creators to Supercast. Their IDs and artwork keep resolving until the next major release.
