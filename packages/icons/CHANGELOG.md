# Changelog

## Unreleased

### Added

- Add WaveCast (`wavecast`), with a flat icon and Liquid Glass bundle redrawn from the developer's artwork.

### Changed

- Draw Spotify’s green disc with a circle in Flat and Liquid Glass. Each of the six SVG downloads is 167 bytes smaller.
- Replace circular paths and equal-radius ellipses in Apple Podcasts, Global Player, gPodder, JioSaavn, LiSTNR, Overcast, Podimo, Wherever.Audio and Xiaoyuzhou. The 51 changed SVGs save 6,831 bytes (2,684 gzipped).
- Share Airshow’s ten balloon paths and fitted gradients across Flat and Liquid Glass. The default Flat SVG is 6,832 bytes and the default Glass SVG is 7,988 bytes, including its canvas rim.
- Shrink shipped SVG downloads and `@podlink/icons` bundles across both `glass` and `flat` styles:
  - Draw Zvuk’s two inner bands with one stroke and simplify its filled frame in flat. The three downloads save 2,424 bytes (1,063 gzip). The glass artwork is unchanged.
  - Compact Goodpods’ hand-drawn headphones in flat. The three downloads save 9,885 bytes (4,600 gzip). Keeping the original glass geometry adds a separate flat drawing to the core ESM bundle (+2,816 bytes, +1,261 gzip).
  - Use Tunestr’s solid purple record and orange note over the navy background in flat. Removing the highlights and shadow saves 12,208 bytes (2,939 gzip) across the three flat SVGs. Glass is unchanged.
  - Save 16,805 bytes (4,833 gzip) across the 12 flat Fediverse, Podcast Guru, TuneIn and RSS downloads. Fediverse and Podcast Guru reuse shapes. TuneIn has sharper letter corners, and RSS keeps its two original band widths. Glass downloads are unchanged.
  - Save another 6,119 bytes (1,411 gzip) across 18 SVGs. Simplify Queue’s clipped wedges and Netflix’s shadow in both styles, remove a transparent Moon FM glass highlight, and reduce Podbean’s flat glow from nine strokes to three. Netflix and Podbean shading can differ slightly.
  - Reduce 342 flat SVGs by 101,403 bytes (29,477 gzip) across all three shapes. Flat icons use fewer layers, shorter paths and selected solid fills. Edges and subtle shading may differ. Glass artwork is unchanged. The core ESM bundle shrinks by 15,184 bytes raw and 8,038 gzip, and grows by 11,929 with Brotli.
  - Remove redundant background layers from iHeartRadio and Spreaker in both styles and Instagram in glass. Flat iHeartRadio also shares one radial gradient between its background and signal strokes. The 15 exports save 4,854 bytes raw and 878 bytes gzipped. Rounded edges on Spreaker can look slightly different at small sizes in WebKit.
  - Replace nearly solid two-stop gradients with midpoint colors and refine small-size edges on Sonnet, Podchaser, iCatcher and Listen Notes. The 60 updated exports save 50.8 KB raw and 6.0 KB gzipped, including 42.3 KB raw on Queue.
  - Reduce 114 more SVGs across 22 platforms by 94.6 KB raw and 40.4 KB gzipped. Sonnet, Audiomack and Playapod account for 36.1 KB of the raw savings. Podchaser's glass shading follows the painted ring. Edge coverage can differ at small sizes.
  - Shrink Ko-fi, Podfriend, Pocket Casts and Instagram in both styles. Shared mug and face outlines, flat-ended arcs and closed strokes save 31.9 KB raw and 13.5 KB gzipped across 24 SVGs. Edges can differ at small sizes.
  - Use round-capped strokes and shared contours for Castbox, Overcast, Podhome, Spotify and Supercast in both styles, plus iHeartRadio, Player FM, Podbean, Podcast App, Podkicker and Sonnet in flat. The 48 smaller SVGs save 56.6 KB raw and 22.0 KB gzipped across all three shapes.
  - Prune definitions orphaned when `glass` drops flat-only elements, share the silhouette `<path>` and ring group in `specularRim()` (with optional `outlineId` reuse), drop default stop attributes, and omit the redundant viewport `<mask>` on `square` static SVGs.
  - Add arc-aware SVG path compaction, lossless deduplication for identical `<filter>`s, gradient stop lists (`href`), and long repeated `<path>`s (`<defs>` + `<use>`), convert dedicated white luminance fade masks to `mask-type:alpha`, and simplify glass mono-color opacity ramps within `1/255`.
  - Compact Tripod's six traced arm contours and re-derive its specular rims (`tripod.svg` 19.6 → 10.4 KB, `tripod-flat.svg` 9.3 → 2.6 KB; central RMSE 3.50 → 3.57 against Liquid Glass).
  - Compact Xiaoyuzhou's globe gradient, fade ramp, clipped refraction contours, and front-orbit rim bands, and strip unpainted no-stroke `<path fill="none">` anchors in the serializer (`xiaoyuzhou.svg` 15.0 → 8.8 KB, `xiaoyuzhou-flat.svg` 2.7 → 2.4 KB; central RMSE 4.39 → 4.38 against Liquid Glass).
  - Use Reddit's official 2-color full-bleed mark (`Reddit_Icon_2Color_FullBleed.svg`) for the `flat` variant while keeping the 3D-shaded Snoo for `glass` (`reddit-flat.svg` 4.9 → 1.4 KB).
  - Remove redundant bounding-box `<clipPath>` wrappers on `paypal`, `podengine`, `podlp`, `podnews`, `podstation`, `rephonic`, `siriusxm`, and `youtubemusic`, Cash App's hidden same-color flat squircle (`cashapp-flat.svg` 2.4 → 1.8 KB), and Podnews's same-color white rectangle over its white plate.
  - Full 120-icon flat outline audit & optimization pass (−189.2 KB across all 720 static exports, −82.8 KB across flat, `dist/core/index.js` 871.4 → 823.4 KB):
    - Remove dead/occluded paths on Buy Me a Coffee (`7.8 → 4.5 KB`, 12 invisible specks + occluded yellow fill + 4 dust subpaths + compacted cup), Ko-fi (`3.5 → 3.0 KB`, occluded duplicate white mug + alpha mask), and Podfriend (`2.5 → 2.4 KB`, 3 occluded duplicate eye `<use>`s); trim excess precision on Great Pods (`3.8 → 2.4 KB`), TuneIn (`5.2 → 4.0 KB`), and iHeartRadio (`4.2 → 3.1 KB`); reduce redundant multi-stop gradient ramps on Spreaker (`5.7 → 3.3 KB`), Fountain (`3.7 → 3.3 KB`), and Apple (`6.3 → 5.7 KB`).
    - Compact seven heavy bitmap-traced `drawn` contours (and re-derive scene rims): Goodpods (`11.0 → 6.4 KB`), Playapod (`6.3 → 3.1 KB`), Claro Música (`4.6 → 2.8 KB`), Sonnet (`6.0 → 4.0 KB`, glass `10.5 → 9.0 KB`), Audiomack (`4.1 → 2.8 KB`, glass `14.6 → 9.5 KB`), Podcast App (`3.7 → 1.5 KB`, glass `11.2 → 5.7 KB`), and KKBOX (`3.7 → 2.2 KB`, glass `13.3 → 9.0 KB`), all within `< 0.8` 512 px Chrome flat RMSE and `<= +0.006` Liquid Glass central drift.
  - Full 120-icon Liquid Glass outline audit & compaction pass (−201.4 KB across all 720 static exports: −194.2 KB / −8.4% across glass, −7.2 KB lossless across flat; `dist/core/index.js` 823.4 → 756.3 KB / −8.2%):
    - Fix self-closing `<linearGradient …/>` / `<radialGradient …/>` regex handling in `serialize-svg.ts` (unlocking stop reduction on Bluesky and other `href`-sharing gradients), generalize glass DP stop reduction to 4-channel RGBA within `1/255`, alias and remove exact-duplicate gradients, and normalize `rgb(r,g,b)` to shortest hex (`−12.7 KB` across static exports, `maxDiff <= 1` in Chrome).
    - Compact generated specular rims across 45 scene-source platforms (43 previously at default `0.001 / prec 3`, plus legacy tight `overcast` and `apple`), refit Apple Podcasts' over-sampled refraction/person gradients and refraction paths (`apple.svg` `15.4 → 13.4 KB`, Chrome RMSE `0.33`), and compact imported rims and custom `derived.paths` across 16 platforms (`rumble`, `threads`, `youtube`, `youtubemusic`, `whatsapp`, `podcaststracker`, `parasocial`, `mastodon`, `rssradio`, `linkedin`, `siriusxm`, `sodes`, `snipd`, `rss`, `moonfm`, `twitch`), all within `<= +0.043` central Liquid Glass drift and zero `.icon` bundle changes.

