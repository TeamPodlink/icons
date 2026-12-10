# Wherever.Audio icon

Bitknits LLC publishes Wherever.Audio as an iPhone podcast player. The US
App Store lists it as version 2.6, and the developer uses “Wherever” as the
short name. Both names resolve to `wherever` through the `whereveraudio`
alias and the canonical ID. [App Store listing](https://apps.apple.com/us/app/wherever-audio/id6756679221) · [Logo guidelines](https://docs.wherever.audio/developers.html#logo)

## Sources

Retrieved on 2026-12-10. The iPhone IPA identifies the app as
`audio.wherever.ios`, version `2.6.0`, build `44`. Its `Assets.car`
contains 1024 px Default, Dark, and Tinted `AppIcon` raster renditions.
The Default is the `marketing` rendition `Icon-1024.png`. `assetutil -I`
reported `Icon Image` entries and no `IconImageStack`.

| Source | SHA-256 |
| --- | --- |
| iPhone IPA from App Store ID `6756679221` | `cb5249147230e097ab4d5d7532ca921e82efa6df9b6af9144732ec711e708503` |
| IPA `Assets.car` | `9adc72889908aeac64b26d03c9f4c9bdd9db39aeb284549f218d3be7786397e0` |
| Extracted Default PNG | `b28dfcc399d3d5da44861ccb97493733083e07012bfda6dce2eb8cbc7705a118` |
| Extracted Dark PNG | `f854f9453404777b3b055ed83c50404c0b47b1f995ba469eb2126f482eca8260` |
| Extracted Tinted PNG | `d01b74b2327752831ba3642c3e1e19e7e99a5bea5b2a8df5eb2f78d0ab99e765` |
| [Published 530-unit logo SVG](https://docs.wherever.audio/logo/wherever-logo.svg) | `28bd6a72a9ebe614463b1b5f32cbe89bbd263d25facea0e254a1c5f28e613512` |
| [US App Store page artwork](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource221/v4/92/9a/26/929a2652-96fd-8818-7b58-04b4ea119cd5/Placeholder.mill/1024x1024bb.png) | `b251a68c7abe8105da135ce4998985b8af56ed4015f73d7a27e57ddab0e9d3a2` |

## Flat artwork

The scene preserves the official paths and SVG primitives. The 530-unit
drawing maps to the 32-unit canvas with scale `0.06024025` and translation
`(0.018904, −0.001939)`. Uniform per-component corrections for the face,
eyes, mouth, band, W and earcups come from registering their softened edge
masks to the 1024 px catalog image. The small freckle in the catalog image
was fitted as a circle centered at `(321.08, 729.36)` with radius `9.60`
in catalog pixels. It is the only additional shape.

The `#2eb4e5` plate extends edge to edge. The catalog’s cyan halo is a
two-stop ramp from `#43f8ff` to the plate, fitted over exposed background
pixels at 0.29 RGB RMSE. Its center and radius are `(508.14, 501.23)` and
`494.27` catalog pixels. `flatSource` is `official` for the published
paths, with the iPhone palette and placement described above.

## Liquid Glass

The assembled `flat-svg-split` bundle puts the solid plate in `icon.json`.
The cyan halo and face stay on a non-glass layer stack. The earcups use
Default glass, specular, and a `layer-color` shadow at `0.5`. Dark and Tinted
disable the glass layer. Dark uses the measured charcoal plate, cyan
headphones, and gray W from the Dark catalog rendition.

The sweep used macOS Default at design generation 27. Scores are RGB RMSE
over the central 60% at 256 px. At `0.3`, the earcups pick up cyan toward
their lower ends and retain more charcoal than at `0.4` or above.

| Translucency | vs. catalog Default | vs. App Store |
| ---: | ---: | ---: |
| 0 | 7.36 | 7.37 |
| 0.2 | 7.42 | 7.42 |
| **0.3** | **7.62** | **7.63** |
| 0.4 | 8.13 | 8.14 |
| 0.6 | 10.32 | 10.32 |
| 0.8 | 13.62 | 13.63 |

The SVG glass variant uses a measured ten-stop fade, generated specular
bands and a rim-cast shadow fitted from a shadow-off render. The recipe
uses a 512 px lightmap and a vertical glass material fit. It scores **2.65**
visible RGB RMSE at 1024 px in Display P3 against Icon Composer, compared
with **2.85** for the same lightmap with a solid material fit.

| Facet comparison at 256 px | Central RMSE | Full-frame RMSE |
| --- | ---: | ---: |
| Glass SVG vs. Liquid Glass master | 2.18 | 11.91 |
| Glass SVG vs. App Store | 6.96 | 13.02 |
| Liquid Glass master vs. App Store | 7.54 | 6.93 |
| Plain SVG vs. App Store | 5.84 | |

The audit's full-frame scores include mask differences. The central crop
of the plain SVG was scored using the same Chrome rasterization and
resize as the glass SVG.
