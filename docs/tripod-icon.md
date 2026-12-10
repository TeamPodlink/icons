# Tripod icon provenance

Retrieved December 10, 2026. Ben McCarthy's Tripod — Podcast Player 2026.8
(build 68, released December 7, 2026) is a free download. The iPhone package
has bundle ID `com.benricemccarthy.tripod`. This entry uses its primary icon,
`Tripod - Black`, as declared in `Info.plist`. [App Store listing](https://apps.apple.com/us/app/tripod-podcast-player/id6824844745), [developer site](https://benricemccarthy.com/tripod).

`ipatool` downloaded App Store ID `6824844745` using an existing license.
The iPhone `Assets.car` contains `IconImageStack` renditions for Default,
Dark, and Tinted. A locally compiled decant extractor (commit
`00d10ade1a78fee856797fd72600cf00339cd5bd`) recovered two 1024 × 1024 white
layers with alpha. The developer site and its linked press kit provide
marketing images. The catalog's `tripod.logo` vector uses thicker strokes
and rounder caps than the launcher mark. [Developer press kit](https://www.dropbox.com/scl/fo/9wba2utd3l5vnkie5a0y5/AHDKrCdbU6jQ3mSacPcEEtk?dl=0&rlkey=ddygpsig61mca42rxi4rqmuk4).

| Source | SHA-256 |
| --- | --- |
| iPhone IPA | `1c27e43a2fdd1595ac4cc4a28fdd9186379c5f3e4a92a87e15502c803c77db90` |
| `Payload/Tripod.app/Assets.car` | `d9e68c1d35d55cd555efebdaf9b3b9504fa6e6c9c873ad6ce59bf572483c013e` |
| Decanted `Frame 34 - Inner.png` | `c5cec504e25c8250a868f0ac9188db291ee7a7badd9b1cc19e4f2d244a67a150` |
| Decanted `Frame 34 - Outer.png` | `f803bd045037bfe0c41a01fb4e3f0c2e34b64784869cf107ecf5e9307524e558` |
| Decoded `tripod.logo` regular reference SVG | `882bded152ce3f9426a1682f8f783153f328da8dc463c4fea1ba76f6d57dbf9f` |
| App Store page icon, 1024 px | `34dbe902ae22b5249eefae65b61adbb1258a3dccb80656437b379d397d3a24ca` |

## Artwork and placement

The flat is labeled `drawn`. The paths fit closed cubic splines to the
50% alpha contour of each raster layer. The fit resamples contours every
1.5 pixels and converts the periodic cubic splines to Bézier spans. With
glass material disabled in both bundles, the fitted vectors score 3.15
central RMSE against the original 1024 px render. Against the App Store,
the registered catalog glyph scores 62.34 and the fitted contours score
18.50 with the same flat treatment.

Both shapes retain the shipped scale of 1 and translation of `(12, 0)`
points. The scene applies scale `1 / 32` and translation `(0.375, 0)`.
The outer layer sits behind the inner layer. The flat uses white marks and
the light canvas gradient, approximating gray `0.195` as `#323232` at the
top and black at the bottom. The library supplies the outside mask.

## Liquid Glass and measurements

The bundle is `decanted`. Both groups retain glass, individual specular
lighting, neutral shadow opacity `0.5`, and translucency `0.5`. The
vertical gray canvas resolves from `0.195` to `0` in Default and `0.201` to
`0` in Dark. The bundle drops the retired watchOS circle target. Transparent
corner paths keep each replacement SVG's original 1024-point material
frame. With tighter bounds, Icon Composer fits the translucency ramp to
the glyph and darkens its lower strokes.

At 512 px in Icon Composer 27.2 (generation 27), these scores compare
the vector bundle with the decanted PNG bundle over the central 60% crop.
All pixels with a channel difference above 24/255 lie within two pixels
of a glyph edge.

| Rendition | RGB RMSE / 255 | Crop pixels above 24/255 |
| --- | ---: | ---: |
| Default | 3.47 | 0.56% |
| Dark | 3.50 | 0.58% |
| Tinted Light | 2.88 | 0.56% |
| Tinted Dark | 1.44 | 0.21% |

The fitted SVG uses a sampled plate gradient, per-layer vertical fades,
neutral drop shadows, and specular highlights. The scene compiler marks
each effect for removal from the flat variant.

| Reference | Flat central RMSE | Fitted SVG central RMSE |
| --- | ---: | ---: |
| Liquid Glass render | 18.32 | 3.50 |
| App Store page icon | 18.50 | 3.78 |

The audited native render scores 1.94 central RMSE against the App Store
icon. The procedural recipe scores 4.52 RGB RMSE at 1024 px against the
Icon Composer Default render.
