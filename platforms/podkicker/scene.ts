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
      shapes: [
        { d: 'M19.329 4.068a.938.938 0 1 0-.572 1.785 11.35 11.35 0 0 1 7.36 7.394.938.938 0 0 0 1.788-.565 13.225 13.225 0 0 0-8.576-8.614Z', fill: { glass: fitPaint('mark'), flat: fitPaint('flat') } },
        { d: 'M14.44 10.225a2.25 2.25 0 1 0-1.174-4.344 10.482 10.482 0 1 0 12.853 12.853 2.25 2.25 0 0 0-4.345-1.174 5.982 5.982 0 1 1-7.335-7.335Z', fill: { glass: fitPaint('mark'), flat: fitPaint('flat') } },
        { d: 'M17.593 7.708a.937.937 0 0 1 1.208-.546 10.018 10.018 0 0 1 5.924 6.082.938.938 0 0 1-1.771.616 8.142 8.142 0 0 0-4.815-4.944.937.937 0 0 1-.546-1.208Z', fill: { glass: fitPaint('mark'), flat: fitPaint('flat') } },
        { d: 'M18.27 10.354a.938.938 0 0 0-.76 1.713 4.682 4.682 0 0 1 2.397 2.422.938.938 0 1 0 1.722-.744 6.557 6.557 0 0 0-3.359-3.391Z', fill: { glass: fitPaint('mark'), flat: fitPaint('flat') } },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
