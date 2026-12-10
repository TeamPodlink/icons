import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

const REAR_ORBIT =
  'M674.6 271.16C606.28 309.99 528.26 362.6 450.09 422.74C368.1 485.83 294.16 550.89 238.07 609.1C242.32 621.14 247.36 632.81 253.12 644.05C309.08 584.45 385.97 516.24 471.44 450.48C553.04 387.7 634.78 333.05 704.63 294.46C695.15 286.06 685.12 278.27 674.6 271.16Z'
const GLOBE =
  'M512 802.56C672.472 802.56 802.56 672.472 802.56 512C802.56 351.529 672.472 221.44 512 221.44C351.529 221.44 221.44 351.529 221.44 512C221.44 672.472 351.529 802.56 512 802.56Z'
const FRONT_ORBIT =
  'M875.1 285.28C862.63 308.18 841.68 336.15 812.81 368.41C802.98 379.4 792.4 390.7 781.13 402.27C725.64 459.2 653.57 522.36 573.91 583.66C525.98 620.54 478.11 654.58 432.49 684.35C398.67 706.42 366.09 726.15 335.65 742.94C325.03 748.8 314.68 754.3 304.62 759.42C266.04 779.06 233.64 792.15 208.31 798.32C202.52 799.73 191.05 802.53 178.77 802.53C165.55 802.53 151.4 799.29 142.39 787.58C125.02 765.01 143 731.97 148.9 721.12C161.37 698.22 182.32 670.25 211.19 637.99C219.61 628.58 228.58 618.94 238.07 609.1C242.32 621.14 247.36 632.81 253.12 644.05C249.39 648.02 245.76 651.95 242.22 655.84C167.82 737.64 169.68 763.36 170.2 766.19C172.8 767.42 197.18 775.81 295.32 724.85C299.33 722.77 303.4 720.62 307.51 718.42C379.87 679.57 466.3 622.28 552.56 555.92C634.99 492.49 709.45 426.79 764.84 368.73C770.71 362.58 776.36 356.52 781.78 350.56C856.17 268.77 854.32 243.04 853.8 240.21C851.2 238.98 826.81 230.6 728.68 281.55C720.84 285.62 712.82 289.93 704.63 294.46C695.15 286.06 685.12 278.27 674.6 271.16C690.06 262.37 705.03 254.29 719.38 246.98C757.96 227.34 790.36 214.25 815.69 208.08C827.7 205.15 864.24 196.24 881.61 218.82C898.98 241.39 881 274.43 875.1 285.28Z'

const CANVAS_1024 = { scale: 0.03125 } as const

export default {
  id: 'xiaoyuzhou',
  note: 'The Default globe and front orbit over a soft image of the rear orbit.',
  plate: '#fbf4f3',
  derivedPathInputs: ['rearOrbit', 'globe', 'xiaoyuzhou-rear-orbit-refraction'],
  items: [
    {
      kind: 'group',
      variant: 'glass',
      shapes: [
        {
          circle: [15.9867, 15.9867, 12.4133],
          fill: 'none',
          stroke: { paint: '#fcf2ed', width: 0.8 },
        },
        {
          circle: [15.9867, 15.9867, 15.6933],
          fill: 'none',
          stroke: { paint: '#fcf2ed', width: 0.8 },
        },
        {
          circle: [15.9867, 15.9867, 19.0],
          fill: 'none',
          stroke: { paint: '#fcf2ed', width: 0.8 },
        },
      ],
    },
    {
      // The rear orbit appears as the softened image over the globe below.
      kind: 'layer',
      id: 'rearOrbit',
      transform: CANVAS_1024,
      shapes: [
        {
          d: REAR_ORBIT,
          fill: 'none',
        },
      ],
    },
    {
      kind: 'layer',
      id: 'globe',
      transform: CANVAS_1024,
      shapes: [
        {
          d: GLOBE,
          id: 'globe',
          fill: {
            glass: fitPaint('globe', 'xiaoyuzhou-default-globe'),
            flat: {
              kind: 'linear',
              id: 'xiaoyuzhou-unmasked__a',
              x1: 512.0,
              y1: -196.86,
              x2: 512.0,
              y2: 1142.71,
              units: 'userSpaceOnUse',
              stops: [
                [0.37, '#25b4e1'],
                [1.0, '#e5d5be'],
              ],
            },
          },
        },
      ],
      effects: { shadow: true, rim: true },
    },
    {
      kind: 'group',
      id: 'xiaoyuzhou-rear-orbit-refraction',
      variant: 'glass',
      clip: { id: 'xiaoyuzhou-globe-clip', shape: { circle: [16.0, 16.0, 9.08] } },
      blur: true,
      shapes: [
        { derived: 'rearOrbit.refraction1', fill: fitPaint('refraction1') },
        { derived: 'rearOrbit.refraction2', fill: fitPaint('refraction2') },
        { derived: 'rearOrbit.refraction3', fill: fitPaint('refraction3') },
        { derived: 'rearOrbit.refraction4', fill: fitPaint('refraction4') },
      ],
    },
    {
      kind: 'layer',
      id: 'frontOrbit',
      transform: CANVAS_1024,
      shapes: [
        {
          d: FRONT_ORBIT,
          fill: {
            kind: 'linear',
            id: 'xiaoyuzhou-unmasked__b',
            x1: 880.102,
            y1: 270.765,
            x2: 583.952,
            y2: 684.542,
            units: 'userSpaceOnUse',
            stops: [
              [0.136833, '#000'],
              [0.359592, '#000', 0.6],
              [1.0, '#000'],
            ],
          },
        },
      ],
      effects: { fade: true, shadow: true, rim: { backdropRegions: ['globe'] } },
    },
  ],
} satisfies Scene
