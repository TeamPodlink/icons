import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'facebook',
  note: 'The "f" runs past the bottom edge, as in the shipped icon.',
  plate: '#0766ff',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [0.0266837, 0.0178205], scale: 0.9982102 },
      shapes: [
        {
          d: 'M22.267 20.889 23.165 16h-5.226v-1.729c0-2.584 1.014-3.578 3.637-3.578.815 0 1.471.02 1.848.06V6.321c-.716-.199-2.465-.398-3.478-.398-5.347 0-7.811 2.524-7.811 7.97V16H8.836v4.889h3.299V33h5.804V20.889z',
          fill: { glass: fitPaint('glyph'), flat: '#fff' },
        },
      ],
      effects: { translucentEdge: true, shadow: true, rim: true },
    },
  ],
} satisfies Scene
