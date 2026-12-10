import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'snipd',
  plate: {
    glass: fitPaint('plate', 'snipd-glass-plate'),
    flat: {
      id: 'snipd-plate',
      kind: 'linear',
      x1: 16,
      y1: 0,
      x2: 16,
      y2: 32,
      units: 'userSpaceOnUse',
      stops: [
        [0, '#1D2366'],
        [0.1304, '#1C2264'],
        [0.9438, '#040728'],
        [1, '#040728'],
      ],
    },
  },
  items: [
    {
      kind: 'layer',
      id: 'back',
      shapes: [
        {
          id: 'backMark',
          d: 'M9.41591 22.52843A7.503423 7.503423 0 0 0 20.02816 11.91800Z',
          flatD: 'M9.4475 22.5088A7.4813 7.4813 0 0 0 20.0275 11.9287Z',
          transform: { translate: [0.03281, 0.0225] },
          flatTransform: null,
          fill: {
            glass: fitPaint('back', 'snipd-glass-mark-back'),
            flat: {
              id: 'snipd-bottom',
              kind: 'linear',
              x1: 0,
              y1: 12.375,
              x2: 0,
              y2: 24.5,
              units: 'userSpaceOnUse',
              stops: [
                [0, 'rgb(10,218,154)'],
                [1, 'rgb(0,163,112)'],
              ],
            },
          },
        },
      ],
      effects: { translucentEdge: true, shadow: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'front',
      shapes: [
        {
          d: 'M11.91873 20.07988A7.503913 7.503913 0 0 1 22.53015 9.46703Z',
          flatD: 'M11.9042 20.0458A7.4938 7.4938 0 0 1 22.5020 9.4480Z',
          fill: {
            glass: fitPaint('front', 'snipd-glass-mark-front'),
            flat: {
              id: 'snipd-top',
              kind: 'linear',
              x1: 0,
              y1: 7.4063,
              x2: 0,
              y2: 19.5938,
              units: 'userSpaceOnUse',
              stops: [
                [0, 'rgb(123,255,216)'],
                [1, 'rgb(0,227,158)'],
              ],
            },
          },
        },
      ],
      effects: { shadow: true, rim: { backdropRegions: ['backMark'] } },
    },
  ],
} satisfies Scene
