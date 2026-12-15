import { type Scene } from '../../pipeline/scene/types.ts'

// https://docs.wherever.audio/logo/wherever-logo.svg, retrieved 2026-12-10.
// Uniform registration per component against the iPhone 2.6.0 AppIcon.
const placement = { translate: [0.018904, -0.001939], scale: 0.06024025 } as const
const leftCup = [{ translate: [0.611788, 2.475257] }, { scale: 0.99418007 }] as const
const rightCup = [{ translate: [2.454964, 2.047383] }, { scale: 0.99527621 }] as const

export default {
  id: 'wherever',
  note: 'Official Wherever logo geometry in the shipped iPhone cyan colorway. The earcups carry the Default glass material.',
  // The halo's last stop already covers the area beyond the circle.
  plate: {
    glass: '#2eb4e5',
    flat: {
      kind: 'radial',
      cx: 15.87953,
      cy: 15.66351,
      r: 15.44581,
      stops: [[0, '#43f8ff'], [1, '#2eb4e5']],
    },
  },
  items: [
    {
      kind: 'artwork',
      file: 'Wherever.icon/Assets/halo.svg',
      idPrefix: 'wherever-halo',
      variant: 'glass',
    },
    {
      kind: 'artwork',
      file: 'Wherever.icon/Assets/face.svg',
      idPrefix: 'wherever-face',
      transform: placement,
    },
    {
      kind: 'layer',
      id: 'earcups',
      transform: placement,
      shapes: [
        { d: 'M 15.31 304 Q 51 304 51 356 Q 51 408 15.31 408 Q 33.15 356 15.31 304 Z', fill: '#4d4d4d', transform: [...leftCup, { rotate: [-180, 33.15, 356] }] },
        { circle: [110.81, 431.5, 17.5], fill: '#4d4d4d', transform: [...leftCup, { rotate: [-180, 110.81, 431.5] }] },
        { rectElement: [93.31, 274, 35, 160], fill: '#4d4d4d', transform: [...leftCup, { rotate: [-180, 110.81, 354] }] },
        { circle: [110.81, 277.5, 17.5], fill: '#4d4d4d', transform: [...leftCup, { rotate: [-180, 110.81, 277.5] }] },
        { rectElement: [30.31, 410, 80.68, 16.07], fill: '#4d4d4d', transform: [...leftCup, { rotate: [-148, 70.65, 418.04] }] },
        { rectElement: [30.31, 284, 80.68, 16.07], fill: '#4d4d4d', transform: [...leftCup, { translate: [0, 292.03] }, { scale: [1, -1] }, { translate: [0, -292.03] }, { rotate: [-146, 70.65, 292.03] }] },
        { d: 'M -7.69 385 L 29.32 325 L 112.31 325 L 149.32 385 Z', fill: '#4d4d4d', transform: [...leftCup, { rotate: [-90, 70.82, 355] }] },
        { d: 'M 475.31 303 Q 511 303 511 355 Q 511 407 475.31 407 Q 493.15 355 475.31 303 Z', fill: '#4d4d4d', transform: rightCup },
        { circle: [415.81, 279.5, 17.5], fill: '#4d4d4d', transform: rightCup },
        { rectElement: [398.31, 277, 35, 160], fill: '#4d4d4d', transform: rightCup },
        { circle: [415.81, 433.5, 17.5], fill: '#4d4d4d', transform: rightCup },
        { rectElement: [414.96, 285.05, 80.68, 16.07], fill: '#4d4d4d', transform: [...rightCup, { rotate: [32, 455.3, 293.08] }] },
        { rectElement: [414.96, 410.93, 80.68, 16.07], fill: '#4d4d4d', transform: [...rightCup, { translate: [0, 418.96] }, { scale: [1, -1] }, { translate: [0, -418.96] }, { rotate: [-326, 455.3, 418.96] }] },
        { d: 'M 376.8 386.5 L 413.81 326.5 L 496.8 326.5 L 533.81 386.5 Z', fill: '#4d4d4d', transform: [...rightCup, { rotate: [90, 455.3, 356.5] }] },
      ],
      effects: { shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
