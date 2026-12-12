import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'podbean',
  note: 'The flat glow and glass mark use the same signal arcs.',
  plate: {
    glass: fitPaint('plate'),
    flat: {
      kind: 'linear',
      x1: 16,
      y1: 0,
      x2: 16,
      y2: 32,
      units: 'userSpaceOnUse',
      stops: [
        [0, '#2E2731'],
        [0.046, '#2D2530'],
        [0.157, '#251F27'],
        [0.319, '#1F1A21'],
        [1, '#1D181F'],
      ],
    },
  },
  items: [
    { kind: 'artwork', file: 'glow.svg', idPrefix: 'podbean-glow', variant: 'flat' },
    {
      kind: 'layer',
      id: 'mark',
      transform: [{ translate: [0.1716, 0.1655] }, { scale: 0.98949 }],
      shapes: [
        {
          d: 'M4.089 13.16A14.076 14.076 0 0 1 27.871 13.168',
          variant: 'glass',
          fill: 'none',
          stroke: { paint: fitPaint('outer'), width: 3.153, lineCap: 'round' },
        },
        {
          d: 'M9.121 16.172A8.236 8.236 0 0 1 22.947 16.224',
          variant: 'glass',
          fill: 'none',
          stroke: { paint: fitPaint('inner'), width: 3.169, lineCap: 'round' },
        },
        {
          circle: [16, 22.127, 3.84],
          variant: 'glass',
          fill: fitPaint('dot'),
          stroke: { paint: fitPaint('ring'), width: 2.4 },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
