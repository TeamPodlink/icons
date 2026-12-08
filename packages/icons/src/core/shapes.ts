import type { IconShape, ShapeDefinition } from './types.js'

// The HOUSE squircle: one cubic per quadrant with handles at 10/11 of
// the half-size — a close approximation of an n≈3.9 superellipse (max
// deviation from a true n=4 squircle: 3.1px at 1024). The house squircle
// is the default for static flat SVGs and <PlatformIcon>.
// At size 32: inset = 1.455, half = 16  →  ratio = 1.455 / 16
const HOUSE_SQUIRCLE_RATIO = 1.455 / 16

// Precomputed house-squircle paths for common sizes
const HOUSE_SQUIRCLE_PATHS: Record<number, string> = {
  24: 'M12 0C22.909 0 24 1.091 24 12S22.909 24 12 24S0 22.909 0 12S1.091 0 12 0Z',
  32: 'M16 0C30.545 0 32 1.455 32 16S30.545 32 16 32S0 30.545 0 16S1.455 0 16 0Z',
  48: 'M24 0C45.817 0 48 2.183 48 24S45.817 48 24 48S0 45.817 0 24S2.183 0 24 0Z',
  64: 'M32 0C61.09 0 64 2.91 64 32S61.09 64 32 64S0 61.09 0 32S2.91 0 32 0Z',
}

function superellipsePath(size: number): string {
  if (HOUSE_SQUIRCLE_PATHS[size]) return HOUSE_SQUIRCLE_PATHS[size]

  const half = size / 2
  const inset = half * HOUSE_SQUIRCLE_RATIO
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
// ictool masters. See pipeline/README.md, "The three squircles".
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

function squarePath(size: number): string {
  return `M0 0h${size}v${size}H0z`
}

const superellipse: ShapeDefinition = {
  svgPath: superellipsePath,
  clipPath(size: number) {
    return `<clipPath id="shape"><path d="${this.svgPath(size)}"/></clipPath>`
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
}

export const shapes: Record<IconShape, ShapeDefinition> = {
  superellipse,
  square,
  ios,
}
