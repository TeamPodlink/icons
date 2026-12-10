import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const BLOCK_0 = 'm1000 0h-1000v1000h1000z'
const BLOCK_1 = 'm2000 0h-1000v1000h1000z'
const BLOCK_2 = 'm3000 0h-1000v1000h1000z'
const LETTER_N =
  'm554.7 212.2c-72 .2-144.2 26-165.2 97.9l-7.4-85.1h-113.1v549.4h127.3v-338.4c0-58.7 49.5-109.8 110.8-110.2 63.1-.7 110.7 45.9 110.7 115.6v333.1h129.1v-331.3c-1.8-130.9-46.5-231.4-192.2-231z'
const LETTER_R =
  'm2666.7 225.2c-131.2-36.6-198.6 32.1-212.9 85l-7.5-85.2h-112.9v549h127.3v-331.2c0-80.4 71.4-122.2 127.5-116.2 45.1 4.9 62.6 18.5 78.5 27.2z'
const LETTER_P =
  'm1527.7 211.9c-75.1 0-140.3 47.5-155.8 98.3l-7.6-85.3h-112.8v644.6h127.1v-172.5c10 40.8 69.6 81.6 152.6 81.6 180.1 0 248.8-139.6 248.8-280-.1-130.4-71.1-286.8-252.3-286.7zm-4 451.5c-97.8 0-141.6-82-141.6-164 0-82.1 46.8-169.3 141.6-169.3s140.6 86.3 140.6 169.3-43.8 164-140.6 164z'

export default {
  id: 'npr',
  note: 'Official 2025 NPR logo at 75% width with glass edge highlights and elliptical radial-gradient drop shadows.',
  plate: '#fff',
  items: [
    {
      kind: 'layer',
      id: 'shadows',
      shapes: [
        {
          rect: [1.6266271, 18.6585306, 12.3783036, 3.6083805],
          variant: 'glass',
          fill: fitPaint('shadow0', 'npr-shadow-0'),
        },
        {
          rect: [8.9417047, 18.6833639, 12.9038064, 3.5016479],
          variant: 'glass',
          fill: fitPaint('shadow1', 'npr-shadow-1'),
        },
        {
          rect: [15.468128, 19.0010218, 15.1875, 3.2292311],
          variant: 'glass',
          fill: fitPaint('shadow2', 'npr-shadow-2'),
        },
        {
          rect: [2.6438074, 10.1030425, 3.9385844, 13.3368809],
          variant: 'glass',
          fill: fitPaint('shadow3', 'npr-shadow-3'),
        },
        {
          rect: [25.2132849, 10.1338921, 4.1704392, 13.4975289],
          variant: 'glass',
          fill: fitPaint('shadow4', 'npr-shadow-4'),
        },
      ],
    },
    {
      kind: 'layer',
      id: 'logo',
      transform: { translate: [4, 12], scale: 0.008 },
      shapes: [
        { d: BLOCK_0, fill: { glass: fitPaint('block0', 'npr-block-0'), flat: '#d62021' } },
        { d: BLOCK_2, fill: { glass: fitPaint('block2', 'npr-block-2'), flat: '#237bbd' } },
        { d: LETTER_N, fill: { glass: '#f4e3e4', flat: '#fff' } },
        { d: LETTER_R, fill: { glass: '#e3ebf2', flat: '#fff' } },
        { d: BLOCK_1, fill: { glass: fitPaint('block1', 'npr-block-1'), flat: '' } },
        { d: LETTER_P, fill: { glass: '#dfdfdf', flat: '#fff' } },
      ],
    },
  ],
} satisfies Scene
