# Vector shapes

Every flat icon is drawn once, as a full-bleed 32×32 square
(`platforms/<id>/icon.svg`). The library applies one of three outer
shapes, defined in `packages/icons/src/core/shapes.ts`:

| Shape | What it is | Static file |
| --- | --- | --- |
| `superellipse` (default) | A continuous-curvature rounded square | `<id>.svg` |
| `ios` | The mask `ictool` applies to Liquid Glass renders | `<id>-ios.svg` |
| `square` | No mask | `<id>-square.svg` |

Each file also comes as a `-flat` variant without the glass effects
(`<id>-flat.svg`, `<id>-flat-ios.svg`, `<id>-flat-square.svg`). The
React `PlatformIcon` takes the same three values in `shape`.

## Per-shape overrides

Some marks crowd the rounded corners or need a different inset for one
shape. For these, add `icon-superellipse.svg`, `icon-ios.svg` or
`icon-square.svg` beside `icon.svg`. The override replaces the artwork
for that shape, in the package and in the static files. Keep
`viewBox="0 0 32 32"`, so the build can still apply the mask. Scale the
mark separately from the full-bleed plate, and note why in the PR.
Without an override, the build masks `icon.svg` without rescaling it.
No platform uses an override today.

## The canvas rim

The `superellipse` and `ios` shapes draw `ictool`'s outer-edge light and
shade: light along the top and bottom edges, shade along the sides.
`square` has none. `PlatformIcon` takes `specular={false}` to leave it
off, and the `flat` variant never draws it. The law and its scores are
in [README.md](README.md), "The canvas rim on the flat shapes".
