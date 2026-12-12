import type { Scene } from '../../pipeline/scene/types.ts'

const CAPSULE = 'M11.498 11.995a4.502 4.502 0 0 1 9.004 0v4.635a4.502 4.502 0 0 1 -9.004 0Z'
const CRADLE = 'M7.565 15.565C7.577 22.332 12.377 25.028 15.931 25.064S24.42 22.425 24.438 15.606'

export default {
  id: "podcastapp",
  note: 'The capsule and cradle share a stroke in both styles.',
  plate: '#354FEE',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: (['glass', 'flat'] as const).flatMap((variant) => {
        const paint = variant === 'glass' ? '#fbfbfd' : '#fff'
        return [
          { circle: [15, 10.875, 1] as const, variant, fill: paint },
          {
            d: CAPSULE + CRADLE,
            variant,
            fill: 'none',
            stroke: { paint, width: 1.375, lineCap: 'round' as const },
          },
        ]
      }),
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
