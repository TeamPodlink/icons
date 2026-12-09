import { fitPaint, verticalGradient, type Scene } from '../../pipeline/scene/types.ts'

// The Sodes mark in its 1024-unit drawing space.
const MARK = "M799.638 434.453C799.579 273.413 671.244 142.882 512.941 142.882c-158.339 0-286.699 130.591-286.699 291.682c0 126.96 79.7389 234.956 191.037 275.027L355.717 886.858c245.587 0 444.675-202.548 444.675-452.404H799.638z"

export default {
  id: 'sodes',
  note: 'Sodes Liquid Glass Default stack: brand plate gradient, mark with its brand ramp (flat) and a glass-fitted ramp; glass material imported from specular-flat / material-flat.',
  plate: verticalGradient(
    3.28125,
    28.71875,
    [
      [0, 'rgb(227,36,251)'],
      [1, 'rgb(144,3,207)'],
    ],
    'sodes-plate',
  ),
  items: [
    {
      kind: 'layer',
      id: 'mark',
      transform: { translate: [0.625015, 0.625015], scale: 0.02999875 },
      shapes: [
        {
          d: MARK,
          fill: {
            glass: fitPaint('mark', 'sodes-mark-glass'),
            flat: verticalGradient(88.54, 936.5, [[0, "rgb(255,244,255)"], [1, "rgb(250,243,253)"]], 'sodes-mark'),
          },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
