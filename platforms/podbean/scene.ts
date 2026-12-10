import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const OUTER =
  'M26.533 14.007A12.447 12.447 0 0 0 15.98 8.2a12.43 12.43 0 0 0-10.553 5.807 1.582 1.582 0 0 1-2.18.486 1.582 1.582 0 0 1-.487-2.18 15.578 15.578 0 0 1 13.22-7.26c5.393 0 10.333 2.72 13.22 7.267a1.583 1.583 0 0 1-.487 2.18c-.793.5-1.746.193-2.18-.487v-.006Z'
const INNER =
  'M22.94 17.807c-.52 0-1.033-.26-1.333-.727a6.615 6.615 0 0 0-5.594-3.053 6.615 6.615 0 0 0-5.593 3.053 1.583 1.583 0 0 1-2.66-1.713 9.763 9.763 0 0 1 8.26-4.507 9.78 9.78 0 0 1 8.26 4.507 1.583 1.583 0 0 1-1.327 2.44h-.013Z'
const RING = 'M16 27.167a5.04 5.04 0 1 0 0-10.08 5.04 5.04 0 0 0 0 10.08Z'
const DOT = 'M16 24.767a2.64 2.64 0 1 0 0-5.28 2.64 2.64 0 0 0 0 5.28Z'

export default {
  id: 'podbean',
  note: 'The flat keeps the drawn plate ramp and the stroked glow (glow.svg); the glass variant takes the Liquid Glass plate and group shadow.',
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
        { d: OUTER, fill: { glass: fitPaint('outer'), flat: '#77A637' } },
        { d: INNER, fill: { glass: fitPaint('inner'), flat: '#81B43A' } },
        { d: RING, fill: { glass: fitPaint('ring'), flat: '#8EC63F' } },
        { d: DOT, fill: { glass: fitPaint('dot'), flat: '#F4F4F4' } },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
