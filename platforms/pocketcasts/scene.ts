import { verticalGradient, type Scene } from '../../pipeline/scene/types.ts'

const RAMP = verticalGradient(
  4.625,
  27.332,
  [
    [0, '#EBEBEB'],
    [1, '#fff'],
  ],
  'pocketcasts-brand-glyph-ramp',
)

export default {
  id: 'pocketcasts',
  note: 'Geometry, red plate, and built-in glyph ramp from the Pocket Casts iPhone 8.26 AppIcon stack.',
  plate: '#F43E37',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      // Concentric 270° arcs in canvas coordinates. Use the default butt caps.
      shapes: [
        {
          d: 'M25.91 15.98A9.93 9.93 0 1 0 15.98 25.91',
          fill: 'none',
          stroke: { paint: RAMP, width: 2.84 },
        },
        {
          d: 'M21.55 15.98A5.57 5.57 0 1 0 15.98 21.55',
          fill: 'none',
          stroke: { paint: RAMP, width: 2.48 },
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
