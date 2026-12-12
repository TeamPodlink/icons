import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'truefans',
  note: 'One glass layer (the lavender person) over the six-stop plate ramp. A two-stop Icon Composer fill cannot hold the ramp, so the bundle keeps the plate as a non-glass layer in its own group. The bundle lifts the foot (#CDB5FB → #DCC8FF) against 0.3 translucency; the flat keeps #CDB5FB.',
  plate: fitPaint('plate', 'truefans-unmasked__a'),
  items: [
    {
      kind: 'layer',
      id: 'mark',
      shapes: [{ d: 'M11.58 5.6a9.3 9.3 0 018.81-.01c5.61 3.07 5.61 11.57 0 14.64a9.3 9.3 0 01-8.81-.01c-5.6-3.08-5.6-11.54 0-14.62zm7.99 3.62a5.1 5.1 0 00-7.16 0 5.4 5.4 0 000 7.38 5.1 5.1 0 007.16 0 5.4 5.4 0 000-7.38zM8.84 32H5.05a10.55 10.55 0 017.93-8.46c6.27-1.51 12.81 1.84 13.96 8.46h-3.8c-1.92-6.93-12.39-6.93-14.3 0z', fill: { glass: fitPaint('mark'), flat: '#CDB5FB' } }],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
