import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const HEADPHONES =
  'M9.027 22.4524A9.5344 9.5344 0 1 1 22.973 22.4524L21.6817 21.2483A7.7688 7.7688 0 1 0 10.3183 21.2483ZM12.2032 25.4656A3.2903 3.8806 -16.65 0 1 10.1608 18.232ZM10.6693 17.845A1.0606 1.0606 0 0 1 11.1638 17.4283A1.3109 1.3109 0 0 1 12.6641 18.3636L14.3092 24.2366A.93 .93 0 0 1 13.5855 25.3974L12.8425 25.5425Z'
const RIGHT_CUP =
  'M12.2032 25.4656A3.2903 3.8806 -16.65 0 1 10.1608 18.232ZM10.6693 17.845A1.0606 1.0606 0 0 1 11.1638 17.4283A1.3109 1.3109 0 0 1 12.6641 18.3636L14.3092 24.2366A.93 .93 0 0 1 13.5855 25.3974L12.8425 25.5425Z'

export default {
  id: 'podverse',
  plate: '#000',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        { d: HEADPHONES, fill: { glass: fitPaint('glyph'), flat: '#0D7AB3' } },
        {
          d: RIGHT_CUP,
          fill: { glass: fitPaint('glyph'), flat: '#0D7AB3' },
          transform: { matrix: [-1, 0, 0, 1, 31.9797, 0] },
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
