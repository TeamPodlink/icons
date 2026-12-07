# Apple Podcasts Metal renderers

`MetalPodcastsFull.swift` is the July 2026 recomposer recreation of the
macOS 27 Apple Podcasts icon. It draws the body and disks procedurally,
refracts the disk stack through the person, and applies measured lighting.
It targets the Default macOS rendition of
[`platforms/apple/ApplePodcasts.icon`](../../../../platforms/apple/ApplePodcasts.icon/icon.json),
bundle slug `apple`. `MetalFlatExploration.swift` uses the same refraction
kernel on the flat, zebra, and checkerboard calibration backgrounds.

## Build, prepare, and score

Use macOS with Metal and the Xcode Swift compiler, plus Python 3 with NumPy
and Pillow. Set `GT` to an existing 1024×1024 Display P3 ictool master of
the Default macOS 27 rendition. The pipeline converts that master to sRGB
when it writes `packages/refraction/assets/apple.png`. The shader writes
an sRGB-tagged PNG containing its original P3-calibrated channel values.
The baker and scorer compare those values directly to the raw master.

From the repository root:

```sh
scratch="$(mktemp -d)"
metal=packages/engine/tools/metal
GT=/path/to/apple-Default.png
swiftc -O "$metal/MetalPodcastsFull.swift" -o "$scratch/MetalPodcastsFull"
python3 "$metal/prepare" --scratch "$scratch" --ground-truth "$GT"
"$scratch/MetalPodcastsFull" "$scratch" "$scratch/apple-metal.png"
python3 packages/engine/tools/score.py "$scratch/apple-metal.png" "$GT"
```

For render-only use, pass the same arguments after
`swift "$metal/MetalPodcastsFull.swift"`. Add `nolightmap` for the
procedural first pass, or `L0`, `L1`, or `L2` for the body, body plus
outer disk, or both disks over the body.

`prepare` builds the procedural textures from tracked data and invokes
`bake_person_lightmap.py` for the final texture. The bake subtracts the
first Metal pass from the supplied master over the person and its 8 px
halo. A fresh checkout needs that master to produce the lightmap.
`prepare` reports the missing input if the master is unavailable.
For a render without the lightmap, run
`python3 packages/engine/tools/build_displacement_field.py --scratch "$scratch"`
and select `nolightmap`.

| Input | Source |
|---|---|
| `hfield.f32`, `person.u8` | Calibrated refraction profile and person mask |
| `alpha_real.f32` | `person-overlay-alpha-realicon.f32` |
| `person_shadow.f32` | Person mask shifted and blurred with the July shader's fit |
| `body_lut.f32` | `body-light-lut-analytic.npy` with the angle wrap row appended |
| `disk_lut_d{1,2}.rg32f` | Archived disk LUTs with interleaved gain and offset and an angle wrap row |
| `lightmap.rgba32f` | Residual baked from the specified ictool master |
| `bodyA.u8`, `body_sd.f32` | Analytic squircle from `body-corner-poly.npy` (SMAX and corner coefficients) |

The full shader evaluates body geometry in its kernel. Its historical
header lists the two body planes, which `prepare` still generates.
`MetalFlatExploration` reads `bodyA.u8`, `alpha.f32`,
`person.u8`, and `hfield.f32`. It defaults to a uniform 1.0 boost
when `boost.f32` is absent. Compile it with the same `swiftc -O`
command and pass the scratch directory, output PNG, and optional
`flat`, `zebra`, or `checker` mode.

## Verification

The full renderer scored **5.50 visible RGB RMSE** against the saved
macOS 27 Display P3 master corresponding to the staged `apple.png`
(`score.py`, 1024×1024). The first pass scored **7.74**. The July
recomposer report recorded **3.21** against its original reference,
which is absent from the archive. In the current comparison, the
8 px bands on either side of both disk edges, excluding the person
and its halo, account for **85%** of the total squared RGB error. The December
ictool remeasurements found different disk lighting amplitudes from
the July LUTs. See the
[pipeline measurements](../../../../pipeline/README.md#the-shader-read-against-todays-ictool-2026-12-07-second-pass).

## Shadow constants

The December 7, 2026 ictool A/B measurements support the Swift
header's σ 23 and dy +33 with multiplicative darkening. The shader
body's additive fit of 17.385/255 at dy +29 failed to reproduce the
measured shadow. The calibration README's α .1014 is peak darkening.
The fitted Gaussian coefficient is .13–.14, and the measured profile
is thinner at contact than a pure offset Gaussian. The imported
shader retains the historical constants for reproduction.

## Files left in the archive

- `Podcasts-Liquid-L1.svg` — SVG study of the body and outer disk.
- `Podcasts-Liquid-L2.svg` — SVG study of the body and both disks.
- `Podcasts-LiquidCompact.svg` — the compact SVG port.
- `Podcasts-LiquidGlass.svg` — the full-fidelity SVG port.
- `Podcasts-Squircle.svg` — the standalone body mask study.
- `Podcasts-LiquidWeb.html` — the standalone web renderer.
- `icon_refraction_svg.py` — the earlier refraction SVG generator.
- `generate_compact_svg.py` — the compact SVG generator.
- `generate_glass_svg.py` — the full-fidelity SVG generator.
- `generate_hybrid_svg.py` — the hybrid SVG generator.
- `generate_vector_svg.py` — the vector SVG generator.
- `build_web_assets.py` — the standalone web renderer's asset builder.
- `build_node_module.py` — the standalone renderer's Node packager.
- `fit_displacement_map.py` — the first displacement-map fit.
- `fit_displacement_stage2.py` — the second displacement-map fit.
- `fit_refraction.py` — an earlier refraction fit.
- `derive_warp_curves.py` — warp curves for the SVG renderer.
- `refraction_probe.py` — the earlier refraction probe.
