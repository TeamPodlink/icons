import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const GLYPH =
  'M23.9685 24.9682L18.0017 24.9682L18.0017 22.9688L16.0031 22.9688L16.0031 20.9688L13.9998 20.9688L13.9998 24.9683L8.0344 24.9683L8.0344 7.0312L13.9999 7.0312L13.9999 11.0304L16.0028 11.0304L16.0028 9.0311L18.0013 9.0311L18.0013 7.0312L23.9686 7.0312L23.9686 13L21.9685 13L21.9685 15L19.9684 15L19.9684 16.9904L21.9686 16.9904L21.9686 18.99L23.9685 18.99Z'

export default {
  id: 'kick',
  plate: '#000',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        {
          d: GLYPH,
          fill: { glass: fitPaint('glyph', 'kick-unmasked__b'), flat: '#53fc18' },
          fillRule: 'evenodd',
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
