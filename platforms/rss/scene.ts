import type { Scene } from '../../pipeline/scene/types.ts'

// The RSS feed mark in its 256-unit drawing space (scaled by 1/8): dot, inner arc, outer arc.
const INNER_ARC = "M160 213h-34a82 82 0 0 0 -82 -82v-34a116 116 0 0 1 116 116z"
const OUTER_ARC = "M184 213A140 140 0 0 0 44 73 V 38a175 175 0 0 1 175 175z"
const DOT = 'M44 189a24 24 0 1 1 48 0 24 24 0 1 1-48 0'

export default {
  id: 'rss',
  note: 'The RSS feed icon: diagonal orange plate and white mark; glass material imported from specular-flat / material-flat.',
  plate: {
    kind: 'linear',
    id: 'rss-plate',
    x1: 3.7575,
    y1: 3.7575,
    x2: 28.2425,
    y2: 28.2425,
    stops: [[0, "#E3702D"], [0.1071, "#EA7D31"], [0.3503, "#F69537"], [0.5, "#FB9E3A"], [0.7016, "#EA7C31"], [0.8866, "#DE642B"], [1, "#D95B29"]],
  },
  items: [
    {
      kind: 'layer',
      id: 'mark',
      transform: { scale: 0.125 },
      shapes: [
        { d: DOT + 'Z' + INNER_ARC + OUTER_ARC, fill: '#fff', variant: 'glass' },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
    {
      kind: 'group',
      variant: 'flat',
      // The bands are 34 and 35 units wide. Starting at the left edge keeps
      // both radii exact and costs less than two independent stroke widths.
      shapes: [{
        d: DOT + 'M44 97v34a82 82 0 0 1 82 82h34A116 116 0 0 0 44 97' +
          'M44 38v35a140 140 0 0 1 140 140h35A175 175 0 0 0 44 38',
        transform: { scale: 0.125 },
        fill: '#fff',
      }],
    },
  ],
} satisfies Scene
