import type { Scene } from '../../pipeline/scene/types.ts'

const GLYPH =
  "M17.923 6.5H9.861l10.19 19h8.064l-10.191-19ZM9.534 25.505a5.643 5.643 0 1 0 0-11.285 5.643 5.643 0 0 0 0 11.285Z"

export default {
  id: "audacy",
  plate: '#FE5000',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [-0.1585, -0.148], scale: 1.00906 },
      shapes: [
        {
          d: GLYPH,
          fill: '#fff',
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
