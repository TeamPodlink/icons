# airshow flat facet

`platforms/airshow/icon.svg` is traced from the bundle's own layer
(`Airshow.icon/Assets/balloon.png`) by the shared tracer:

```sh
python3 pipeline/trace-flat/trace.py airshow
```

`trace.json` is its whole configuration: the layer, the bundle's
`icon.json` (placement), the plate, and the two parameters that differ
from the tracer's defaults (`g0` and `feature_halfwidth`, both so the
thin mauve rim along the balloon's silhouette stays shading and does
not become a region of its own). The method, the scores and what was
tried are in `pipeline/README.md`, "The two traced flats retraced from
their layers (2026-12-07)".

The primitive generator `gen.mjs` was removed with this retrace (last
in the tree at `db82dab`).
