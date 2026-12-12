import { type Scene } from '../../pipeline/scene/types.ts'

const TOP = 'M20.8488 23.9726V25.4024M26.5414 19.6976V27.7774M32.2342 15.8976V24.4524M37.9268 19.6976V23.0274M43.6195 23.9726V25.4024'
const BOTTOM = 'M20.8488 38.6976V40.1275M26.5415 41.0726V44.8775M32.2343 39.6476V48.2024M37.9269 36.3226V44.4024M43.6196 38.6976V40.1275'
const WAVE = 'M19.897 32.041A9.073 9.073 0 0 0 31.56 32.589L32.921 31.516A9.076 9.076 0 0 1 44.571 32.044'

export default {
  id: 'supercast',
  note: 'One Default-only glass layer (the eleven white strokes) over the coral plate in the bundle fill. White cannot be lifted, so the glass and flat share the same stroke.',
  plate: '#F65F5A',
  items: [
    {
      kind: 'layer',
      id: 'mark',
      transform: { translate: [-3.34051, -3.23], scale: 0.6 },
      shapes: [
        {
          d: TOP + BOTTOM + WAVE,
          fill: 'none',
          stroke: { paint: '#fff', width: 3.8, lineCap: 'round' },
        },
      ],
      effects: { translucentEdge: true, shadow: true, fade: true, rim: true },
    },
  ],
} satisfies Scene
