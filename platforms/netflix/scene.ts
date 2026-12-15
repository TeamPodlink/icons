import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

// Netflix 18.49.0 ships a Liquid Glass stack (Assets.car IconImageStack "AppIcon",
// decanted 2026-09-19): three SVG layers over an automatic-gradient display-p3 0.043
// canvas — top-layer (the diagonal, fill srgb .898,.035,.078), Shadow Mid Layer 4 (the
// diagonal's shadow gradient), bottom-layer (the stems, fill srgb .698,.027,.063). This
// flat is those layers at the bundle's placement (220×400 natural, scale 1.76432 /
// 1.78568, translation −1 / −0.5 pt) over the plate as ictool paints the canvas (per-row
// fit of the master). The glass variant adds only specular highlights.

// The two stems (bottom-layer), one path, in the layers' 220×400 space.
const STEMS = "M143.12 0V208.2L157.96 251.08C162.76 264.96 189.84 343.12 191.96 349.4L206.04 390.08L207.76 394.92L219.36 399.72L219.56 399.8L219.72 399.88L220 400V0H143.12Z" + "M0 27.8V400C30.56 396.24 45.84 394.8 76.88 393.36V191.8L13.92 9.92L12.24 5.08L0.64 0.28L0.24 0.12L0 0V12.12V27.8Z"
// The diagonal (top-layer).
const DIAGONAL = "M78.56 0H0L139.08 393.36C166.144 394.286 193.148 396.502 220 400L78.56 0Z"

const LAYER_PLACEMENT = { translate: [9.9039, 4.973], scale: 0.055135 } as const

export default {
  id: 'netflix',
  note: 'Netflix Liquid Glass stack (see the header comment): stems, the diagonal’s shipped shadow, the diagonal; specular rims imported from specular-flat.',
  plate: {
    glass: fitPaint('plate', 'netflix-plate'),
    flat: '#0B0B0B',
  },
  items: [
    {
      kind: 'layer',
      id: 'stems',
      transform: LAYER_PLACEMENT,
      shapes: [{ id: 'stems', d: STEMS, fillRule: 'evenodd', fill: '#B20710' }],
      effects: { rim: true },
    },
    {
      // Rotate the shadow gradient into stem coordinates and paint the same
      // silhouette directly. The stop opacities include the original red
      // luminance mask’s 0.353 attenuation in the App Store rendering.
      kind: 'group',
      transform: { translate: [9.8461, 4.8395], scale: 0.055802 },
      shapes: [
        {
          d: STEMS,
          fillRule: 'evenodd',
          fill: {
            kind: 'linear',
            id: 'netflix-shadow-paint',
            x1: 176,
            y1: 176,
            x2: 44,
            y2: 223,
            stops: [[0.00480769, "#7c020d", 0], [0.05, "#7c020d", 0.0318], [0.25, "#7c020d", 0.353], [0.75, "#7c020d", 0.353], [0.95, "#7c020d", 0.0318], [1, "#7c020d", 0]],
          },
        },
      ],
    },
    {
      kind: 'layer',
      id: 'diagonal',
      transform: LAYER_PLACEMENT,
      shapes: [{ d: DIAGONAL, fillRule: 'evenodd', fill: '#E50914' }],
      effects: { rim: { backdropRegions: ['stems'] } },
    },
  ],
} satisfies Scene
