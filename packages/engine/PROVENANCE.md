# Calibration data provenance

The files in `calibration/` are measured constants, produced by
instrumenting Apple's Liquid Glass renderer (ictool / Icon Composer) with
purpose-built calibration icons (2026-07 research sessions). The engine
consumes three universal constants (`body-corner-poly.npy`,
`body-light-lut-analytic.npy`, `refraction-profile.json`). The Metal
research renderer also uses Apple Podcasts measurements.

The measurement machinery is archived in-repo: `tools/calibration/`
holds the fit/measure/decode scripts and, in `tools/calibration/icons/`,
the `icon.json` specs of every calibration instrument (the instrument
`.icon` bundles and their ictool renders regenerate from those specs —
see `tools/calibration/README.md` for the workflow and its caveats).
The refraction law's canonical field implementation is
`tools/build_displacement_field.py`. Small measured by-products the
scripts consume (`ring_calib14.json`, `checker_calib.json`,
`checker45_calib.json`, `person-mask-1024.png`,
`person-overlay-alpha*.f32`) are archived alongside the engine's
constants in `calibration/`. The archived body and disk LUTs below
preserve the July measurements. Padded body EDTs are intermediate
outputs of the measurement scripts.

## `body-corner-poly.npy`

The macOS icon body is the full 1024 canvas rect intersected with four
corner curves; the flats are canvas-clipped (no boundary of their own).
Each corner is an even 7-term polynomial in the 45°-rotated frame
(`SMAX = 216.017655` plus coefficients), fitted against a 4096-px render to
a boundary rms of **0.035 px**. The engine evaluates a signed distance via
3 Newton foot-point iterations.

## `body-light-lut-analytic.npy`

The body's Liquid Glass edge lighting, measured on a *bare gray body*
(an icon with no layers) as a (outward-normal-angle × signed-depth) lookup
table: 180 angle bins × 208 depth bins, depth −4..48 px at 0.25 px steps.
Key measured facts:

- the field is fully parameterized by (normal angle, body distance) — for a
  squircle, normal angle doubles as arc position, so corner behavior is
  captured with no special-case "corner glow" elements;
- it is **neutral** (max chroma deviation ~1/255) and plain **additive
  with clamp** over any fill;
- depth bins < 0.125 px were measured on the premultiplied transparent
  fringe and are bogus — samplers must clamp to d ≥ 0.125 (the engine does).

It must be sampled in analytic-SDF coordinates; approximate distance
transforms bias the angle-dependent lookup visibly.

## `body-light-lut.npy`

The EDT-based body-lighting measurement from the July 2026 recomposer
archive. [`measure_body_lut.py`](tools/calibration/measure_body_lut.py)
bins the neutral RGB delta from a 4096 px ictool render of the bare gray
`squircle-exploration.icon` by outward-normal angle and signed depth.
The array is float32 with shape `(180, 208)`, covering depths
−4 to 48 px in 0.25 px steps. The disk measurement script uses this
table to remove body lighting from its calibration backgrounds. The
Metal renderer loads the analytic table above.

## `disk-lut-d1.npy` and `disk-lut-d2.npy`

- `disk-lut-d1.npy` measures Apple Podcasts' outer disk (372 px radius).
- `disk-lut-d2.npy` measures Apple Podcasts' inner disk (232 px radius).

Both are July 2026 float32 arrays with shape `(2, 180, 440)`. The planes
contain the gain `k` and offset `c` for `out = k × background + fill + c`.
Rows cover 180 angles and columns bin signed radial distance from −40 to
70 px in 0.25 px steps. [`measure_disk_luts.py`](tools/calibration/measure_disk_luts.py)
solves the affine response from 4096 px ictool renders of each isolated
disk on gray 0.25 and 0.75, accounting for body lighting and subtracting
the analytic fill. The resulting tables capture the specular rims,
dark contour, and drop shadow.

## `refraction-profile.json`

The glass refraction law: a height field over interior distance `d`,

```
h = A0 · (1 − (1 − min(d/R0, 1))²)^pw ,   box-blurred (radius 3) × 2
A0 = 159.3, R0 = 26.1, pw = 0.14
```

with Snell bending at IOR 1.5 and a deflection-proportional gather blur
(σ = 0.8 + 0.04·|offset|, 13 taps). Calibrated against four independent
instrument backgrounds (flat, zebra rings, checkerboard, 45° checkerboard
as a hold-out); interior rigidity verified to ≤ 0.1 px. The law transfers
across glass materials and silhouettes without refitting — material
differences are absorbed by each recipe's baked lightmap; only geometry
cannot be.

## Everything else is measured per icon, at build time

For each JS recipe, fill colors, canvas background gradients, glass material responses
(`k·bg + c`, via the automated two-gray instrument), and residual lighting
fields are all measured from ictool renders of the specific bundle being
converted — see the glass-to-LUT skill.

## `glass-material-family.json`

The glass material response measured across the DECLARED parameter grid
(probe-material.py, 2026-08-17): per-row affine solves over two-gray
canvases for translucency ∈ {0, .25, .5, .75, 1} and the three specular
modes. Findings: the response is neutral (k chroma ≤ 0.017 — one luma
alpha ramp suffices), the overlay is white (c ≈ 255·alpha throughout),
alpha varies smoothly in both y and translucency (interpolable family),
and specular has zero effect on the interior material — it is purely an
edge/lighting phenomenon, cleanly separated from the material model.
Open cell: whether the ramp anchors to canvas y or glass-bounds y
(one small-circle render decides; required before the translator can
synthesize glass layers).
