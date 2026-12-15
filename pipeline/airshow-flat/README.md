# Airshow balloon

Flat, Liquid Glass and Icon Composer share the ten balloon paths in
`platforms/airshow/scene.ts` and the gradients in `platforms/airshow/fit.json`.
After editing either file, regenerate both SVG sources from the repo root.

```sh
node pipeline/scene/compile.ts --only airshow
node pipeline/airshow-flat/balloon.ts
```

The scene compiler writes `platforms/airshow/icon.svg` with the purple
background. The second command writes `Airshow.icon/Assets/balloon.svg`
on a transparent 1024-unit canvas so Icon Composer can supply its own
light and dark backgrounds.

On macOS with Icon Composer or Xcode installed, refresh the native
renders and measure the engine recipe.

```sh
node pipeline/build-assets.mjs --only airshow --with-dark
node pipeline/build-recipes.mjs --only airshow --rebake --lm-res 512
```

Review the result before running `node pipeline/build-recipes.mjs --only
airshow --adopt <maxRmse>` with the accepted threshold. The recipe score
compares against Icon Composer. For the separate Blender reference and
SVG measurements, see the Airshow entries in `pipeline/README.md`.

`trace.json` records the earlier PNG trace and is unused by this build.
