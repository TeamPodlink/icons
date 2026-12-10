import { fitPaint, type Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'x',
  note: 'Matched the 1024 px App Store icon (ID 333903271) on 2026-12-08: subpixel straight-edge fits of the outer mark and cutout, sampled glyph gradient. Central store RMSE 88.04 → 2.43.',
  plate: '#000',
  items: [
    {
      kind: 'layer',
      id: 'mark',
      shapes: [
        {
          d: 'M6.6106 6.625L12.6411 6.625L17.0619 13.0792L22.6055 6.625L24.9985 6.625L18.1262 14.6239L25.4964 25.3746L19.4734 25.3746L14.7751 18.5266L8.8923 25.3746L6.4987 25.3746L13.7099 16.9815ZM9.4644 8.131L20.2454 23.8531L22.6324 23.8537L11.8505 8.1312Z',
          fillRule: 'evenodd',
          fill: { glass: fitPaint('mark'), flat: '#fff' },
        },
      ],
      effects: { rim: true },
    },
  ],
} satisfies Scene
