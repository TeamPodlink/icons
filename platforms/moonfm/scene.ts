import { fitPaint, verticalGradient, type Scene } from '../../pipeline/scene/types.ts'

// The two triangles of the Moon FM mark (bundle layers), in the 32-unit frame.
const PINK = "M23.116 24.803H8.919c-1.835 0-2.744-2.025-1.438-3.197l7.14-6.41 7.035-6.502c1.288-1.19 3.51-.36 3.51 1.31v12.934c0 1.03-.916 1.865-2.05 1.865Z"
const BLUE = "M23.219 24.844H8.812c-1.096 0-1.987-.813-1.987-1.813V9.91c0-1.622 2.156-2.425 3.406-1.272l7.138 6.6 7.247 6.504c1.265 1.137.38 3.103-1.397 3.103Z"

export default {
  id: 'moonfm',
  derivedPathInputs: ['mark'],
  note: 'Moon FM Liquid Glass Default stack: white underlay, pink and blue triangles; plate gradient fitted to glass (flat: the developer’s 255 → 236 gradient); glass material, seam shade and rims imported from the hand-fitted icon.svg.',
  plate: {
    glass: fitPaint('plate', 'moonfm-plate'),
    flat: verticalGradient(
      3.28125,
      28.71875,
      [
        [0, 'rgb(255,255,255)'],
        [1, 'rgb(236,236,236)'],
      ],
      'moonfm-plate-flat',
    ),
  },
  items: [
    {
      // Only the glass rim needs the white backing behind the two triangles.
      kind: 'layer',
      id: 'underlay',
      shapes: [
        { d: BLUE, fill: '#fff', variant: 'glass' },
        {
          d: PINK,
          variant: 'glass',
          transform: [{ translate: [16.03125, 15.96875] }, { scale: 0.996 }, { translate: [-16, -16] }],
          fill: '#fff',
        },
      ],
      effects: { rim: true },
    },
    {
      kind: 'layer',
      id: 'mark',
      shapes: [
        { d: PINK, transform: { translate: [0.0625, -0.0625] }, fill: 'rgb(255,25,134)' },
        { d: BLUE, transform: { translate: [-0.03125, -0.03125] }, fill: 'rgb(1,0,218)' },
      ],
      effects: { shadow: true, fade: true },
    },
    {
      // The shaded seam where the triangles meet, blurred and clipped to the mark.
      kind: 'group',
      id: 'moonfm-seam',
      variant: 'glass',
      mask: { id: 'moonfm-seam-mask', bounds: [0, 0, 32, 32], maskType: 'alpha', layer: 'mark' },
      blur: true,
      shapes: [
        {
          d: 'M10.47 10.28 25.7 24.18',
          fill: 'none',
          stroke: { paint: fitPaint('seam', 'moonfm-seam-shade'), width: 1 },
        },
      ],
    },
    {
      kind: 'group',
      id: 'moonfm-specular-2',
      variant: 'glass',
      shapes: [{ derived: 'specular-2.light', fill: fitPaint('specular2Light') }],
    },
    {
      kind: 'group',
      id: 'moonfm-specular-3',
      variant: 'glass',
      shapes: [{ derived: 'specular-3.light', fill: fitPaint('specular3Light') }],
    },
  ],
} satisfies Scene
