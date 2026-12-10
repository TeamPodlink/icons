import { type Scene } from '../../pipeline/scene/types.ts'

const NAVY = 'color(display-p3 .1569 .2314 .3961)'
const PINK = 'color(display-p3 .9255 .0902 .3961)'
const OUTER = 'M16 28.667c6.995 0 12.667-5.671 12.667-12.667 0-6.995-5.672-12.666-12.667-12.666C9.004 3.334 3.333 9.004 3.333 16S9.004 28.667 16 28.667Z'
const WHITE = 'M16 26.893c6.016 0 10.893-4.877 10.893-10.893 0-6.016-4.877-10.893-10.893-10.893C9.984 5.107 5.107 9.984 5.107 16c0 6.016 4.877 10.893 10.893 10.893Z'
// The white ring cut open by the tail: the P as one contour.
const P = 'M12.453 26.3A10.893 10.893 0 1 0 7.893 23.276V16A8.107 8.107 0 1 1 12.453 23.29Z'

export default {
  id: 'podchaser',
  note: 'Two glass layers over the navy plate: the pink ring and the white P (the white ring opened by the tail), matching the bundle assets. The flat keeps the brand stack of discs.',
  plate: NAVY,
  items: [
    {
      kind: 'group',
      variant: 'flat',
      shapes: [
        { d: OUTER, fill: PINK },
        { d: WHITE, fill: '#fff' },
        { d: 'M16 24.107a8.107 8.107 0 1 0 0-16.214 8.107 8.107 0 0 0 0 16.214Z', fill: NAVY },
        { d: 'M7.893 23.258a10.89 10.89 0 0 0 4.56 3.033V16h-4.56v7.258Z', fill: NAVY },
      ],
    },
    {
      kind: 'layer',
      id: 'ring',
      shapes: [{ id: 'ring', d: OUTER + WHITE, fillRule: 'evenodd', variant: 'glass', fill: PINK }],
      effects: { shadow: true, fade: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'p',
      shapes: [{ d: P, variant: 'glass', fill: '#fff' }],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: { backdropRegions: ['ring'] } },
    },
  ],
} satisfies Scene
