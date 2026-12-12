import { type Scene } from '../../pipeline/scene/types.ts'

const BARS =
  'M7.7127 14.6581V17.7325M11.0289 12.7291V20.9576M14.345 11.0713V18.5463M17.6611 11.9153V18.6934M20.9772 14.5978V18.3956M24.2934 16.5872V17.4311'
// The three bridges bend inward where they meet the bars.
const BRIDGES =
  'M7.7128 14.8085H8.7677A0.6031 0.6031 0 0 0 9.974 14.8085H11.0289V17.552H9.974A0.6031 0.6031 0 0 0 8.7677 17.552H7.7128ZM11.0289 13.5426H12.0838A0.6031 0.6031 0 0 0 13.2901 13.5426H14.345V16.2559H13.2901A0.6031 0.6031 0 0 0 12.0838 16.2559H11.0289ZM14.345 14.1756H15.4A0.6031 0.6031 0 0 0 16.6062 14.1756H17.6612V16.8889H16.6062A0.6031 0.6031 0 0 0 15.4 16.8889H14.345Z'

export default {
  id: 'castbox',
  note: 'Registered Castbox glyph over the diagonal brand plate.',
  plate: {
    kind: 'linear',
    id: 'castbox-unmasked__a',
    x1: 0.0,
    y1: 0.0,
    x2: 32.0,
    y2: 32.0,
    units: 'userSpaceOnUse',
    stops: [
      [0.0, '#FFA85D'],
      [1.0, '#FF4B1C'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [-0.5881, -0.5724], scale: 1.03679 },
      shapes: [
        { d: BARS, fill: 'none', stroke: { paint: '#fff', width: 2.1099, lineCap: 'round' } },
        { d: BRIDGES, fill: '#fff' },
      ],
      effects: { fade: true, rim: true },
    },
  ],
} satisfies Scene
