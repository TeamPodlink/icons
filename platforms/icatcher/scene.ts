import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const WAVES =
  'M3.69 4.9A18.81 18.81 0 0 1 27.52 28H23.25A14.9 14.9 0 0 0 3.69 9.34ZM3.69 12.39A11.65 11.65 0 0 1 19.3 28H15.09A8.16 8.16 0 0 0 3.69 16.55Z'

// Splitting at the apex improves small flat icons but changes the glass edge mask.
const FLAT_WAVES =
  'M9.44 4a18.81 18.81 0 0 1 18.09 24h-4.28A14.91 14.91 0 0 0 3.69 9.34V4.9A18.81 18.81 0 0 1 9.44 4Z' +
  'M3.69 16.55A8.16 8.16 0 0 1 15.09 28h4.21A11.66 11.66 0 0 0 3.69 12.39Z'

const PLAY =
  'M11.4 22.46a.69.69 0 0 1 0 1.2l-3.81 2.13a.69.69 0 0 1-1.03-.6v-4.26a.69.69 0 0 1 1.03-.6Z'

export default {
  id: 'icatcher',
  note: 'The glass waves use a translucent ramp. The flat waves follow the original curve at its apex.',
  plate: {
    kind: 'linear',
    id: 'icatcher-background',
    x1: 16,
    y1: 0,
    x2: 16,
    y2: 32,
    units: 'userSpaceOnUse',
    stops: [
      [0, '#0058b2'],
      [1, '#0058b3'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'waves',
      shapes: [
        {
          d: WAVES,
          flatD: FLAT_WAVES,
          fill: { glass: fitPaint('waves', 'icatcher-glass-waves'), flat: '#fff' },
        },
      ],
      effects: { translucentEdge: true },
    },
    {
      kind: 'group',
      shapes: [
        { circle: [8.91, 22.97, 4.97], fill: 'none', stroke: { paint: '#fff', width: 1.12 } },
        { d: PLAY, fill: '#fff' },
      ],
    },
  ],
} satisfies Scene
