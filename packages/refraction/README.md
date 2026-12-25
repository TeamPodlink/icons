# @podlink/refraction

Rendered Liquid Glass podcast app icons. Every file is derived from a
`.icon` bundle (see `platforms/*/` in the repo) by Apple's own Icon
Composer renderer — ground-truth pixels, not approximations.

This package is **private render staging**, not an npm delivery: the
`version` field names the release, `pipeline/build-assets.mjs` renders
into `assets/` (gitignored), and `pipeline/upload-assets.mjs` publishes
the files to Cloudflare R2 under the immutable prefix
`https://icon-assets.podlink.com/<version>/`. `pnpm release` bumps the
version and runs both; release prefixes are never overwritten.

Per bundle slug (see `manifest.json` for the full list):

```
assets/<slug>.png            1024px Default master
assets/<slug>-{32,64,128,256,512}.avif   AVIF-primary sized set
assets/<slug>-{32,64,128,256,512}.webp   WebP fallback set
```

Icon Composer renders the macOS squircle for each bundle. Releases use
the Default rendition. Add `--with-dark` to `build-assets.mjs` to render
distinct Dark assets for local inspection.

Default bundles are named by platform id (`overcast`, `pocketcasts`);
an alternate icon would append its variant (for example, `-pride`).

## Use from the CDN

```
https://icon-assets.podlink.com/<version>/overcast-128.avif
```

The prefix is immutable and served with
`Cache-Control: public, max-age=31536000, immutable`.

## Bulk download

`node pipeline/upload-assets.mjs --zip <out>` produces a flat
`assets-<version>.zip` (all files + `manifest.json`) for attaching to
the GitHub Release. For individual icons, the directory site
(icons.podlink.com) offers per-card downloads.

Icon artwork remains the property of each app's owner; it is reproduced
here for identification purposes.
