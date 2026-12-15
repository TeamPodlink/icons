import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const PLATE = [0, 0, 32, 32] as const
const washes = (prefix: 'glass' | 'flat', indices: number[]) =>
  indices.map((i) => ({
    rect: PLATE,
    fill: fitPaint(`${prefix}${i}`),
    variant: prefix,
  }))

// Fit two cubic curves per quadrant to the midpoint of the original frame edges.
// The frame and lens share a 90-unit stroke. Keep the flash solid.
const FRAME =
  'M499 45c-220 1-308-4-384 72s-70 164-70 384-4 308 72 384 164 70 384 70 308 4 384-72 70-164 70-384 4-308-72-384-164-70-384-70Z'
const GLYPH = { glass: fitPaint('glyph', 'instagram-glyph'), flat: '#fff' }

function outlines(variant: 'glass' | 'flat') {
  const stroke = { paint: GLYPH[variant], width: 90 }
  return [
    { variant, d: FRAME, fill: 'none', stroke },
    { variant, circle: [500, 500, 211.7] as const, fill: 'none', stroke },
  ]
}

export default {
  id: 'instagram',
  note: 'Plate gradients fitted to the decanted artwork. The glyph sits in a 1000-unit space.',
  // The first glass wash is composited over #ff00c3 in the plate stops.
  plate: { glass: fitPaint('glass0'), flat: fitPaint('flat0') },
  items: [
    {
      kind: 'layer',
      id: 'plateWash',
      // Glass wash 2 fell entirely outside the canvas.
      shapes: [...washes('glass', [1, 3, 4, 5, 6, 7, 8]), ...washes('flat', [1, 2, 3, 4, 5, 6, 7, 8])],
    },
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [4.125, 4.125], scale: 0.02375 },
      localEffects: true,
      shapes: [
        ...outlines('glass'),
        ...outlines('flat'),
        { circle: [766.4, 232.7, 60], fill: GLYPH },
      ],
      effects: { shadow: true, fade: true },
    },
  ],
} satisfies Scene
