import type { Scene } from '../../pipeline/scene/types.ts'

const GLYPH =
  'M16 5.333c-5.867 0-10.667 4.8-10.667 10.667 0 4.067 2.267 7.6 5.667 9.4V16c0-2.4 1.733-4.467 4-4.867v1.734c-1.333.4-2.333 1.666-2.333 3.2A3.3 3.3 0 0 0 16 19.4c1.467 0 2.733-1 3.2-2.333h1.733c-.466 2.266-2.466 4-4.866 4-1.267 0-2.467-.467-3.334-1.267v6.4c1.067.333 2.2.533 3.334.533 2.2 0 4.266-.666 6-1.866v1.8h4.666V16C26.667 10.133 21.867 5.333 16 5.333ZM16 18c-1.133 0-2-.867-2-2s.867-2 2-2 2 .867 2 2-.867 2-2 2Zm3.333-2A3.301 3.301 0 0 0 16 12.667V11c2.733 0 5 2.267 5 5h-1.667Zm3 0c0-3.467-2.866-6.333-6.333-6.333V8c4.4 0 8 3.6 8 8h-1.667Z'

export default {
  id: 'podcastaddict',
  note: 'The flat keeps the brand long shadow; the glass variant replaces it with the Liquid Glass group shadow.',
  plate: '#F4842D',
  items: [
    {
      kind: 'group',
      variant: 'flat',
      shapes: [
        {
          d: 'M32 17.53724L23.17776 8.715A10.21611 10.21611 0 1 0 8.73 23.16276L17.56724 32H32Z',
          fill: {
            id: 'podcastaddict-long-shadow',
            kind: 'linear',
            x1: 8.508,
            y1: 8.498,
            x2: 32.003,
            y2: 31.993,
            units: 'userSpaceOnUse',
            stops: [
              [0, '#DB3721'],
              [1, '#F5802C'],
            ],
          },
        },
      ],
    },
    {
      kind: 'layer',
      id: 'glyph',
      transform: { translate: [0.6302, 0.6152], scale: 0.95773 },
      shapes: [{ d: GLYPH, fill: '#fff' }],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
