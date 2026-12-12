import { type Scene } from '../../pipeline/scene/types.ts'

const GLYPH =
  'M33.91 18.485V28.473M43.863 8.512V37.023M4.059 19.911V25.625M14.008 11.36V35.597M23.961 4.235V41.297M53.812 21.336V25.625'

export default {
  id: 'podhome',
  note: 'Official house glyph with the Default translucency fade.',
  plate: '#000',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [3.636886, 5.895253], scale: 0.443644 },
      shapes: [
        {
          d: GLYPH,
          fill: 'none',
          stroke: { paint: '#fff', width: 5.687, lineCap: 'round' },
        },
      ],
      effects: { fade: true },
    },
  ],
} satisfies Scene
