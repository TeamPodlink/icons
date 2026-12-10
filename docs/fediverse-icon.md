# Fediverse icon

The white asterism (⁂) on the purple plate comes from the project's
graphic pack, retrieved 2026-12-10. The project dedicates the artwork
to the public domain. [Source artwork](https://symbol.fediverse.info/en),
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The original SVG has SHA-256
`9799b400d5f5934bb81bd18b8bfd754cfc099b7c27c17a3fdd181b78b8cc9949`.

## Placement

The flat SVG expands the circular plate to a full-bleed 32 × 32 square.
It keeps the source’s `#752b70` to `#441c60` gradient, including its
direction and stop positions relative to the plate. It copies the mark
path verbatim at white fill opacity 0.866667. The original plate origin
`(217.12524, 131.43332)` maps to `(0, 0)` at a uniform scale of `32 / 25`.

## Liquid Glass

The Icon Composer bundle places the same mark on a 25 × 25 asset canvas
at scale 40.96, with zero translation on the 1024 px master. Default
uses specular glass with translucency 0.3 and a layer-color shadow at
0.5 opacity. Dark and Tinted use the plain mark. The gradient lives
in the canvas fill. Icon Composer 27.2 renders that fill vertically
with both source colors, which the glass SVG matches.

The sweep scores are RGB RMSE on the central 60% of 256 px renders
against the official flat, on a 0–255 scale. Specular remained enabled,
and both shadow trials used 0.5 opacity.

| Translucency | Layer-color | Neutral |
| --- | ---: | ---: |
| 0 | 8.70 | 9.20 |
| 0.2 | 9.76 | 10.23 |
| **0.3** | **12.77** | 13.15 |
| 0.4 | 17.54 | 17.93 |
| 0.6 | 30.65 | 31.20 |
| 0.8 | 45.14 | 45.90 |

At 0.3, the lower strokes take on a lavender tint and still read
clearly. At 0.4 they darken further and central RMSE rises by 4.77.
The layer-color shadow scores lower at every translucency.

The procedural recipe scores 2.95 RGB RMSE at 1024 px with a
512 px lightmap. The 128 px bake scores 5.19, and the 512 px bake
with a fitted glass gradient scores 3.01.

The glass SVG fits the measured plate ramp and glyph fade, with a drop
shadow, specular bands, and a soft inner highlight. The 256 px facet
audit scores it at 3.00 central RGB RMSE and 7.25 full-frame RMSE
against the Default master.
