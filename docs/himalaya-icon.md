# Himalaya icon provenance

Retrieved December 10, 2026. Himalaya Media Inc. publishes Himalaya, the
international edition of Ximalaya. The free iPhone app is listed as
“Himalaya:Audiobooks & Podcasts.” Version 2.44.0 (build 4453) was released
August 4, 2026. The bundle ID is `com.ximalaya.xmlyi`. [US App Store](https://apps.apple.com/us/app/himalaya-audiobooks-podcasts/id1275493456),
[developer site](https://himalaya.com).

## Sources

`ipatool purchase` acquired the free license for App Store ID `1275493456`.
The iPhone asset catalog has `Icon Image` renditions, including the 1024 px
`Icon-Marketing.png`, and no `IconImageStack` or alternate appearances for
`AppIcon`. The extracted marketing PNG and App Store PNG are pixel-identical.
The white “hi” glyph includes a play triangle and sits on a solid red plate.

| Source | SHA-256 |
| --- | --- |
| iPhone IPA | `c7149d53dac2c5ddb864630c25186df10ee74dd04345beb5b2c5e29a5dbd794b` |
| `Payload/Himalaya.app/Assets.car` | `54b324e45706e0621f28907a4c83caedcb97098609937e8830833244f2f5cbe6` |
| Extracted 1024 px catalog PNG | `5e2c9f44c13345f1368a41b1f831cf5227579e9547f8a1e519baeb1d936d0139` |
| [US App Store artwork](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/56/73/99/567399e7-cd0a-bb0c-1cf2-47c86160e97e/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/1024x1024bb.png) | `a5ea757465a763a5d62306cfe45e6c48d8a4799184ab16990a7bed638254c6d0` |
| [Developer site's inline wordmark SVG](https://www.himalaya.com/tw) | `53a2dffbfd2850040f2b41ba2dee7c4aa044c4e5d18b151250ceaf3ae766a186` |
| Google Play base APK | `99bf8a1c634918a18f539ec8470ec0191d3e0e69b3fcec6cbba242909d4ec6c3` |

The site publishes the full wordmark as an inline SVG. Registering its “h”,
stem and play paths separately against the iPhone artwork still leaves
contour differences. The Google Play package `com.ximalaya.ting.himalaya`,
version `2.43.0` (11394), was retrieved through `apkeep`. Its adaptive icon
uses a PNG foreground over `#ff4444`. Its signing certificate SHA-256 is
`f762a10658f7ff2b83053a2e850edbd0111b809ca387e4cdf86768140150366b`,
which matches APKMirror's record. [Google Play listing](https://play.google.com/store/apps/details?gl=us&id=com.ximalaya.ting.himalaya),
[APKMirror certificate](https://www.apkmirror.com/apk/himalaya-audio-course/himalaya-stories-and-courses/himalaya-stories-and-courses-2-43-0-release/).

## Flat artwork

The scene uses a full-bleed `#ff3737` plate and three white paths. The
catalog's green channel projects directly to glyph coverage as
`(G − 55) / 200`. The paths fit cubic Bézier segments to the subpixel
50% coverage contours with a 0.24 px tolerance and preserve the catalog's
placement. The scene maps the 1024-unit paths to 32 units at `1 / 32`.
Chrome rasterization at 1024 px scored 33.15 central RGB RMSE for the
independently registered website paths and 2.34 for the fitted paths.
At 256 px, the facet audit scored 30.60 and 1.12 respectively against the
App Store. The source is labeled `drawn`.

## Liquid Glass

The assembled `flat-svg-split` bundle uses the same paths on a solid canvas
fill. Default enables glass, specular lighting and a `layer-color` shadow
at 0.5. Dark and Tinted disable glass. Dark uses the standard gray ramp and
Icon Composer's tint of the mark from the red plate.

The sweep used the macOS Default rendition at design generation 27. Scores
are central 60% RGB RMSE at 256 px against the catalog and App Store. At 0.2,
the bottom of the mark picks up a light red tint and retains more contrast
than at 0.3.

| Translucency | Central RMSE |
| ---: | ---: |
| 0 | 6.61 |
| **0.2** | **9.09** |
| 0.3 | 14.43 |
| 0.4 | 21.86 |
| 0.6 | 40.41 |
| 0.8 | 59.71 |

The procedural recipe scores **2.26** visible RGB RMSE at 1024 px in
Display P3 with a 512 px lightmap. The fitted-gradient 512 px variant
scores 2.35, and the 128 px lightmap scores 3.35.

The glass SVG uses a five-stop translucency fade, a measured red shadow,
and specular bands fitted from Icon Composer renders with lighting switched
off. The scene compiler marks these effects for removal from the flat.

| Facet comparison at 256 px | Central RMSE | Full-frame RMSE |
| --- | ---: | ---: |
| Flat SVG vs. App Store | 1.12 | 26.10 |
| Flat SVG vs. Liquid Glass render | 9.18 | 12.53 |
| Glass SVG vs. Liquid Glass render | 1.57 | 10.43 |
| Glass SVG vs. App Store | 9.02 | 27.61 |
| Liquid Glass render vs. App Store | 8.92 | 24.97 |

The App Store PNG is square, and the audit uses the default superellipse
for SVGs. The central crop omits the perimeter.
