import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const RED_MARK =
  'M27.7062 10.1323a3.0708 3.0478 0 0 0 -2.1609 -2.1581C23.6402 7.4623 15.998 7.4623 15.998 7.4623s-7.6422 0 -9.5483 0.5109a3.0718 3.0488 0 0 0 -2.1588 2.1581C3.7793 12.0366 3.7793 16.008 3.7793 16.008s0 3.9715 0.5116 5.8757a3.0708 3.0478 0 0 0 2.1599 2.1581c1.9051 0.5109 9.5472 0.5109 9.5472 0.5109s7.6422 0 9.5483 -0.5099a3.0708 3.0478 0 0 0 2.1599 -2.1591c0.5106 -1.9042 0.5106 -5.8757 0.5106 -5.8757s0 -3.9715 -0.5106 -5.8757Z'
const PLAY = 'M13.6448 19.6115v-7.2185L19.8862 16.0018l-6.2414 3.6098Z'

export default {
  id: 'youtube',
  note: 'The red plate and play cutout fitted to the App Store geometry.',
  plate: '#fff',
  items: [
    {
      kind: 'layer',
      id: 'redMark',
      shapes: [
        {
          d: RED_MARK,
          cutouts: [
            {
              d: PLAY,
              fill: '#fff',
            },
          ],
          fill: { glass: fitPaint('red', 'youtube-plate-glass'), flat: '#FF0033' },
        },
      ],
      effects: {
        shadow: true,
        rim: {
          insideShade: 'redMark.rim.insideShade',
          edgeLight: 'redMark.rim.edgeLight',
        },
      },
    },
  ],
} satisfies Scene
