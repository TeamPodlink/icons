import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

// AntennaPod branding paths in their 72-unit space, at the official precision.
const TOWER =
  'M14.38137 89.733361 31.8269 40.3111C30.7003 39.2204 30 37.692 30 36c0 -3.3137 2.6863 -6 6 -6 3.3137 0 6 2.6863 6 6 0 1.6921 -0.7004 3.2206 -1.8272 4.3113L57.618231 89.733361H52.315835L42.2585 61.2418C40.2539 61.7372 38.1577 62 36.0001 62 33.8424 62 31.746 61.7372 29.7412 61.2417L19.683765 89.733361ZM36.0001 57c-1.5746 0 -3.1088 -0.1733 -4.5845 -0.5019l4.5842 -12.9872 4.5843 12.9873C39.1086 56.8267 37.5746 57 36.0001 57Z'
const WAVES =
  'M23.2964 53.9637C17.6714 49.9787 14 43.4181 14 36 14 23.8497 23.8497 14 36 14c12.1503 0 22 9.8497 22 22 0 7.4181 -3.6715 13.9787 -9.2964 17.9638l1.3759 3.8978C57.2517 53.233 62 45.171 62 36 62 21.6406 50.3594 10 36 10 21.6406 10 10 21.6406 10 36c0 9.171 4.7483 17.233 11.9205 21.8616zm23.2985 -5.974C49.9099 45.0582 52 40.7732 52 36 52 27.1634 44.8366 20 36 20c-8.8366 0 -16 7.1634 -16 16 0 4.7732 2.0901 9.0582 5.4051 11.9897l1.4778 -4.1869C25.0857 41.7048 24 38.9792 24 36c0 -6.6274 5.3726 -12 12 -12 6.6274 0 12 5.3726 12 12 0 2.9792 -1.0857 5.7049 -2.883 7.8029z'
const FIT = { matrix: [0.47058, 0, 0, 0.47058, -0.94105, -0.94103] } as const

export default {
  id: 'antennapod',
  note: 'The flat keeps the official branding shadow (shadow.svg); the glass variant replaces it with the Liquid Glass group shadow.',
  plate: {
    glass: fitPaint('plate'),
    flat: {
      kind: 'linear',
      x1: 16,
      y1: 0,
      x2: 16,
      y2: 32,
      units: 'userSpaceOnUse',
      stops: [
        [0, '#0AB2F9'],
        [1, '#2C66F4'],
      ],
    },
  },
  items: [
    { kind: 'artwork', file: 'shadow.svg', idPrefix: 'antennapod', variant: 'flat' },
    {
      kind: 'layer',
      id: 'mark',
      transform: FIT,
      shapes: [
        { d: TOWER, fill: '#fff', fillRule: 'evenodd' },
        {
          d: WAVES,
          fill: {
            glass: fitPaint('waves'),
            flat: {
              kind: 'linear',
              x1: 50.079498,
              y1: 10.205615,
              x2: 50.079498,
              y2: 57.861599,
              units: 'userSpaceOnUse',
              stops: [
                [0, '#D2EEFC'],
                [1, '#9AC9FF'],
              ],
            },
          },
          fillRule: 'evenodd',
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