## 1.0.0

### Deprecated

- Deprecate podStation: its Chrome extension was delisted from the Chrome Web Store in August 2026 (2026-12-10 retirement audit). It is now `active: false` with `deprecated: { since: '1.0.0', reason }`; its ID and artwork keep resolving until the next major release. Stop offering it for new links.

### Added

- Add Brink (`brink`), Fediverse (`fediverse`), Himalaya (`himalaya`), Tripod (`tripod`), and Wherever.Audio (`wherever`, alias `whereveraudio`) to the core, React, and static icon exports.
- Add the `PlatformDeprecation` type and `Platform.deprecated`: a deprecated platform is `active: false` and carries `deprecated: { since, reason }`. Its ID keeps resolving until the next major release.
- Add `rootFill` and `shapeVariants` to `IconData`.
- Goodpods, Playapod and Buy Me a Coffee round their coordinates (14.2 → 11.0, 8.0 → 6.3, 8.9 → 7.7 KB) with no visible change (render RMSE ≤ 0.26).
- SoundCarrot's icon is retraced from the official artwork: closer to the app's carrot, and 25 KB → 4.9 KB.
- Castro's Liquid Glass bundle drops its baked Dark and Tinted glow (79 KB → 11 KB); Dark uses Icon Composer's shadow and Default is unchanged.
- Add Podlink, SoundCarrot, and Podcasts Tracker to the core, React, and static icon exports.
- Add `Platform.categories` with the primary category first, the ordered `PLATFORM_CATEGORIES` list, the `PlatformCategory` type, and `getPlatformsByCategory()` to the core API. Categories: `podcasts`, `music`, `membership`, `support`, `social`, `video`, `resources`.
- Added the `ios` shape to `PlatformIcon` and static `<id>-ios.svg` exports. The default remains `superellipse`.
- Add Supercast, Memberful, and Supporting Cast to the core, React, and static icon exports.
- The `superellipse` and `ios` shapes now carry the Liquid Glass canvas rim: light along the top and bottom edges and shade along the sides, as plain strokes and gradients inside the shape. It is on by default in `PlatformIcon` (`specular={false}` turns it off) and in static `<id>.svg` and `<id>-ios.svg`; `square` and `<id>-square.svg` are unchanged. `shapes.superellipse.specularRim(size, idPrefix)` and `shapes.ios.specularRim(size, idPrefix)` return the markup for custom renderers.
- A `flat` variant of every icon, beside the default `glass`: the same artwork without the effects added to approximate Liquid Glass (specular rims, material shadows, translucency fades, drawn refraction, plate fills fitted to glass renders) and without the canvas rim. Brand-authored shading stays. `<PlatformIcon variant="flat">`, `getIconData(id, 'flat')`, the `IconVariant` type, and static `<id>-flat.svg`, `<id>-flat-ios.svg` and `<id>-flat-square.svg`. Glass output is unchanged.

