import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'podkicker',
  note: 'One glass layer over the black plate. The bundle lifts the gradient foot (#FFB84B → #FFC860) so 0.4 translucency stays amber; the flat keeps #FFB84B.',
  plate: '#000',
  items: [
    {
      kind: 'layer',
      id: 'mark',
      transform: { translate: [-0.2007, -0.3908], scale: 1.0195 },
      shapes: (['glass', 'flat'] as const).flatMap((variant) => {
        const paint = fitPaint(variant === 'flat' ? 'flat' : 'mark')
        return [
          {
            d: 'M23.947 18.146A8.232 8.232 0 1 1 13.871 8.048',
            variant,
            fill: 'none',
            stroke: { paint, width: 4.5, lineCap: 'round' as const },
          },
          {
            d: 'M19.005 4.949A12.288 12.288 0 0 1 27.003 12.938M18.47 8.039A9.081 9.081 0 0 1 23.83 13.525M17.929 11.228A5.621 5.621 0 0 1 20.773 14.128',
            variant,
            fill: 'none',
            stroke: { paint, width: 1.875, lineCap: 'round' as const },
          },
        ]
      }),
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
