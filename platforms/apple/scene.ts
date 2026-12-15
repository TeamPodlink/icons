import { fitPaint, verticalGradient, type Scene } from '../../pipeline/scene/types.ts'

// Artwork paths in Apple Podcasts' 1024-unit coordinate space (scaled by 1/32).
const PERSON_HEAD =
  'M422 458c0-49.7056 40.2944-90 90-90s90 40.2944 90 90s-40.2944 90-90 90S422 507.706 422 458z'
const PERSON_BODY =
  'M512 572c-71.2463 0-97.1588 54.2574-95.9604 93.0636c1.99915 64.7399 15.555 153.806 29.4045 202.312C455.904 904.011 476.987 922 512 922s56.0956-17.9886 66.5559-54.6243c13.8495-48.5064 27.4054-137.572 29.4045-202.312C609.159 626.257 583.246 572 512 572z'

const CANVAS_1024 = { scale: 0.03125 } as const

export default {
  id: 'apple',
  note: 'Apple Podcasts Liquid Glass Default stack (VectorMaterial.json + refract.py).',
  plate: verticalGradient(
    3.28125,
    28.71875,
    [
      [0, 'rgb(147,58,194)'],
      [1, 'rgb(122,47,162)'],
    ],
    'apple-plate',
  ),
  items: [
    {
      kind: 'layer',
      id: 'ring1',
      transform: CANVAS_1024,
      shapes: [
        {
          circle: [512, 474, 372],
          fill: {
            glass: fitPaint('ring1', 'apple-ring1'),
            flat: verticalGradient(
              105,
              919,
              [
                [0, 'rgb(190,101,237)'],
                [1, 'rgb(165,91,205)'],
              ],
              'apple-ring1-flat',
            ),
          },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'ring2',
      transform: CANVAS_1024,
      shapes: [
        {
          circle: [512, 466, 232],
          fill: {
            glass: fitPaint('ring2', 'apple-ring2'),
            flat: '#e28fff',
          },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
    {
      // Backdrop as bent by the person's body (refract.py). Kept in flat under
      // the full body mask (maintainer exception, pipeline/README.md).
      kind: 'group',
      id: 'apple-refraction',
      flatId: null,
      transform: CANVAS_1024,
      mask: {
        glass: {
          id: 'apple-refraction-band',
          bounds: [0, 0, 1024, 1024],
          maskType: 'luminance',
          shape: { derived: 'refraction.band', fill: '#fff', fillRule: 'evenodd' },
        },
        flat: {
          id: 'apple-person-body',
          bounds: [0, 0, 1024, 1024],
          maskType: 'alpha',
          shape: { d: PERSON_BODY },
        },
      },
      shapes: [
        { rect: [410, 566, 204, 362], fill: { glass: fitPaint('refractionOuter', 'apple-refraction-outer'), flat: '#954ac0' } },
        { derived: 'refraction.plate', fill: { glass: fitPaint('refractionPlate', 'apple-refraction-plate'), flat: '#782e9e' } },
        { derived: 'refraction.inner', fill: { glass: fitPaint('refractionInner', 'apple-refraction-inner'), flat: '#c272ed' } },
        { derived: 'refraction.outerLight', fill: fitPaint('refractionOuterLight'), variant: 'glass' },
        { derived: 'refraction.innerLight', fill: fitPaint('refractionInnerLight'), variant: 'glass' },
      ],
    },
    {
      kind: 'layer',
      id: 'person',
      transform: CANVAS_1024,
      shapes: [
        {
          d: PERSON_HEAD + PERSON_BODY,
          fillRule: 'evenodd',
          fill: {
            glass: fitPaint('person', 'apple-person'),
            flat: fitPaint('personFlat', 'apple-person-flat'),
          },
        },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
