import {
  compactSvgIds,
  extractRootFill,
  extractSvgContent,
  extractViewBox,
  minifySvg,
} from '../src/core/svg.js'
import type { IconVariant } from '../src/core/types.js'
import { sourceVariant } from './variants.js'

const COORDINATES = new Set([
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'fx',
  'fy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'points',
])
const EFFECT_VALUES = new Set([
  'offset',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'stop-opacity',
  'flood-opacity',
  'dx',
  'dy',
  'stdDeviation',
  'stroke-width',
  'stroke-dasharray',
  'stroke-dashoffset',
])
const SVG_MARKUP =
  /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<[A-Za-z](?:[^"'<>]|"[^"]*"|'[^']*')*>/g
const ATTRIBUTE = /(\s([^\s=/>]+)\s*=\s*)(["'])(.*?)\3/gs
const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi

function compactNumbers(value: string, decimals: number | undefined): string {
  let previousEnd = -1
  let previousChanged = false
  const compact = value.replace(NUMBER, (token: string, start: number) => {
    const [, fraction = ''] = token.split('.')
    const exponent = /e/i.test(token)
    const rounded =
      !exponent && decimals !== undefined && fraction.length > decimals
        ? Number(token).toFixed(decimals)
        : token
    const shorter = exponent
      ? token
      : rounded.replace(/(\.\d*?[1-9])0+$|\.0*$/, '$1').replace(/^([+-]?)0\./, '$1.')
    const number = shorter === '-0' ? '0' : shorter
    const changed = number !== token
    // A sign or second decimal point can separate adjoining path numbers.
    // Restore a separator if either spelling changed at such a boundary.
    const needsSeparator =
      start === previousEnd && (previousChanged || changed) && !/^[+-]/.test(number)
    previousEnd = start + token.length
    previousChanged = changed
    return needsSeparator ? ` ${number}` : number
  })
  return compact.length < value.length ? compact : value
}

function compactArtworkMarkup(svg: string, round: boolean): string {
  return minifySvg(
    svg.replace(SVG_MARKUP, (tag) => {
      if (tag.startsWith('<!--')) return ''
      if (tag.startsWith('<!')) return tag
      return tag.replace(ATTRIBUTE, (attr, start, name, quote, value) => {
        let decimals: number | undefined
        if (name === 'd') {
          // Arc flags can be packed against each other and the next coordinate.
          if (/[Aa]/.test(value)) return attr
          decimals = round ? 4 : undefined
        } else if (COORDINATES.has(name) || EFFECT_VALUES.has(name)) {
          if (!/^[\d.eE+%\s,-]+$/.test(value)) return attr
          decimals = round ? (EFFECT_VALUES.has(name) ? 4 : 3) : undefined
        } else if (
          name !== 'transform' &&
          name !== 'gradientTransform' &&
          name !== 'patternTransform'
        ) {
          return attr
        }
        return `${start}${quote}${compactNumbers(value, decimals)}${quote}`
      })
    }),
  )
}

export function serializeArtwork(source: string, idPrefix: string, variant: IconVariant) {
  const svg = sourceVariant(source, variant)
  const viewBox = extractViewBox(svg)
  // Keep full precision for flat artwork and its shared glass fallback.
  const round =
    variant === 'glass' && viewBox === '0 0 32 32' && svg !== sourceVariant(source, 'flat')
  const compact = compactSvgIds(compactArtworkMarkup(svg, round), idPrefix)
  return {
    viewBox,
    rootFill: extractRootFill(compact),
    content: extractSvgContent(compact),
  }
}
