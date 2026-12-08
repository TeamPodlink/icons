# Apple Podcasts flat — the material, measured

`platforms/apple/icon.svg` is the bundle's three layers verbatim under
the Liquid Glass material as ictool renders it on this icon, the person's
refraction included. Three steps, the first on a maintainer Mac (ictool):

```sh
work="$(mktemp -d)"
node pipeline/apple-flat/ablate.mjs "$work/abl"
node pipeline/specular-flat.mjs apply --only apple --file icon.svg \
  --src <(git show 63ec16c:platforms/apple/icon.svg) --out "$work/rim.svg" \
  --layer "#apple-material-1-layer" --layer "#apple-material-2-layer" --layer "#apple-material-3-layer"
python3 pipeline/apple-flat/material.py --rim "$work/rim.svg" --abl "$work/abl" --work "$work"
```

| file | what it does |
| --- | --- |
| `ablate.mjs` | Apple Podcasts through ictool with parts of the material off: the spec-off targets `material.py` fits to, the single-shadow pairs `shadow-law.py` reads, and the refraction and transmittance pairs `refract.py` reads. `full.png` equals `packages/refraction/assets/apple.png`. |
| `shadow-law.py <abl>` | Fits each layer's shadow field three ways (filled silhouette, knocked out, rim) and prints the one rim law the three layers share. |
| `refract.py` | The person's refraction: the offset law, the bent ring edges as iso-contours fitted with cubics, the person's transmittance. `material.py` imports it; run with `--abl <abl>` it prints the ablation figures and scores the law against ictool. |
| `material.py` | Takes the rimmed flat from `specular-flat.mjs` (band geometry) and writes the shadows, the refracted band, fades, fills, shade and light. Deterministic: two runs give the same bytes. `--no-refraction` leaves the band out and keeps the person's September fade. |

`rim.svg` is the flat as it stood before the material pass (the command
is the one recorded on 2026-12-07; it reproduces that file byte for byte).

Score with `pnpm --filter @podlink/icons build`, then
`node pipeline/audit-facet-drift.mjs --only apple --reference glass`
(and `--reference store`). The laws, the constants and the scores:
pipeline/README.md, "Apple Podcasts: the rim shadow, and the laws on the
real backdrop" and "Apple Podcasts: the person's refraction as paths".
