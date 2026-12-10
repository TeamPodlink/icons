import type { Scene } from '../../pipeline/scene/types.ts'

const LONG_SHADOW =
  'M0 18.65625L10.34375 8.3125 10.78125 8.21875C12.125 7.34375 14 6.875 15.96875 6.875C19.75 6.875 22.84375 9.875 22.84375 13.75C22.84375 15.625 22.1875 17.25 21.40625 18.1875L21.71875 18.53125Q21.90625 18.65625 21.75 18.90625L17 23.6875 16.09375 23.6875 14.125 27.4375 9.5625 32 0 32Z'
const ARCS =
  'M347.69 549.18A203.32 203.32 0 1 1 669.85 549.18L647.29 526.63A171.74 171.74 0 1 0 370.25 526.63ZM401.45 495.42A128.3 128.3 0 1 1 616.09 495.42L592.88 472.21A96.4 96.4 0 1 0 424.66 472.21Z'
const TOWER =
  'M508.77,425.11m-32.15,0a32.15,32.15 0,1 1,64.3 0a32.15,32.15 0,1 1,-64.3 0 M655.11,793.09l-132.23,-132.23l52.4,-52.4l79.83,184.64z M642.47,810.88l-269.61,0l134.81,-134.81l134.81,134.81z M492.45,660.86l-132.23,132.23l79.83,-184.64l52.4,52.4z M566.06,587.24l-58.4,58.4l-58.4,-58.4l58.4,-135.13l58.4,135.13z'

export default {
  id: 'podcaststracker',
  note: 'Podcasts Tracker tower with brand-authored 45-degree long shadow and region-partitioned specular rim.',
  plate: '#984BF6',
  items: [
    {
      kind: 'group',
      id: 'podcaststracker-long-shadow',
      shapes: [{ id: 'longShadow', d: LONG_SHADOW, fill: '#8040D0' }],
    },
    {
      kind: 'layer',
      id: 'tower',
      groupId: 'podcaststracker-tower',
      transform: { translate: [-2.13776, -1.38979], scale: 0.03556075 },
      shapes: [
        {
          d: ARCS,
          fill: '#fff',
          stroke: { paint: '#fff', width: 22, lineJoin: 'round' },
        },
        {
          d: TOWER,
          fill: '#fff',
        },
      ],
      effects: {
        fade: true,
        translucentEdge: true,
        rim: { backdropRegions: ['longShadow'] },
      },
    },
  ],
} satisfies Scene