### Changed

- Flat icons now come from the refraction catalog: most shared platforms are redrawn, and `platforms` is sorted by ID.
- Correct the display names AntennaPod (was Antennapod), SoundCloud (was Soundcloud) and Anytime Podcast Player (was Anytime Player). IDs are unchanged.
- PayPal and Podcast Addict's glass icons adopt Liquid Glass: specular rims and glass shadows, a translucent front P for PayPal, and no long shadow for Podcast Addict. Their flat variants are unchanged.
- AntennaPod, Downcast, Podbean and Podverse's glass icons adopt Liquid Glass: specular rims, glass shadows (a glow on Podbean and Podverse) and translucency that lets each mark take on its plate lower down. Their flat variants are unchanged.
- The PayPal, Podcast Addict, Deezer, X, Kick, Substack and SoundCloud glass icons gain Liquid Glass translucency: each mark fades toward its plate lower down, and PayPal's upper-left P now sits on top, with the lower P showing through it. Flat variants are unchanged.
- The Podkicker, Podchaser, Podcast Index and Podurama glass icons adopt Liquid Glass: specular rims, glass shadows and translucency that fades each mark toward its plate lower down. Flat variants are unchanged.
- The Audacy, Audiomack, Castbox, Castro and Gaana glass icons gain stronger Liquid Glass translucency: each mark takes on its plate color lower down. Flat variants are unchanged.
- The iVoox, KKBOX, LiSTNR, Patreon and Player FM glass icons take on more of their plate lower down, matching stronger Liquid Glass translucency (0.4). Flat variants are unchanged.
- The Podcast App, Podcasts Tracker, Podimo, Radio Thmanyah and RSS glass icons take stronger Liquid Glass translucency (0.4), so each mark takes on more of its plate lower down. Flat variants are unchanged.
- The iHeartRadio and Metacast glass icons adopt Liquid Glass (specular rims, glass shadows and translucency), and Wavlake takes stronger translucency (0.4), so each mark takes on its plate lower down. Flat variants are unchanged.
- The RSSRadio, SiriusXM and TIDAL glass icons take more Liquid Glass translucency, so each mark takes on more of its plate lower down. YouTube and YouTube Music keep theirs, which protects the red. Flat variants are unchanged.
- The Zvuk, Spreaker and Supercast glass icons adopt Liquid Glass: specular rims, glass shadows and translucency that lets each mark take on its plate lower down. Flat variants are unchanged.
- The TrueFans, Sonnet and Global Player glass icons adopt Liquid Glass: specular rims, glass shadows and translucency that fades each mark toward its plate lower down. Flat variants are unchanged.
- Minify shipped SVG artwork and downloads while keeping each static file’s stem in every SVG ID and scoping React IDs per instance.
- Shrink the Apple Podcasts and Overcast glass SVGs while preserving byte-identical flat downloads.
- Halve the size of gPodder's Liquid Glass artwork by sharing repeated paths.
- Reduce the size of the Castro and AntennaPod Liquid Glass bundles and the AntennaPod flat SVG by sharing repeated paths.
- Rebuild the Anytime Player, Snipd, and Tunestr Liquid Glass bundles with smaller SVG-only assets and match their glass SVGs to the new renders.
- Replace raster layers in Pandora, Airshow, Xiaoyuzhou, and Podcast Parrot with SVG layers and reduce the size of their vector icons.
- Vectorize the Liquid Glass bundles for Instagram, Bluesky, Mastodon, and Queue. Reduce SVG sizes for Instagram, Mastodon, and Queue.
- Replace Audible’s baked glow with a compact shadow fitted to its Liquid Glass render.
- Refine the glass-variant glyph shadows and rims for ’sodes and Twitch.
- Refine the default glass shadows, rims, and glyph shading for Bluesky, Anytime Player, Overcast, Podlink, and Instagram.
- Give the Deezer, X, Kick, Substack, and SoundCloud glass SVGs the specular rims and shadows of their new Liquid Glass renders. Flat downloads are unchanged.
- Match the Playapod reel, Goodpods headphones, and Hark arcs to the artwork shipped in their iPhone apps.
- Use the shipped Discord and Snipd icon stacks to match the shading and rims in the default SVGs.
- Refine the default iCatcher, JioSaavn, Pandora, Fountain, RSSRadio, and SoundCloud icons against their App Store artwork.
- Match the Podcast Guru, Podcast App, and Audible icons to their current iPhone artwork.
- Adopt Xiaoyuzhou’s current iPhone icon stack and match its ring translucency and planet shading in the glass SVG.
- Match the default Snipd, Xiaoyuzhou, Moon FM, Podcast Republic, and Subscribe on Android SVGs more closely to their Liquid Glass masters.

