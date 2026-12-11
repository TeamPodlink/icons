import type { IconShape, ShapeDefinition } from './types.js'

// The superellipse: one cubic per quadrant with handles at 10/11 of
// the half-size — a close approximation of an n≈3.9 superellipse (max
// deviation from a true n=4 squircle: 3.1px at 1024). The superellipse
// is the default for static flat SVGs and <PlatformIcon>.
// At size 32: inset = 1.455, half = 16  →  ratio = 1.455 / 16
const SUPERELLIPSE_RATIO = 1.455 / 16

// Precomputed superellipse paths for common sizes
const SUPERELLIPSE_PATHS: Record<number, string> = {
  24: 'M12 0C22.909 0 24 1.091 24 12S22.909 24 12 24S0 22.909 0 12S1.091 0 12 0Z',
  32: 'M16 0C30.545 0 32 1.455 32 16S30.545 32 16 32S0 30.545 0 16S1.455 0 16 0Z',
  48: 'M24 0C45.817 0 48 2.183 48 24S45.817 48 24 48S0 45.817 0 24S2.183 0 24 0Z',
  64: 'M32 0C61.09 0 64 2.91 64 32S61.09 64 32 64S0 61.09 0 32S2.91 0 32 0Z',
}

function superellipsePath(size: number): string {
  if (SUPERELLIPSE_PATHS[size]) return SUPERELLIPSE_PATHS[size]

  const half = size / 2
  const inset = half * SUPERELLIPSE_RATIO
  const r = (n: number) => Math.round(n * 1000) / 1000

  // Generate the path following the same pattern as the precomputed ones
  return [
    `M${r(half)} 0`,
    `C${r(size - inset)} 0 ${size} ${r(inset)} ${size} ${r(half)}`,
    `S${r(size - inset)} ${size} ${r(half)} ${size}`,
    `S0 ${r(size - inset)} 0 ${r(half)}`,
    `S${r(inset)} 0 ${r(half)} 0Z`,
  ].join('')
}

// Apple's Liquid Glass mask, fitted to the 50% alpha contour of 1024px
// ictool masters. See pipeline/README.md, "The three shapes".
const IOS_SQUIRCLE_PATH_32 = [
  'M10.463 0H21.537C21.563 0 24.089 0.048 25.2 0.243S27.924 0.786 29.569 2.431',
  'S31.562 5.689 31.757 6.8S32 10.437 32 10.463',
  'V21.537C32 21.563 31.952 24.089 31.757 25.2S31.214 27.924 29.569 29.569',
  'S26.311 31.562 25.2 31.757S21.563 32 21.537 32',
  'H10.463C10.437 32 7.911 31.952 6.8 31.757S4.076 31.214 2.431 29.569',
  'S0.438 26.311 0.243 25.2S0 21.563 0 21.537',
  'V10.463C0 10.437 0.048 7.911 0.243 6.8S0.786 4.076 2.431 2.431',
  'S5.689 0.438 6.8 0.243S10.437 0 10.463 0Z',
].join('')

function scaleIosPath(size: number): string {
  return IOS_SQUIRCLE_PATH_32.replace(/\d+(?:\.\d+)?/g, (coordinate) => {
    if (coordinate === '32') return String(size)
    const scaled = (Number(coordinate) / 32) * size
    return String(Number(scaled.toPrecision(15)))
  })
}

const IOS_SQUIRCLE_PATHS: Record<number, string> = {
  24: scaleIosPath(24),
  32: IOS_SQUIRCLE_PATH_32,
  48: scaleIosPath(48),
  64: scaleIosPath(64),
}

function iosPath(size: number): string {
  return IOS_SQUIRCLE_PATHS[size] ?? scaleIosPath(size)
}

