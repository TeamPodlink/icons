import type { Scene } from '../../pipeline/scene/types.ts'

export default {
  id: "playerfm",
  plate: {
    kind: 'linear',
    x1: 16,
    y1: 0,
    x2: 16,
    y2: 32,
    units: 'userSpaceOnUse',
    stops: [
      [0, '#E2334D'],
      [1, '#BA0923'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [0.083, -0.0659], scale: 1.00013 },
      shapes: [
        {
          d: 'M24.067 18.176A8.376 8.376 0 1 1 13.811 7.891',
          fill: 'none',
          stroke: { paint: '#fff', width: 4.462, lineCap: 'round' },
        },
        {
          d: 'M17.965 11.133A6.112 6.112 0 0 1 20.752 13.961M18.494 7.902A9.325 9.325 0 0 1 23.976 13.434M19.08 4.757A12.527 12.527 0 0 1 27.165 12.884',
          fill: 'none',
          stroke: { paint: '#fff', width: 1.931, lineCap: 'round' },
        },
      ],
      effects: { shadow: true, fade: true, rim: true, translucentEdge: true },
    },
  ],
} satisfies Scene
