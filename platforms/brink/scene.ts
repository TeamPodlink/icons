import { fitPaint, verticalGradient, type Scene, type ShapeNode } from '../../pipeline/scene/types.ts'

// The six centerlines and the 72-point round stroke come from AppIcon.
const BARS = [
  [68.7116, 273.209, 358.964],
  [173.16, 158.869, 473.306],
  [277.608, 58.8199, 573.353],
  [382.051, 216.038, 416.134],
  [486.5, 130.283, 501.89],
  [590.951, 273.207, 358.963],
] as const
const STROKE_WIDTH = 72
const SCALE = 1.05957
const TOP_LEFT = (512 * (1 - SCALE) - 0.5) / 32

function bar(x: number, top: number, bottom: number): ShapeNode {
  // Map the layer fill's measured 10–90% ramp back through the asset rotation.
  const center = (top + bottom) / 2
  const halfHeight = (bottom - top) * Math.SQRT1_2 / 2 + STROKE_WIDTH / 2
  const stopOffset = halfHeight * 0.8 * Math.SQRT1_2
  return {
    d: `M${x} ${top}L${x} ${bottom}`,
    fill: 'none',
    stroke: {
      width: STROKE_WIDTH,
      lineCap: 'round',
      paint: {
        kind: 'linear',
        x1: x - stopOffset,
        y1: center - stopOffset,
        x2: x + stopOffset,
        y2: center + stopOffset,
        stops: [[0, '#fff'], [1, 'color(display-p3 1 .851 .804)']],
      },
    },
  }
}

export default {
  id: 'brink',
  note: 'Brink 1.2.48 AppIcon, decanted from the iPhone catalog on 2026-12-10.',
  plate: {
    glass: fitPaint('plate'),
    flat: verticalGradient(3.2, 28.8, [
      [0, 'color(display-p3 1 .525 .3)'],
      [1, 'color(display-p3 .933 .289 .149)'],
    ]),
  },
  items: [{
    kind: 'layer',
    id: 'waveform',
    transform: [
      { translate: [TOP_LEFT, TOP_LEFT], scale: SCALE / 32 },
      { translate: [512, 512] },
      { rotate: 45 },
      { translate: [-329.829, -316.087] },
    ],
    shapes: BARS.map(([x, top, bottom]) => bar(x, top, bottom)).reverse(),
    effects: { shadow: true, fade: true, rim: true },
  }],
} satisfies Scene
