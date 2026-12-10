# Brink icon provenance

Retrieved December 10, 2026. Gowtham Oleti’s Brink is listed as
Brink: Podcast Player on the App Store. The app is free, first released
March 16, 2026, and updated to 1.2.48 on November 19, 2026.
The iPhone IPA is version 1.2.48, build 21, with bundle ID
`gow.ProjectBrink`. [App Store](https://apps.apple.com/us/app/brink-podcast-player/id6760338948),
[developer site](https://trybrink.app/),
[9to5Mac coverage](https://9to5mac.com/2026/06/20/indie-app-spotlight-brink-brings-a-feature-rich-experience-to-iphone-podcast-listening/).

`ipatool` acquired the free license for App Store ID `6760338948` and
downloaded the iPhone IPA. Its primary `AppIcon` has Light, Dark, and
Tinted `IconImageStack` renditions. Decant
(`00d10ade1a78fee856797fd72600cf00339cd5bd`) recovered six original SVG
layers and their material settings. The developer site supplies PNG
icons, and its Android page offers a beta waitlist.
[Android beta](https://trybrink.app/android).

| Source | SHA-256 |
| --- | --- |
| iPhone IPA | `50722d1b490f4d9df2247a7944edfad899f68de0cd176b407ed83717dbd502d5` |
| `Payload/ProjectBrink.app/Assets.car` | `14298f1875bfd8726452fe1ff3d5712ba23485bc1a1df417c91c9ac9c68f9c52` |
| `Glass-Bar-1.svg` | `e56a57037d92b861c6b31e4b00784fe92cee710f68d562194fb748bbcadd988c` |
| `Glass-Bar-2.svg` | `07249f949ae50b7476f5bd19ad6d782628346f857519298610a7e2f25463bcc0` |
| `Glass-Bar-3.svg` | `2da60c66d25715b4acd1f6916ca968ea9b02f6c9f39a7384124374e024588307` |
| `Glass-Bar-4.svg` | `a14b11e19be87ac52f390061899af00b4fc26399ed098d4a4f58456c861fbb3d` |
| `Glass-Bar-5.svg` | `1b14d81f19ebd04e055af0db5f02a24e858b2f4ac50a4065873d0954316487b2` |
| `Glass-Bar-6.svg` | `0cd4a8e6f091c5904a0561346ef1f2ad0f24d6f5f9af6c81ea76aa70a81a6ccc` |
| [App Store page icon, 1024 px](https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/ef/28/36/ef2836bb-c5ef-edbc-0feb-70b82d9bc8ce/Placeholder.mill/1024x1024bb.png) | `5dbf185c19643210e8bdd795d1c1975af28b95663c84490fe6730d6e5dde5462` |

## Flat SVG

The scene uses the six shipped centerlines, 72-point round strokes, and
45° rotation. Each 1024-point layer scales by 1.05957 about the canvas
center and translates by −0.5 points on both axes. The flat retains the
declared Display P3 colors for the edge-to-edge orange plate and
white-to-peach strokes. The stop positions match the central 80% ramps
measured with material disabled. The library supplies the outer shape.
`flatSource` is `official`.

## Liquid Glass

The `decanted` bundle keeps all six SVGs byte for byte and preserves
the shipped glass flags, individual specular lighting, neutral shadow
at 0.45, and translucency at 0.2. Dark uses an orange mark on a charcoal
gradient. Removing the retired watchOS circle target produced identical
1024 px pixels in Default, Dark, Tinted Light, and Tinted Dark in
Icon Composer 27.2.

The SVG glass variant fits the plate and waveform fades against
Icon Composer 27.2, design generation 27. Shadow-off and specular-off
renders isolate the drop shadow and rim paints. The compiler marks all
these fits as glass effects. The recipe scores **2.46** RGB RMSE in
Display P3 at 1024 px with a 512 px lightmap and fitted glass gradients.
The same lightmap with solid glass colors scores 2.52, and the 128 px
lightmap with solid glass colors scores 3.51.

| Comparison at 256 px | Central RGB RMSE | Full-frame RGB RMSE |
| --- | ---: | ---: |
| Flat SVG vs. material-off render | 3.88 | |
| Flat SVG vs. Liquid Glass render | 7.69 | |
| Flat SVG vs. App Store | 7.78 | |
| Glass SVG vs. Liquid Glass render | 1.83 | 11.46 |
| Glass SVG vs. App Store | 2.46 | 11.31 |
| Liquid Glass render vs. App Store | 2.15 | 1.59 |

The SVG audit uses the default superellipse. The central crop omits
the perimeter, where the SVG and Apple masks differ.
