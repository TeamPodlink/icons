import { fitPaint, verticalGradient, type Scene } from '../../pipeline/scene/types.ts'

// Artwork paths in Overcast's 1024-unit coordinate space (scaled by 1/32).
const DISC =
  "M511.652 127.652c212.077 0 384 171.923 384 384s-171.923 384-384 384S127.652 723.729 127.652 511.652 299.575 127.652 511.652 127.652Z"
const TOWER =
  "M511.652 921.252c-226.216 0-409.6-183.384-409.6-409.6S285.436 102.052 511.652 102.052s409.6 183.384 409.6 409.6-183.384 409.6-409.6 409.6ZM511.652 759.882l31.555-31.555-31.5548-117.764-31.5548 117.764 31.5546 31.5546ZM472.447 756.881l-15.4488 57.6557 36.5523-36.5523-21.1035-21.1034ZM550.858 756.88l-21.1038 21.1038 36.5529 36.5529-15.4491-57.6567ZM579.069 863.503l-67.4169-67.4169-67.4169 67.4169c21.8559 4.1664 44.3476 6.5491 67.4169 6.5491s45.561-2.3827 67.4169-6.5491ZM511.652 153.252c-197.939 0-358.4 160.461-358.4 358.4 0 156.842 100.911 289.811 241.221 338.407l76.142-284.166c-16.4444-12.4653-27.23-32.015-27.23-54.2413 0-37.7026 30.5641-68.2667 68.2667-68.2667s68.2667 30.5641 68.2667 68.2667c0 22.2261-10.7854 41.7756-27.2296 54.241l76.142 284.166c140.31-48.596 241.221-181.565 241.221-338.407 0-197.939-160.461-358.4-358.4-358.4Z"
// Each pair has a different cap aspect ratio in the source artwork.
const WAVE_COLOR = 'color(display-p3 .956 .487 .192)'
const OUTER_WAVES =
  'M725.4 365.09C793.19 468.7 793.18 603.5 725.4 707.1M297.9 365.09C230.11 468.71 230.13 603.51 297.9 707.11'
const INNER_WAVES =
  'M639.73 400.89C685.26 451.41 685.48 526.09 639.73 577M383.57 400.9C338.05 451.42 337.82 526.1 383.57 577.01'

const CANVAS_1024 = { scale: 0.03125 } as const

export default {
  id: 'overcast',
  note: 'Overcast Liquid Glass Default stack (VectorMaterial.json + slimmed 2026-12-09 ramps and rims).',
  plate: {
    glass: fitPaint('plate', 'overcast-plate'),
    flat: verticalGradient(
      0,
      32,
      [
        [0, 'color(display-p3 1 .65 .3)'],
        [1, 'color(display-p3 .95 .412 .142)'],
      ],
      'overcast-plate-flat',
    ),
  },
  items: [
    {
      kind: 'layer',
      id: 'tower',
      opacity: 0.9,
      transform: CANVAS_1024,
      shapes: [
        { id: 'disc', d: DISC, fillRule: 'evenodd', fill: '#fff' },
        {
          id: 'tower',
          d: TOWER,
          fillRule: 'evenodd',
          fill: {
            glass: fitPaint('tower', 'overcast-glass-tower'),
            flat: verticalGradient(
              102.052,
              921.252,
              [
                [0, 'color(display-p3 .08 .12 .2)'],
                [1, '#000'],
              ],
              'overcast-tower-flat',
            ),
          },
        },
      ],
      effects: {
        shadow: true,
        fade: true,
        rim: { shapes: ['tower'], backdropRegions: ['disc'] },
      },
    },
    {
      kind: 'layer',
      id: 'waves',
      transform: CANVAS_1024,
      shapes: [
        {
          d: OUTER_WAVES,
          transform: { scale: [1, 0.95441] },
          fill: 'none',
          stroke: { paint: WAVE_COLOR, width: 51.06, lineCap: 'round' },
        },
        {
          d: INNER_WAVES,
          transform: { scale: [1, 1.04636] },
          fill: 'none',
          stroke: { paint: WAVE_COLOR, width: 51.52, lineCap: 'round' },
        },
      ],
      effects: { shadow: true, rim: true },
    },
  ],
} satisfies Scene
