# Podlink and podcast player icons

Retrieved December 8, 2026. The flats use 32 × 32 full-bleed artwork. The
library applies the selected outer shape.

| ID | Source and comparison | Flat treatment |
| --- | --- | --- |
| `podlink` | Podlink's first-party [site icon](https://github.com/TeamPodlink/podlink-v3/blob/f46a9abe979fa678e4d0e0117ff435074eeaa88e/src/app/icon.svg) | Replace the rounded plate with a full-bleed square in the original `#335FFF`. Keep the white glyph path and its placement verbatim. |
| `thepodcastapp` | The App Store marketing image, [Google Play artwork](https://play.google.com/store/apps/details?id=com.magnolia.thepodcastapp), and [press PNG](https://thepodcastapp.dev/press) show a fox with a microphone and a headphone-wearing owl against blue. The gold owl and headphones on navy in [TeamPodlink/icons#6](https://github.com/TeamPodlink/icons/pull/6) and [TeamPodlink/badges#7](https://github.com/TeamPodlink/badges/issues/7) differ in subject, colors, and composition. | Replaced the candidate with a measured vector trace of the 1024 px App Store marketing image. `flatSource: drawn`. This entry identifies Magnolia Apps' The Podcast App, distinct from `podcastapp` at podcast.app. |
| `soundcarrot` | The SVG in [TeamPodlink/badges#8](https://github.com/TeamPodlink/badges/pull/8) is byte-for-byte identical to the [official linking SVG](https://soundcarrot.com/icons/soundcarrot-icon-square.svg). Its carrot and indigo plate match the [web app's touch icon](https://soundcarrot.com/icons/icon-192-v3.png). | Remove the outer clip. Keep the `#4559B4` plate, mascot paths, colors, and placement. |
| `podcaststracker` | Jonathan Antoine supplied the vector in [TeamPodlink/badges#9](https://github.com/TeamPodlink/badges/pull/9). The white broadcast tower and diagonal purple gradient match [Google Play](https://play.google.com/store/apps/details?id=com.jonathanantoine.Podcasts) and the vector lockup on the [developer site](https://jonathanantoine.com/podcast.html). The [iOS artwork](https://apps.apple.com/us/app/podcasts-tracker/id1450382384) has a smaller tower, a solid purple plate, and a long diagonal shadow. | Expand the developer's rounded plate to a square, retain the gradient and glyph paths at their supplied placement, and prefix the gradient ID. The diagonal gradient stays in the SVG layer in the Liquid Glass bundle. |

## The Podcast App source checks

The website manifest and press kit both provide PNGs. The press PNG and the
App Store marketing image differ by 0.48 RGB RMSE per channel over the
central 60% at 256 px. The linked Podcast Index image returned HTTP 403.
The initial pass used the App Store PNG. On December 9, the iPhone
3.0.641 (build 641) IPA confirmed a 1024 px PNG primary,
`Icon-App-1024x1024@1x.png`, in `Assets.car`. The bundle uses that
painting and the current SVG refits it with 128 contour colors.

The Google Play APK was retrieved with apkeep. Android's `ic_launcher`
for `com.magnolia.thepodcastapp` (3.0.660, version code 660) uses a
`#3B7DD6` background and a 432 × 432 raster foreground,
`ic_launcher_foreground.webp`. Its signing certificate SHA-256 is
`a45cf9f12d86cfc2c37c4c95597640d481073f94bb88318c6a33bf9383c25b62`.
The developer publicly links the same App Store artwork in their
[app listing submission](https://forums.commentcamarche.net/forum/affich-38317859-demande-d-ajout-d-un-logiciel-l-appli-podcast-the-podcast).

The initial compact trace used a 288 px Lanczos resize of the marketing PNG.
After bilateral smoothing, k-means in CIELAB assigns the image to 22
color clusters. Components smaller than three working pixels
are merged into neighboring regions. Smoothed marching contours are
simplified at 0.75 working pixels and quantized to half-pixel coordinates.
Each retained foreground color uses one compound path. A vertical
gradient and five radial gradients fit the blue backdrop and floor
lighting sampled from the source. The SVG is 32,972 bytes, down from
630,934 bytes.

Against the source in headless Chrome, RGB RMSE over the central 60% at
256 px went from 14.69/255 to 18.46/255. The compact trace scores
15.31/255 over the full frame at 256 px and 12.06/255 at 32 px.

## Source SHA-256

| File | SHA-256 |
| --- | --- |
| [Podlink site icon SVG](https://github.com/TeamPodlink/podlink-v3/blob/f46a9abe979fa678e4d0e0117ff435074eeaa88e/src/app/icon.svg) | `94d618722afc3a4efc5c200d74b4c85f7ae7228c4ecb30ab4212b6c1692e4995` |
| [The Podcast App PR SVG](https://raw.githubusercontent.com/LegaSage/icons/2e81f187206408f411dde6ee1a1f8dd68f6b012e/src/source-icons/thepodcastapp/icon.svg) | `0a989e0061e36fecc033946be49efe5bf7dcda8c2d0d933e5a946c9f5b8e9215` |
| [The Podcast App App Store marketing PNG](https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/24/b8/8e/24b88e23-c466-2f57-d754-f1531e2c2a69/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/1024x1024bb.png) | `3246a0d075bd330668069bcca5cc913a2ceb6b5fe721508cba94365dd2df949f` |
| [The Podcast App press PNG](https://thepodcastapp.dev/icon-512.png) | `4ddff685646009a8fb19bfd633968808e97c384df938734137d7e0cb548a18e4` |
| [The Podcast App Google Play PNG](https://play-lh.googleusercontent.com/-I4tpinuhvk16Z--lu9qFs5-77KggbaVlOcIfNSMs5Yzt-7AcmiyO0Vyv8AKmcuJm-6uqYxGn_GlgbYA0H--=s0-br30) | `0d4c774332d8403a20faed8a9028b89be63e4c9998739682ab2236d5c62f6604` |
| The Podcast App Google Play APK | `885051fe478594baea771faa79c7a2169dca648073d8149d7634550745fcf164` |
| APK `ic_launcher_foreground.webp` | `2c30af71d0d15f7525e62c0a0ab438ca45a7cfd5a5b2d736118f9ff7e257638e` |
| [SoundCarrot official SVG](https://soundcarrot.com/icons/soundcarrot-icon-square.svg) and [PR SVG](https://github.com/lightson/badges/blob/c29580c67bab441c639768f7023b81a3180ca385/public/icons/soundcarrot.svg) | `601a1f626e1eed9867e92b6812ce157cb06defa5c4ef4fc4a18f0626b5178ab4` |
| [SoundCarrot touch icon PNG](https://soundcarrot.com/icons/icon-192-v3.png) | `e179b5d990d44573108cb8aac601f0fbcf0024cb00ebf9ffbf48fbdc693d23ad` |
| [Podcasts Tracker developer PR SVG](https://raw.githubusercontent.com/jonathanantoine/badges/b31b2bc4529e7b2def078ac04304ab89d1fda075/public/icons/podcaststracker.svg) | `84c99217b8104140116cd9d81853fefdca0816354d6873b029557dba4e8d3ca6` |
| [Podcasts Tracker developer site lockup SVG](https://jonathanantoine.com/assets/img/podcast.logo-white.svg) | `c222e2d09e221d5b9d0bd03fba06c44ebb224056e28fb1ccc2a32f599c8dc928` |
| [Podcasts Tracker Google Play PNG](https://play-lh.googleusercontent.com/sMlNu5QI5T2dlwbJG58HRF1ExUHqOCTOnroRsxb7e1iHdIT9i6v6Ay1odbwkWTW2-QbZUS7V1VQIInt3EV4t=s0-br30) | `6348830777d764b40047d9fd25cfc5e45b8f5f8662fed164ee92a965e7152c97` |
| [Podcasts Tracker App Store marketing PNG](https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/4e/5c/1d/4e5c1d17-2eed-c287-3c3f-78160c83b828/appicon-1x_U007emarketing-0-8-0-85-220-0.png/1024x1024bb.png) | `6a95afe923a1f58296c0c02357b594a789d8ec5fd0cc6c7d82d83429b4d6798b` |

The [current flat SVG for The Podcast App](../platforms/thepodcastapp/icon.svg)
has SHA-256 `5354278234094f10129786f59ef49b5ac9a50ab3e2026459d4e45631cc594605`.
