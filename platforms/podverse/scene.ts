import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const CUP =
  'M12.2 25.47c-3.41-.08-4.94-5.4-2.04-7.24zm-1.53-7.62a1 1 0 01.49-.42 1.3 1.3 0 011.5.93l1.65 5.88c.28 1.03-.77 1.16-1.47 1.3z'

const PAINT = { glass: fitPaint('glyph', 'podverse-glyph'), flat: '#0D7AB3' }

export default {
  id: 'podverse',
  plate: '#000',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        ...(['glass', 'flat'] as const).map((variant) => ({
          variant,
          d: 'M9.673 21.85A8.651 8.651 0 1 1 22.327 21.85',
          fill: 'none',
          stroke: { paint: PAINT[variant], width: 1.766 },
        })),
        { d: CUP, fill: PAINT },
        { d: CUP, fill: PAINT, transform: { matrix: [-1, 0, 0, 1, 31.9797, 0] } },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
