# Store artwork material review — October 2026

## Native shadow trial (2026-12-09)

Default keeps the white mark, native neutral shadow, and material settings.
Dark preserves its green gradient on an opaque mark above a matching
`#BFBFBF` glass silhouette. The lower group casts a native chromatic
shadow at 0.34 opacity, with 0.08 translucency and specular off. Only
Dark shows that group. Both Tinted appearances use the white mark with
shadow off, the closest fit in the native sweep.

Icon Composer 27.2 reproduced Default pixel for pixel. Against the
previous Dark render, the shadow region improved from 5.08 RGB RMSE
with shadow off to 3.94. The native shadow could only partially match
the broad Dark shadow. The Tinted Light and Tinted Dark shadow regions
scored 13.88 and 9.76 against their baked halos. The metric uses 256 px
sRGB renders and a 36 px silhouette dilation, excluding the mark and its
antialiased edge.

## Previous Default shadow refinement

The first Default refinement replaced the baked glow and shadows with
`light-material.svg`, which contains the unchanged white mark. Icon
Composer applied a native shadow to that silhouette. The baked artwork
was still selected for Dark and Tinted.

Default settings: specular on, translucency 0.26, neutral shadow at 0.75 opacity.

Native design-generation 27, ICC-converted to sRGB, central 60% RGB RMSE at 256 px against the refreshed App Store reference: **10.02 → 3.13**. Tests compared no shadow, neutral and chromatic shadows across multiple opacities, then refined translucency and specular.

Dark, TintedLight and TintedDark native renders are pixel-identical to the previous bundle. See ShadowRefinement.json for settings and measurements.

## Previous pass

Compared with the refreshed App Store raster using Icon Composer 27.1, design generation 27.

Default appearance: glass on, specular off, translucency 0.25, none shadow at 0.5 opacity. Dark and tinted material specializations retain their prior values.

Central 60% RGB RMSE against the store raster at 256px: 13.70 → 10.02. This measures native Liquid Glass against store artwork, unlike the directory’s vector-versus-store drift score.
