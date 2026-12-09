import type { Scene } from '../../pipeline/scene/types.ts'

const GLYPH =
  "M495.45 157H528.75C587.380399 372.898722 673.976664 484.432088 820.95 568L669.45 867H661.35C556.889177 737.29402 536.917502 611.770385 524.25 529H499.95C487.282498 611.770385 467.310823 737.29402 362.85 867H354.75L203.25 568C350.223336 484.432088 436.819601 372.898722 495.45 157Z"

export default {
  id: "radiothmanyah",
  plate: '#ef4632',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [0, -0.003125], scale: 0.03125 },
      shapes: [
        {
          d: GLYPH,
          fill: '#fff',
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
