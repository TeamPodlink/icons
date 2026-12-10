import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'substack',
  note: 'Fit to the 1024 px App Store icon on 2026-12-08: blue-channel half-coverage crossings give a common x range of 280.68–743.32 px and bar y ranges of 242.00–301.84 and 361.69–421.31 px; the bookmark runs from y 481.07 to 798.53 px with its notch at (512, 645.49) px (notch lines fit to 0.08 px RMS). Central store RMSE 25.26 → 1.34 for the flat.',
  plate: fitPaint('plate'),
  items: [
    {
      kind: 'layer',
      id: 'mark',
      shapes: [
        { rectElement: [8.7713, 7.5625, 14.4573, 1.8701], fill: '#fff' },
        { rectElement: [8.7713, 11.3027, 14.4573, 1.8633], fill: '#fff' },
        { d: 'M8.7713 15.0333H23.2287V24.9539L16 20.1716 8.7713 24.9539Z', fill: '#fff' },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
