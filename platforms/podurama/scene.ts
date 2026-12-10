import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const STROKE = { paint: '#fff', width: 1.801, lineCap: 'round' } as const

export default {
  id: 'podurama',
  note: 'The earlier artwork (larger glyph, diagonal plate) kept on purpose. The plate cannot be an Icon Composer fill (fills run top to bottom), so the bundle keeps it as a non-glass layer under the glass glyph group.',
  plate: fitPaint('plate'),
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        { circle: [16, 14.625, 2.589], fill: '#fff' },
        { circle: [13.244, 19.398, 2.251], fill: '#fff' },
        { circle: [9.867, 25.247, 1.576], fill: '#fff' },
        { d: 'm11.146 26.169 3.924-5.454-3.88-2.24-2.76 6.126 2.716 1.568Z', fill: '#fff' },
        { d: 'M10.525 7.61A8.854 8.854 0 0 1 16 5.728c4.908 0 8.888 3.98 8.888 8.897 0 4.773-3.764 8.663-8.492 8.87', fill: 'none', stroke: STROKE },
        { d: 'M12.74 10.456A5.274 5.274 0 0 1 16 9.33a5.29 5.29 0 0 1 5.286 5.295 5.297 5.297 0 0 1-3.089 4.809', fill: 'none', stroke: STROKE },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
