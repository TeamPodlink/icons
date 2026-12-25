# WaveCast icon

Added 2026-12-24 as `wavecast` in [PR #23](https://github.com/TeamPodlink/icons/pull/23).

- **Source:** `WaveCast.icon`, the Icon Composer document from the app's own
  Xcode project, supplied by the developer with permission to include it.
  App Store: <https://apps.apple.com/app/id6837460306>. Site: <https://wavecast.fm>.
- **Originals:** commit `49564194` holds the files as supplied (SHA-256):
  - `Assets/ripples.svg`: `4c91d54706c199e72b14c942cbf9ac341f88d84254afb89bf26c97f8d3d177f1`
  - `Assets/wave.svg`: `fbb2366bbaba941d18d86fff0033f605417d46570232808ad68c586337bb3ee0`

## Cleanup

**The bundle here is not byte-for-byte what the app ships.** The supplied
layers were auto-traced (1,036 curve segments) and no cleaner artwork
exists. With the developer's permission, both layers and `icon.svg` were
redrawn from the same new contours, with about 205 segments:

- Anchors were placed by hand at tips, notches and curve extremes, then
  fitted to the supplied outlines.
- Removed: the speck and sliver at the left edge, the torn ripple ends, the
  jagged notches, and the rounded caps where the wave meets the canvas edge.
- Unchanged: `icon.json`, the fills, the opacities and the gradient.

| | Supplied | Cleaned |
| --- | ---: | ---: |
| `icon.svg` | 45,416 B | 6,201 B |
| `ripples.svg` | 28,138 B | 6,017 B |
| `wave.svg` | 17,064 B | 2,793 B |
| Central RMSE, flat against glass | 4.38 | 4.39 |

Re-extracting the bundle from the app would bring the trace debris back.
