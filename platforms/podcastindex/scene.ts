import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const MARK = { glass: fitPaint('mark', 'podcastindex-mark'), flat: 'color(display-p3 .9765 0 0)' }
const WAVES =
  'M10.7 17.81a5.56 5.56 0 0 1 0-8.26m10.6-.01a5.56 5.56 0 0 1 0 8.26M24.07 5.39C30.69 10.29 28.59 19.03 24.05 21.94'

export default {
  id: 'podcastindex',
  note: 'One glass layer over the white plate, with 0.5 translucency so the plate lightens the stem foot.',
  plate: '#fff',
  items: [
    {
      kind: 'layer',
      id: 'mark',
      shapes: [
        ...(['glass', 'flat'] as const).map((variant) => ({
          variant,
          d: WAVES,
          fill: 'none',
          stroke: { paint: MARK[variant], width: 2.79, lineCap: 'round' as const },
        })),
        { d: 'M9.05 22.78a1.24 1.24 0 00-.28-1.93 8.9 8.9 0 010-14.36c1.44-.86-.07-3.4-1.68-2.21a11.2 11.2 0 00-4.74 9.39 12.4 12.4 0 004.75 9.39 1.4 1.4 0 001.95-.28zM14.4 16.2 11.01 32h2.94l3.36-15.63a3 3 0 1 0-2.91-.17Z', fill: MARK },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
