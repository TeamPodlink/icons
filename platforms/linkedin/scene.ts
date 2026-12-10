import type { Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'linkedin',
  note: 'LinkedIn iOS AppIcon PNG, 2026-12-08. Ellipse and cubic contour fit at 1024 px; App Store drift 10.56 → 2.25 RGB RMSE.',
  plate: '#0a66c2',
  items: [
    {
      kind: 'layer',
      id: 'glyph',
      groupId: 'linkedin-glyph',
      transform: { scale: 0.03125 },
      shapes: [
        {
          ellipse: [258.999, 259, 79.492, 77.442],
          fill: '#fff',
        },
        {
          d: 'M192 396H328V832H192ZM410 832V396H540V456C582.419 394.322 638.178 383 673 383C748.232 383 806.725 425.225 825 499.613 C830.28 521.106 832 534 832 569V832H696V619.476C696 567.182 696 501 626 501C600.1 501 564.342 515.291 550.969 559.119 C545.258 577.835 546 593.473 546 619.498V832Z',
          fill: '#fff',
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
