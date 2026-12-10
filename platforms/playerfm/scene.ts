import type { Scene } from '../../pipeline/scene/types.ts'

const HEADPHONE =
  "M26.22 18.761A10.607 10.607 0 1 1 13.231 5.737A2.231 2.231 0 0 1 14.39 10.046A6.145 6.145 0 1 0 21.914 17.591A2.231 2.231 0 0 1 26.22 18.761Z"
const WAVES =
  "M21.637 13.574A7.076 7.076 0 0 0 18.374 10.258A0.966 0.966 0 0 0 17.519 11.99A5.145 5.145 0 0 1 19.892 14.401A0.966 0.966 0 0 0 21.637 13.574ZM24.883 13.103A10.29 10.29 0 0 0 18.834 6.999A0.965 0.965 0 0 0 18.155 8.806A8.359 8.359 0 0 1 23.07 13.765A0.965 0.965 0 0 0 24.883 13.103ZM28.093 12.615A13.493 13.493 0 0 0 19.378 3.838A0.966 0.966 0 0 0 18.783 5.677A11.561 11.561 0 0 1 26.251 13.196A0.966 0.966 0 0 0 28.093 12.615Z"

export default {
  id: "playerfm",
  plate: {
    kind: 'linear',
    x1: 16,
    y1: 0,
    x2: 16,
    y2: 32,
    units: 'userSpaceOnUse',
    stops: [
      [0, '#E2334D'],
      [1, '#BA0923'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [0.083, -0.0659], scale: 1.00013 },
      shapes: [
        {
          d: HEADPHONE,
          fillRule: 'evenodd',
          fill: '#fff',
        },
        {
          d: WAVES,
          fillRule: 'evenodd',
          fill: '#fff',
        },
      ],
      effects: { shadow: true, fade: true, rim: true, translucentEdge: true },
    },
  ],
} satisfies Scene