- Match LinkedIn's glyph contour to the iPhone icon and its default glass rim and shadow to the App Store artwork.
- Match Patreon's glyph shading and YouTube's red plate, play cutout, and shading more closely to their App Store icons.
- Refine the glass SVG shadows, rims, and shading for Castamatic, Pandora, YouTube Music, Airshow, and YouTube.
- Match the Podcasts Tracker and Yoto icons to their current iOS artwork.
- Match the background gradients of Global Player, KKBOX, and RSSRadio more closely to their App Store icons.
- Match the Buy Me a Coffee, Cash App, Discord, Facebook, Kick, NPR, PayPal, Rumble, TikTok, Twitch, Venmo, WhatsApp, and X icons more closely to their App Store artwork.
- Refine the glass-variant glyph shadows and rims for Cash App, Facebook, Twitch, and LiSTNR.
- Replace PeerTube's Sepia artwork with the current mobile app's play mark.
- Match the App Store colors in the Patreon, Substack, and Metacast icons.
- Redraw the Patreon and Substack glyphs to match their App Store icons.
- Match the glyph shading in the default Mastodon, Threads, and LinkedIn icons to their shipped artwork.
- Refine the shadows in Overcast's default glass variant to match its shipped iOS icon.
- Match the shadows and lighting in the default WhatsApp, PeerTube, Venmo, and Rumble icons more closely to their App Store artwork.
- Match the shadow and play-cutout rim in Rumble’s glass SVG more closely to its Liquid Glass render.
- Refine the glass glyph shading in Instagram, the dark plate gradient in Threads, and the glyph shadow in Podcast Republic.
- Refine Moon FM’s chevron lighting and Xiaoyuzhou’s orbit shading, and use Google’s shaded Android head in the default Subscribe on Android icon.
- Refine the default TuneIn and Threads plate gradients, match the plain TuneIn and Netflix plates to their App Store colors, and correct Castro’s plate in both SVG variants and Liquid Glass.
- Match Metacast's glyph placement to its current iPhone icon.
- Use the shipped iPhone Liquid Glass artwork for Parasocial and Pocket Casts and match the glass SVGs to it.

