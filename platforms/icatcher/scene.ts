import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const OUTER_WAVE_GLASS =
  'M3.687500 4.902344 A18.806232 18.806232 0 0 1 27.518572 28.000000 L23.257420 28.000000 A14.883522 14.883522 0 0 0 3.687500 9.343515Z'
const OUTER_WAVE_FLAT =
  'M9.438 4c10.39 0 18.812 8.423 18.812 18.812 0 1.799-.253 3.54-.724 5.188L23.248 28C23.756 26.499 24.031 24.891 24.031 23.219c0-8.232-6.674-14.906-14.906-14.906-1.919 0-3.753.363-5.438 1.023l0-4.44C5.5 4.314 7.432 4 9.438 4'

const INNER_WAVE_GLASS =
  'M3.687500 12.400169 A11.637598 11.637598 0 0 1 19.284702 28.000000 L15.093760 28.000000 A8.159230 8.159230 0 0 0 3.687500 16.548786Z'
const INNER_WAVE_FLAT =
  'M8.844 11.188c6.438 0 11.656 5.219 11.656 11.656 0 1.851-.432 3.602-1.2 5.156L15.086 28C16.13 26.629 16.75 24.918 16.75 23.062c0-4.505-3.652-8.156-8.156-8.156-1.842 0-3.541.611-4.906 1.64L3.688 12.387C5.242 11.619 6.992 11.188 8.844 11.188'

const RING =
  'M8.906 17.438c3.055 0 5.531 2.476 5.531 5.531s-2.476 5.531-5.531 5.531-5.531-2.476-5.531-5.531 2.476-5.531 5.531-5.531m0 1.125c-2.433 0-4.406 1.973-4.406 4.406s1.973 4.406 4.406 4.406 4.406-1.973 4.406-4.406-1.973-4.406-4.406-4.406'
const PLAY =
  'M11.395 22.462c.469.262.469.938 0 1.2l-3.81 2.13C7.127 26.049 6.562 25.717 6.562 25.192L6.562 20.933c0-.525.565-.856 1.023-.6z'

export default {
  id: 'icatcher',
  note: 'iCatcher waves and play ring (glass uses translucent wave ramp and refit arc geometry/transforms).',
  plate: {
    kind: 'linear',
    id: 'icatcher-background',
    x1: 16,
    y1: 0,
    x2: 16,
    y2: 32,
    units: 'userSpaceOnUse',
    stops: [
      [0, '#0058b2'],
      [1, '#0058b3'],
    ],
  },
  items: [
    {
      kind: 'layer',
      id: 'waves',
      shapes: [
        {
          d: OUTER_WAVE_GLASS,
          flatD: OUTER_WAVE_FLAT,
          fill: { glass: fitPaint('waves', 'icatcher-glass-waves'), flat: '#fff' },
        },
        {
          d: INNER_WAVE_GLASS,
          flatD: INNER_WAVE_FLAT,
          fill: { glass: fitPaint('waves', 'icatcher-glass-waves'), flat: '#fff' },
        },
      ],
      effects: { translucentEdge: true },
    },
    {
      kind: 'group',
      variant: 'flat',
      shapes: [
        { d: RING, fill: '#fff' },
        { d: PLAY, fill: '#fff' },
      ],
    },
    {
      kind: 'group',
      variant: 'glass',
      shapes: [
        {
          d: RING,
          fill: '#fff',
          transform: { matrix: [1.00048, 0, 0, 1.00092, -0.00401, -0.02563] },
        },
        {
          d: PLAY,
          fill: '#fff',
          transform: { matrix: [1.00832, 0, 0, 1.0035, -0.06059, -0.08606] },
        },
      ],
    },
  ],
} satisfies Scene