// The Liquid Glass canvas rim: the light ictool lays along the top and bottom
// of every icon's outer edge and the shade along its sides, whatever the
// artwork, in Default and Dark alike. Measured on canvas-only plates, it is
// a 10/1024 band (plus a faint tail to 26/1024) whose amplitude depends on
// where the edge point sits around the icon: +173/255 at the top centre, 0
// at 67.5° from it, -21 at the sides, +117 at the bottom centre. ictool adds
// and subtracts; plain SVG can only cover, so the rim is white and black at
// the least-squares-equivalent alpha. Law, fit and scores:
// pipeline/README.md, "The canvas rim on the flat shapes".
//
// Drawn as four nested strokes of the outline (inner depth as a fraction of
// the size, opacity), each painted twice: once through a radial gradient
// centred on the top-centre point (top light, then the upper half of the
// side shade) and once through its bottom-centre twin. A stroke is centred
// on the outline, so the markup must sit inside the shape's clip or mask.
const RIM_RINGS = [
  [3 / 1024, 0.352],
  [6.5 / 1024, 0.218],
  [10 / 1024, 0.208],
  [26 / 1024, 0.069],
] as const
const RIM_RADIUS = 0.76
type RimStop = readonly [offset: number, color: '#fff' | '#000', opacity: number]
const RIM_TOP: readonly RimStop[] = [
  [0, '#fff', 1],
  [0.087, '#fff', 0.958],
  [0.24, '#fff', 0.785],
  [0.765, '#fff', 0],
  [0.765, '#000', 0],
  [0.871, '#000', 0.088],
  [1, '#000', 0],
]
const RIM_BOTTOM: readonly RimStop[] = [
  [0, '#fff', 0.658],
  [0.24, '#fff', 0.549],
  [0.375, '#fff', 0.438],
  [0.742, '#fff', 0],
  [0.742, '#000', 0],
  [0.871, '#000', 0.095],
  [1, '#000', 0],
]

function specularRim(outline: string, size: number, idPrefix: string, outlineId?: string): string {
  const n = (value: number) => String(Number(value.toFixed(4))).replace(/^0\./, '.')
  // Black is a stop's default colour, 0 its default offset, and 1 its default opacity.
  const gradient = (id: string, cy: number, stops: readonly RimStop[]) =>
    `<radialGradient id="${idPrefix}${id}" gradientUnits="userSpaceOnUse" cx="${n(size / 2)}" cy="${n(cy)}" r="${n(RIM_RADIUS * size)}">` +
    stops
      .map(
        ([offset, color, opacity]) =>
          `<stop${offset > 0 ? ` offset="${n(offset)}"` : ''}${color === '#fff' ? ' stop-color="#fff"' : ''}${opacity < 1 ? ` stop-opacity="${n(opacity)}"` : ''}/>`,
      )
      .join('') +
    '</radialGradient>'
  const pathRef = outlineId ?? `${idPrefix}o`
  const pathDef = outlineId ? '' : `<path id="${pathRef}" d="${outline}"/>`
  const rings = RIM_RINGS.map(
    ([depth, opacity]) =>
      `<use href="#${pathRef}" stroke-width="${n(2 * depth * size)}" stroke-opacity="${n(opacity)}"/>`,
  ).join('')
  return (
    `<defs>${pathDef}<g id="${idPrefix}r">${rings}</g>` +
    gradient('t', 0, RIM_TOP) +
    gradient('b', size, RIM_BOTTOM) +
    `</defs><g fill="none"><use href="#${idPrefix}r" stroke="url(#${idPrefix}t)"/><use href="#${idPrefix}r" stroke="url(#${idPrefix}b)"/></g>`
  )
}

function squarePath(size: number): string {
  return `M0 0h${size}v${size}H0z`
}

const superellipse: ShapeDefinition = {
  svgPath: superellipsePath,
  clipPath(size: number) {
    return `<clipPath id="shape"><path d="${this.svgPath(size)}"/></clipPath>`
  },
  specularRim(size: number, idPrefix: string, outlineId?: string) {
    return specularRim(this.svgPath(size), size, idPrefix, outlineId)
  },
}

const square: ShapeDefinition = {
  svgPath: squarePath,
  clipPath(size: number) {
    return `<clipPath id="shape"><rect width="${size}" height="${size}"/></clipPath>`
  },
}

const ios: ShapeDefinition = {
  svgPath: iosPath,
  clipPath(size: number) {
    return `<clipPath id="shape"><path d="${this.svgPath(size)}"/></clipPath>`
  },
  specularRim(size: number, idPrefix: string, outlineId?: string) {
    return specularRim(this.svgPath(size), size, idPrefix, outlineId)
  },
}

export const shapes: Record<IconShape, ShapeDefinition> = {
  superellipse,
  square,
  ios,
}
