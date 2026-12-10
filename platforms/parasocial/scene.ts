import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const ARTWORK_SCALE = { scale: 1.777777778 } as const

export default {
  id: 'parasocial',
  plate: { glass: fitPaint('plate', 'parasocial-plate'), flat: '#050717' },
  items: [
    {
      kind: 'layer',
      id: 'line',
      transform: ARTWORK_SCALE,
      shapes: [
        {
          d: 'M2.6 2.9a.9.9 0 0 1 1.8 0v12.2a.9.9 0 0 1-1.8 0Z',
          fill: { glass: fitPaint('line', 'parasocial-line-glass'), flat: '#0672FF' },
        },
      ],
      effects: { rim: true },
    },
    {
      kind: 'layer',
      id: 'indigo',
      transform: ARTWORK_SCALE,
      shapes: [7, 11].map((y) => ({
        circle: [7.5, y, 0.9] as const,
        fill: { glass: fitPaint('indigo', 'parasocial-dots-indigo-glass'), flat: '#4940EC' },
      })),
      effects: { rim: true },
    },
    {
      kind: 'layer',
      id: 'violet',
      transform: ARTWORK_SCALE,
      shapes: [5, 9, 13].map((y) => ({
        circle: [11, y, 0.9] as const,
        fill: { glass: fitPaint('violet', 'parasocial-dots-violet-glass'), flat: '#9D3EDF' },
      })),
      effects: { translucentEdge: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'coral',
      transform: ARTWORK_SCALE,
      shapes: [3.25, 7, 11, 14.75].map((y) => ({
        circle: [14.5, y, 0.9] as const,
        fill: { glass: fitPaint('coral', 'parasocial-dots-coral-glass'), flat: '#FF5663' },
      })),
      effects: { rim: true },
    },
  ],
} satisfies Scene
