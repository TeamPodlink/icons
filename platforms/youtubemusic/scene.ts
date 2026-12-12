import { type Scene } from '../../pipeline/scene/types.ts'

const RED_MARK = 'M16 27c6.08 0 11-4.92 11-11S22.08 5 16 5 5 9.92 5 16s4.92 11 11 11Z'
const RING =
  'M16 9.752A6.248 6.248 0 0 1 22.248 16 6.248 6.248 0 0 1 16 22.248 6.248 6.248 0 0 1 9.752 16 6.248 6.248 0 0 1 16 9.752Zm0 -0.603A6.851 6.851 0 0 0 9.149 16 6.851 6.851 0 0 0 16 22.851 6.851 6.851 0 0 0 22.851 16 6.851 6.851 0 0 0 16 9.149Z'
const PLAY = 'M13.88 19.25 19.5 16l-5.62-3.25v6.5Z'

export default {
  id: 'youtubemusic',
  note: 'The Default red disc casts its shadow through the ring and play cutouts.',
  plate: '#fff',
  items: [
    {
      kind: 'layer',
      id: 'redMark',
      // The original glyph registration followed by the Default disc correction.
      transform: { translate: [-1.8174275, -1.8174275], scale: 1.113577 },
      shapes: [
        {
          variant: 'glass',
          d: RED_MARK,
          cutouts: [
            {
              d: RING,
              fill: '#fff',
            },
            {
              d: PLAY,
              fill: '#fff',
            },
          ],
          fill: '#FF0033',
        },
        { variant: 'flat', circle: [16, 16, 11], fill: '#FF0033' },
        { variant: 'flat', circle: [16, 16, 6.55], fill: 'none', stroke: { paint: '#fff', width: 0.603 } },
        { variant: 'flat', d: PLAY, fill: '#fff' },
      ],
      effects: {
        fade: true,
        shadow: true,
        rim: {
          insideShade: 'redMark.rim.insideShade',
          edgeLight: 'redMark.rim.edgeLight',
        },
      },
    },
  ],
} satisfies Scene
