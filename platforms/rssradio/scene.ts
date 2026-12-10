import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const ARC_1 = 'M12.0407 17.2484A6.4062 6.4062 0 0 1 19.928 17.2484'
const ARC_2 = 'M9.0441 14.2518A10.625 10.625 0 0 1 22.9246 14.2518'
const ARC_3 = 'M6.0774 11.285A14.8125 14.8125 0 0 1 25.8914 11.285'

const GLASS_FIT = { translate: [0.029269, 0.028988], scale: 0.9982 } as const

export default {
  id: 'rssradio',
  note: 'RSSRadio dot and three concentric round-cap arcs with Default glass registration, drop shadow, and specular rim.',
  plate: {
    kind: 'linear',
    id: 'rssradio-plate',
    x1: 16,
    y1: 0,
    x2: 16,
    y2: 32,
    units: 'userSpaceOnUse',
    stops: [
      [0.1064, '#FE8702'],
      [0.8997, '#FF4830'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        {
          d: ARC_1,
          variant: 'glass',
          transform: GLASS_FIT,
          fill: 'none',
          stroke: {
            paint: fitPaint('glassWhite', 'rssradio-glass-white'),
            width: 1.5625,
            lineCap: 'round',
          },
        },
        {
          d: ARC_2,
          variant: 'glass',
          transform: GLASS_FIT,
          fill: 'none',
          stroke: {
            paint: fitPaint('glassWhite', 'rssradio-glass-white'),
            width: 1.5625,
            lineCap: 'round',
          },
        },
        {
          d: ARC_3,
          variant: 'glass',
          transform: GLASS_FIT,
          fill: 'none',
          stroke: {
            paint: fitPaint('glassWhite', 'rssradio-glass-white'),
            width: 1.5625,
            lineCap: 'round',
          },
        },
        {
          circle: [16.0024, 22.3149, 2.950987],
          variant: 'glass',
          transform: GLASS_FIT,
          fill: fitPaint('glassWhite', 'rssradio-glass-white'),
        },
        {
          d: ARC_1,
          variant: 'flat',
          fill: 'none',
          stroke: { paint: '#fff', width: 1.5625, lineCap: 'round' },
        },
        {
          d: ARC_2,
          variant: 'flat',
          fill: 'none',
          stroke: { paint: '#fff', width: 1.5625, lineCap: 'round' },
        },
        {
          d: ARC_3,
          variant: 'flat',
          fill: 'none',
          stroke: { paint: '#fff', width: 1.5625, lineCap: 'round' },
        },
        {
          circle: [15.9844, 22.2969, 2.9688],
          variant: 'flat',
          fill: '#fff',
        },
      ],
      effects: { shadow: true, rim: true, translucentEdge: true },
    },
  ],
} satisfies Scene
