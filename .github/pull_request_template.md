## What does this PR do?

<!-- One or two sentences. -->

## Platforms

<!-- Platform ids, e.g. pocketcasts, tidal -->

-

## Type of change

- [ ] New platform
- [ ] Updated icon
- [ ] Retired platform (deprecated or removed)
- [ ] Non-icon change (docs, scripts, site)

## Icon checklist

<!-- For platform changes. See CONTRIBUTING.md, "Add a platform". -->

- [ ] Artwork comes from the platform's own app or brand assets (source linked below)
- [ ] `meta.json` has `name`, `active`, `categories`, `url`, `added` and, with an `icon.svg`, `flatSource`
- [ ] `icon.svg` is a full-bleed square with `viewBox="0 0 32 32"`
- [ ] `pnpm validate` passes (a new `.icon` bundle may fail only on "never rendered")
- [ ] `pnpm --filter @podlink/icons test` passes
- [ ] `packages/icons/CHANGELOG.md` has a line under `## Unreleased`

## Source

<!-- Link the official artwork and the date you retrieved it. -->
