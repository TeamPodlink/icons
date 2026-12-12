import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

// Vector trace of the Google Play artwork (2026-10-16).
const ARCS =
  'M19.43 6.53A10.02 10.02 0 0 1 15.6 25.81M15.6 9.45a6.33 6.33 0 0 1 0 12.67M15.6 12.95A2.84 2.84 0 0 1 17.53 17.86'

export default {
  id: 'sonnet',
  note: 'Two glass layers in one group over the white plate: the yellow disc (whole, under the arcs) and the blue arcs. Translucency fades the group toward the plate, so the glass arcs carry a fitted ramp rather than a fade over the disc.',
  plate: '#fff',
  items: [
    {
      kind: 'layer',
      id: 'disc',
      shapes: [{ id: 'disc', circle: [16, 16, 13.86], fill: '#ffce00' }],
      effects: { shadow: true, fade: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'arcs',
      // White under the flat strokes keeps the yellow disc out of their antialiased edges.
      shapes: (
        [
          { variant: 'glass', paint: fitPaint('arcs') },
          { variant: 'flat', paint: '#fff' },
          { variant: 'flat', paint: '#004a93' },
        ] as const
      ).map(({ variant, paint }) => ({
        variant,
        d: ARCS,
        fill: 'none',
        stroke: {
          paint,
          width: 1.4,
          lineCap: 'round' as const,
        },
      })),
      effects: { shadow: true, rim: { backdropRegions: ['disc'] } },
    },
  ],
} satisfies Scene
