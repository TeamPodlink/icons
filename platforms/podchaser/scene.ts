import { type Scene } from '../../pipeline/scene/types.ts'

const NAVY = 'color(display-p3 .1569 .2314 .3961)'
const PINK = 'color(display-p3 .9255 .0902 .3961)'
// The white ring cut open by the tail: the P as one contour.
const P = 'M12.453 26.3A10.893 10.893 0 1 0 7.893 23.276V16A8.107 8.107 0 1 1 12.453 23.29Z'

// Overlap the flat discs to keep the navy plate from showing between them.
// The navy centre and notch wind the same way so their overlap stays filled.
const CENTRE =
  'M16 24.11a8.11 8.11 0 1 0 0-16.22 8.11 8.11 0 0 0 0 16.22ZM7.89 23.26a10.89 10.89 0 0 0 4.56 3.03V16H7.89Z'

export default {
  id: 'podchaser',
  note: 'Two glass layers over the navy plate: the pink ring and the white P (the white ring opened by the tail), matching the bundle assets.',
  plate: NAVY,
  items: [
    {
      kind: 'layer',
      id: 'ring',
      shapes: [
        {
          variant: 'glass',
          id: 'ring',
          circle: [16, 16, 11.78],
          fill: 'none',
          stroke: { paint: PINK, width: 1.8 },
        },
        { variant: 'flat', circle: [16, 16, 12.67], fill: PINK },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'p',
      shapes: [
        { variant: 'glass', d: P, fill: '#fff' },
        { variant: 'flat', circle: [16, 16, 10.89], fill: '#fff' },
        { variant: 'flat', d: CENTRE, fill: NAVY },
      ],
      effects: {
        translucentEdge: true,
        shadow: true,
        fade: true,
        rim: { backdropRegions: ['ring'] },
      },
    },
  ],
} satisfies Scene