### Fixed

- `resolvePlatformId`, `getPlatform` and `getIconData` returned Zvuk for an empty string, for punctuation, and for any input with no Latin letters or digits. They now return `undefined` for those inputs. The Anghami, Xiaoyuzhou and Zvuk aliases in other scripts (`أنغامي`, `小宇宙`, `Звук`) now resolve to their own platforms, and accents are folded (`Claro Música` → `claromusica`).

### Breaking

- Removed Hungama. Its ID and aliases no longer resolve and its icon exports are gone. Map stored references to another platform or drop them.
- Removed 23 legacy platforms whose services have shut down or stopped distributing podcasts (#14): apollo, breaker, breez, bullhorn, deepcast, fathom, google, instacast, itunes, jam, lnbeats, luminary, mixerbox, podhero, podknife, podvine, podyssey, radiopublic, resso, samsungfree, stenofm, stitcher and wondery. Their IDs and aliases no longer resolve and their icon exports are gone. Map stored references to another platform or drop them.
- Removed `circle` from `IconShape`, the React `shape` prop, and static `<id>-circle.svg` exports. Use `square` or `superellipse` in React and `<id>-square.svg` or `<id>.svg` for static icons.
- Removed `PlatformBadge`, the core badge helpers and data fields, badge metadata, and the `@podlink/icons/static/badges/*` exports.

## 0.6.0

- Add NPR (the official logo on white) and BBC Sounds (the BBC blocks over the orange SOUNDS wordmark on black) through the existing core, React, typed platform IDs, static icon, and “Listen on” badge APIs.

## 0.5.0

- Add Nostr with a white community glyph on purple through the existing core, React, typed platform IDs, static icon, and “Follow on” badge APIs.
- Add PeerTube through the existing core, React, typed platform IDs, static icon, and “Watch on” badge APIs using David Revoy’s original Sepia mobile app icon, with its white background and gradient shadow.

## 0.4.1

- Render React badge artwork using its own viewBox, fixing scale and placement for badges whose coordinates differ from the platform icon.
- Preserve badge and dark-badge viewBoxes in generated icon data. `resolveBadgeViewBox(data, theme?)` follows the content fallback chain and defaults to light; existing one-argument calls and legacy `IconData` remain supported.

## 0.4.0

- Use “Follow on” for the six new social/community badges and “Support on” for the five new supporter badges; retain React label overrides and all released outputs.
- Add Threads, Bluesky, Mastodon, Discord, Reddit, WhatsApp, Ko-fi, PayPal, Buy Me a Coffee, Venmo, and Cash App through the existing core, React, and static APIs, preserving all 95 released platform IDs and artwork.

## 0.3.0

- Add Twitch, Kick, Rumble, Facebook, Instagram, LinkedIn, TikTok, X, Substack, and Patreon through
  the existing core, React, and static APIs; `twitter` resolves to `x`.
- Fix unintended black fills in gPodder and Podurama React icons/badges by
  explicitly preserving their stroke-only paths; original colors/geometry remain.
- Preserve all 85 published 0.2.0 IDs and metadata, and exact artwork/rendering
  for the other 83 platforms. Add compatibility coverage against the actual published package
  and Podlink's current consumer ID inventory.

## 0.2.0

### Breaking

- Removed `PodlinkProvider`, `usePodlinkConfig`, `PodlinkConfig`, and `PodlinkProviderProps` from `@podlink/icons/react`.
- React icons and badges are now prop-only and can render from Next.js App Router Server Components.

### Migration

- Pass defaults directly to `PlatformIcon` and `PlatformBadge`, or create app-local wrapper components for shared defaults.
- Use `@podlink/icons` for framework-agnostic SVG data and metadata in server-only helpers.

### Changed

- Added npm package metadata: `homepage`, `repository`, and `bugs`.
