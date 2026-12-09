# Apple Podcasts flat — the material, measured

Apple Podcasts is a scene source (pipeline/README.md, "Scene sources
(pilot)"): the bundle's three layers verbatim in `platforms/apple/scene.ts`,
under the Liquid Glass material as ictool renders it on this icon, the
person's refraction included. These tools write `derived.json` and
`fit.json`; the compiler writes `icon.svg`. The first step needs a
maintainer Mac (ictool):

```sh
work="$(mktemp -d)"
node pipeline/apple-flat/ablate.mjs "$work/abl"
python3 pipeline/apple-flat/refract.py [--abl "$work/abl"]
python3 pipeline/apple-flat/material.py --abl "$work/abl" --work "$work"
node pipeline/scene/compile.ts --only apple
```

| file | what it does |
| --- | --- |
| `ablate.mjs` | Apple Podcasts through ictool with parts of the material off: the spec-off targets `material.py` fits to, the single-shadow pairs `shadow-law.py` reads, and the refraction and transmittance pairs `refract.py` reads. `full.png` equals `packages/refraction/assets/apple.png`. |
| `shadow-law.py <abl>` | Fits each layer's shadow field three ways (filled silhouette, knocked out, rim) and prints the one rim law the three layers share. |
| `refract.py` | The person's refraction: the offset law, the bent ring edges as iso-contours fitted with cubics, the person's transmittance. Writes the `refraction.*` paths into `derived.json`, each stamped with the scene key it traced against. With `--abl` it also prints the ablation figures and scores the law against ictool. `material.py` imports it. |
| `material.py` | Reads the scene (rim bands from `derive.ts`, refraction paths from `refract.py`), renders it stage by stage through the scene compiler, and writes the shadows, the fades, the fills, the band paints, and each rim's shade and light into `fit.json`. The flat-variant paints stay as authored in `scene.ts` (`personFlat` in `fit.json`). |
| `scene_io.py` | The Python side of the scene sources: loads them and the current key, compiles through `pipeline/scene/compiler.ts`, and writes JSON in the committed layout. |

A rerun of the full chain on 2026-12-09 did not reproduce the committed
paints and paths, which were hand-shortened afterwards ("Smaller Apple
Podcasts and Overcast SVGs"). The glass download grew from 16,104 B to
16,857 B, with an RGB RMSE of 0.35 at 512 px. The audit's central RMSE
went from 1.69 to 1.70.

Score with `pnpm --filter @podlink/icons build`, then
`node pipeline/audit-facet-drift.mjs --only apple --reference glass`
(and `--reference store`). The laws, the constants and the scores:
pipeline/README.md, "Apple Podcasts: the rim shadow, and the laws on the
real backdrop" and "Apple Podcasts: the person's refraction as paths".
