# Vector shapes

The Vector directory and detail view offer Square, Squircle, and iOS.
Use `?shape=square` or `?shape=ios` on the Vector directory and
`?facet=vector&shape=ios` to open a detail page with the iOS shape.
The house squircle is the default. Copy and Download use the preview SVG.

Static files are `flat/<id>.svg` (house squircle),
`flat/<id>-square.svg`, and `flat/<id>-ios.svg`. The React
`PlatformIcon` accepts `superellipse`, `square`, and `ios` and uses
the same source artwork. See [CONTRIBUTING.md](../CONTRIBUTING.md) for
source file conventions.

The squircle and iOS shapes carry the Liquid Glass canvas rim (light
along the top and bottom edges, shade along the sides); Square does
not. `PlatformIcon` takes `specular={false}` to leave it off. The
Compare view draws the vector in the iOS shape, the mask the glass
wears. Law and scores: [README.md](README.md), "The canvas rim on the
flat shapes".

## Hungama glyph-only artwork (2026-10-17)

At the maintainer’s request, removed all wordmark subpaths (including
colored tracing fringes) from the existing Google Play vector trace. Kept
the four glyph paths and their colors, fitted the glyph to 24/32 canvas
height, centered vertically, and used its ink centroid for horizontal
placement. The original source URL remains in
`pipeline/platform-additions-2026-10/sources.json`.

The flat icon, plated badge, and `.icon` foreground share the same placement. The official App Store raster stays intact as a reference, so its
122.12 store RMSE intentionally reflects the omitted text and enlarged
glyph. Vector versus our updated light master measures 0.77 central RMSE.
Do not restore the wordmark to reduce the store score.
