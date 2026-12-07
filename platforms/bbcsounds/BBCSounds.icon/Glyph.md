# BBC Sounds glyph geometry

Since 2026-12-06 the glyph is BBC's own vector: the six paths and fills of
the Android app's adaptive-icon foreground, copied verbatim.

| | |
| --- | --- |
| Source | Google Play `com.bbc.sounds` 2.66.0 (versionCode 57287), `res/drawable/ic_launcher_foreground.xml` |
| Resource SHA-256 | `6adb1aad089fee5d926077e538de4dde69098dd9713b536c44a5128c3415b7f6` |
| Signing cert SHA-256 (v2/v3) | `61ceaaf1d90aacfadc17c0961e9efac2afd6b77421498a6d09acd65d7c6f2469` |
| Placement | `translate(16 16) scale(.505) translate(-54 -54)`: a centred 63.37 dp crop of the 108 dp layer |

The placement is fit to the bars and BBC blocks measured from the 1024px
App Store artwork (app 1380676511) by the previous drawing; every box
lands within 0.05 units (1.5 px at 1024). The App Store artwork remains
the reference for framing and for the canvas: Android's background is
plain `#000000`, while iOS uses the charcoal gradient kept in `icon.json`
(see Background.md). The official bars carry 0.2 dp corner radii the old
drawing lacked, and the BBC lettering replaces an earlier trace.

The flat `icon.svg` and `badge.svg` use the same paths and placement.

Previous drawing (to 2026-12-06): traced lettering plus rectangles measured
from the App Store artwork, central RGB RMSE 4.19 against the Store at 256px.
