import type { Scene } from '../../pipeline/scene/types.ts'

export default {
  id: 'twitch',
  note: 'Matched the 1024 px App Store icon (ID 460177396) on 2026-12-08: subpixel straight-edge fits of the silhouette and face, sampled purple plate. Central store RMSE 141.29 → 3.43.',
  plate: '#9246ff',
  items: [
    {
      kind: 'layer',
      id: 'silhouette',
      shapes: [
        {
          d: 'M10.4019 5.6561L25.5992 5.6561L25.5981 16.8567L18.6662 23.7885L15.4672 23.7882L11.1957 28.0615L11.1956 23.7879L6.3985 23.7892L6.3988 9.6589Z',
          fill: '#000',
        },
      ],
      effects: { translucentEdge: true, shadow: true, rim: true },
    },
    {
      kind: 'layer',
      id: 'face',
      shapes: [
        {
          d: 'M11.198 7.2562L24 7.2562L24 16.057L21.0676 18.9895L17.8692 18.9895L14.4007 22.458L14.4007 18.9895L11.198 18.9895ZM16 10.4582L16 15.2562L17.5999 15.2562L17.5999 10.4582ZM20 10.4582L20 15.2562L21.5999 15.2562L21.5999 10.4582Z',
          fillRule: 'evenodd',
          fill: '#fff',
        },
      ],
    },
  ],
} satisfies Scene
