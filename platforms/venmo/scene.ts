import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const GLYPH =
  'M 734.5 230.757812 C 753.941406 262.753906 762.707031 295.714844 762.707031 337.34375 C 762.707031 470.132812 648.949219 642.632812 556.621094 763.761719 L 345.742188 763.761719 L 261.171875 259.828125 L 445.820312 242.359375 L 490.53125 600.941406 C 532.3125 533.113281 583.875 426.527344 583.875 353.855469 C 583.875 314.078125 577.035156 286.984375 566.351562 264.675781 Z'

export default {
  id: 'venmo',
  plate: '#008cff',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [-2.20662, -1.69444], scale: 0.035049872 },
      shapes: [{ d: GLYPH, fill: { glass: fitPaint('glyph', 'venmo-unmasked__b'), flat: '#fff' } }],
      effects: { translucentEdge: true, shadow: true, rim: true },
    },
  ],
} satisfies Scene
