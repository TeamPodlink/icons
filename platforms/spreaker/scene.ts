import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

// The opaque ramp covers the canvas. Map it and the orange glow from the
// bundle's oversized 448-unit background into the visible square.

export default {
  id: 'spreaker',
  note: 'The plate ramp and orange glow stay a non-glass layer under the glass star (a radial glow cannot be an Icon Composer fill). The bundle darkens the star ramp\'s lower half so 0.3 translucency keeps it orange; the flat keeps the measured ramp.',
  plate: fitPaint('plate-ramp'),
  items: [
    {
      kind: 'layer',
      id: 'glow',
      shapes: [{ d: 'M0 0h32v32H0z', fill: fitPaint('plate-glow') }],
    },
    {
      kind: 'layer',
      id: 'star',
      transform: [
        { scale: 0.03125 },
        { translate: [529, 511.5], scale: [1.00959, 1.00993] },
        { translate: [-528.5, -511.5] },
        { scale: 16.616633 },
        { translate: [-23.75, -23.1875], scale: [0.29110512, 0.26470588] },
        { translate: [115.0, 112.2], scale: [0.4091912, 0.45] },
      ],
      shapes: [
        {
          id: 'star',
          d: 'M219.24,0.2L236.45,143.31L370.51,199.47L233.73,255.63L227.39,407.8L124.13,291.86L0.95,330.81L124.13,199.47L0.95,86.25L132.29,109.8L219.24,0.2Z',
          fill: { glass: fitPaint('star'), flat: fitPaint('star-flat') },
        },
        {
          d: 'M216.23,10.86L232.21,143.82L232.51,146.29L234.8,147.25L359.37,199.43L232.11,251.68L229.58,252.72L229.47,255.45L223.57,397.09L127.32,289.02L125.48,286.96L122.85,287.79L15.23,321.82L127.25,202.39L130.19,199.24L127.02,196.33L14.64,93.04L131.53,114L134.04,114.45L135.63,112.45L216.23,10.86Z',
          fill: 'none',
          variant: 'glass',
          stroke: { paint: fitPaint('star-glow'), width: 8.53333 },
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: { shapes: ['star'] } },
    },
  ],
} satisfies Scene
