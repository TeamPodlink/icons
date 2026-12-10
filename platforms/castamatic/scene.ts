import type { Scene } from '../../pipeline/scene/types.ts'

// The Castamatic glyph's three pieces (bundle layers), in the 32-unit frame.
const CENTER = "M17.387 20.556c-2.378 1.165-5.197 2.26-7.393 2.26-1.075 0-1.8-.358-2.279-.91-.3-1.582-.453-3.535-.434-5.903V16c.02-2.262.164-4.272.48-5.954.478-.523 1.191-.858 2.233-.858 2.177 0 4.968 1.076 7.334 2.23-1.041-.455-2.062-.78-2.847-.78-2.356 0-2.356 3.98-2.356 5.362 0 1.382 0 5.363 2.356 5.363.8 0 1.844-.339 2.906-.807Z"
const BOTTOM = "M9.993 22.815c-1.075 0-1.799-.358-2.278-.91.755 3.984 2.435 5.615 4.595 5.615h.007c3.712 0 10.713-3.602 13.75-5.843L22.22 17.82c-.092.06-7.565 4.995-12.228 4.995Z"
const TOP = "M7.761 10.045C8.415 6.56 9.803 4.48 12.324 4.48c3.75 0 9.973 3.264 13.748 5.841l-3.85 3.863S14.685 9.187 9.993 9.187c-1.04 0-1.753.336-2.232.858Z"

export default {
  id: 'castamatic',
  note: 'Castamatic Liquid Glass Default stack: brand plate, the centre piece with its two brand ramps, bottom and top pieces; glass material imported from specular-flat / material-flat.',
  plate: {
    kind: 'linear',
    id: 'castamatic-plate',
    x1: 0,
    y1: 3.28125,
    x2: 0,
    y2: 28.71875,
    stops: [
      [0, 'rgb(255,85,92)'],
      [1, 'rgb(231,19,49)'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'center',
      transform: [{ translate: [12.29688, 15.92188] }, { scale: 1.005 }, { translate: [-12.17188, -15.98438] }],
      shapes: [
        {
          id: 'center',
          d: CENTER,
          fill: { kind: 'linear', id: 'castamatic-center-hx', x1: 7.2745, y1: 0, x2: 17.7844, y2: 0, stops: [[0, "#FFFFFF"], [0.125, "#F2F2F2"], [0.25, "#E7E7E7"], [0.375, "#E0E0E0"], [0.5, "#DDDDDD"], [0.625, "#DDDDDD"], [0.75, "#E1E1E1"], [0.875, "#E9E9E9"], [1, "#F5F5F5"]] },
        },
        {
          d: CENTER,
          fill: { kind: 'linear', id: 'castamatic-center-vy', x1: 0, y1: 9.1591, x2: 0, y2: 22.8096, stops: [[0, "#000", 0.2616], [0.125, "#000", 0.151], [0.25, "#000", 0.0706], [0.375, "#000", 0.0204], [0.5, "#000", 0.0004], [0.625, "#000", 0.0106], [0.75, "#000", 0.0511], [0.875, "#000", 0.1217], [1, "#000", 0.2226]] },
        },
      ],
      effects: { shadow: true, fade: true },
    },
    {
      kind: 'layer',
      id: 'bottom',
      transform: { translate: [0.15625, -0.125] },
      shapes: [
        {
          d: BOTTOM,
          fill: { kind: 'linear', id: 'castamatic-bottom-gb', x1: 10.5854, y1: 20.365, x2: 19.8144, y2: 28.5938, stops: [[0, "#FFFFFF"], [1, "#E7E7E7"]] },
        },
      ],
      effects: { shadow: true, fade: true, rim: { backdropRegions: ['center'] } },
    },
    {
      kind: 'layer',
      id: 'top',
      transform: { translate: [0.0625, 0.0625] },
      shapes: [{ d: TOP, fill: '#E6E6E6' }],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: { backdropRegions: ['center'] } },
    },
  ],
} satisfies Scene
