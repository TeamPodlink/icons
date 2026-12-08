# podcastparrot flat facet

`platforms/podcastparrot/icon.svg` is traced from the bundle's own layer
(`PodcastParrot.icon/Assets/parrot.png`) by the shared tracer:

```sh
python3 pipeline/trace-flat/trace.py podcastparrot
```

`trace.json` is its whole configuration: the layer, the bundle's
`icon.json` (placement), the plate, and the one parameter that differs
from the tracer's defaults (`g_lo`, which lets the two rows of wing
feathers part the wing into three regions). The method, the scores and
what was tried are in `pipeline/README.md`, "The two traced flats
retraced from their layers (2026-12-07)".

`supplied.svg` is the maintainer's hand-drawn parrot (2026-09-17). It is
kept as a record; nothing reads it. The toolchain that refitted it to
the raster was removed with this retrace (last in the tree at `db82dab`).
