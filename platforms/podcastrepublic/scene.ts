import type { Scene } from '../../pipeline/scene/types.ts'

// The flat ring has two slotted sectors. The glass master has slightly different
// edges at the slots, so it keeps a compact fit of the original filled contours.
const GLASS_FIT =
  'M28.79 16.06c0 .84-.07 1.68-.2 2.5a13.6 13.6 0 01-3.57 6.52l-1.85-1.8a10.3 10.3 0 003.06-7.23 9 9 0 00-2.97-7.26l1.87-1.85a12.5 12.5 0 013.66 9.12m-5.7-10.74-1.81 1.85a10.26 10.26 0 10-.1 17.63l1.78 1.87a13 13 0 01-7.06 2.14C6.79 28.76.53 19.21 4.2 10.86c2.14-4.74 6.64-7.72 11.84-7.69l1.93.13c1.19.17 2.43.54 3.52 1.05a9 9 0 011.6.97m-1.58 11.53-7.23 4.16a1.02 1.02 0 01-1.54-.88l.01-8.36a1.02 1.02 0 011.54-.88l7.23 4.18a1.04 1.04 0 01-.01 1.78'
const RING =
  'M24.18 7.873A11.541 11.541 0 0 1 24.082 24.193M22.055 25.791A11.541 11.541 0 1 1 22.168 6.257'
const PLAY =
  'M12.753 11.802v8.297a1.04 1.04 0 0 0 1.56.901l7.185-4.149a1.04 1.04 0 0 0 0-1.801l-7.185-4.148a1.04 1.04 0 0 0-1.56.9Z'

export default {
  id: 'podcastrepublic',
  note: 'Ring and rounded triangle from the Podcast Republic layer geometry.',
  plate: {
    kind: 'linear',
    id: 'podcastrepublic-plate',
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 1,
    units: 'objectBoundingBox',
    stops: [[0, "#4086e5"], [1, "#4087e6"]],
  },
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      shapes: [
        { variant: 'glass', d: GLASS_FIT, fill: '#fff' },
        { variant: 'flat', d: RING, fill: 'none', stroke: { paint: '#fff', width: 2.564 } },
        { variant: 'flat', d: PLAY, fill: '#fff' },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
