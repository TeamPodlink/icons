import {
  compactSvgIds,
  extractRootFill,
  extractSvgContent,
  extractViewBox,
  minifySvg,
  rewriteSvgIds,
} from '../src/core/svg.js'
import type { IconVariant } from '../src/core/types.js'
import { sourceVariant } from './variants.js'
import { compactFlatArtwork } from './flat-svg.js'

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
const COLOR_ATTRIBUTES = new Set(['stop-color', 'fill', 'stroke', 'flood-color'])
const GRADIENT_BODY =
  /<(linearGradient|radialGradient)(?=[\s>])((?:[^"'<>]|"[^"]*"|'[^']*')*)(?<!\/)>([\s\S]*?)<\/\1\s*>/g
const GRADIENT_HREF = /\s(?:xlink:)?href\s*=/
const STOP_ELEMENT = /<stop(?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*(?:\/>|(?<!\/)><\/stop\s*>)/g
const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi
const PATH_CMD_ARGS: Record<string, number> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0,
}

function formatNumber(token: string, decimals: number | undefined): string {
  if (/e/i.test(token)) return token
  const [, fraction = ''] = token.split('.')
  const rounded =
    decimals !== undefined && fraction.length > decimals ? Number(token).toFixed(decimals) : token
  const shorter = rounded
    .replace(/^\+/, '')
    .replace(/(\.\d*?[1-9])0+$|\.0*$/, '$1')
    .replace(/^(-?)0\./, '$1.')
  return shorter === '-0' ? '0' : shorter
}

function compactNumbers(value: string, decimals: number | undefined): string {
  let previousEnd = -1
  let previousChanged = false
  const compact = value.replace(NUMBER, (token: string, start: number) => {
    const number = formatNumber(token, decimals)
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

/**
 * Spec-compliant SVG path tokenizer + serializer that handles packed arc flags
 * (`A rx ry rot large-arc sweep x y`), repeated commands, and leading/trailing zeros.
 */
function compactPathData(d: string, decimals: number | undefined): string {
  const cmds: [string, ...string[]][] = []
  let i = 0
  const len = d.length
  let cur = ''
  const skipSep = () => {
    while (
      i < len &&
      (d[i] === ' ' || d[i] === ',' || d[i] === '\t' || d[i] === '\n' || d[i] === '\r')
    )
      i++
  }
  const readFlag = () => {
    skipSep()
    const ch = d[i]
    if (ch !== '0' && ch !== '1') return null
    i++
    return ch
  }
  const readNum = () => {
    skipSep()
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(d.slice(i))
    if (!m) return null
    i += m[0].length
    return m[0]
  }
  while (true) {
    skipSep()
    if (i >= len) break
    if (/[A-Za-z]/.test(d[i])) {
      cur = d[i++]
      const U = cur.toUpperCase()
      if (!(U in PATH_CMD_ARGS)) return d
      if (U === 'Z') {
        cmds.push([cur])
        cur = ''
        continue
      }
    } else if (!cur) {
      return d
    }
    const U = cur.toUpperCase()
    const arity = PATH_CMD_ARGS[U]
    if (arity === 0) {
      cmds.push([cur])
      continue
    }
    const args: string[] = []
    for (let k = 0; k < arity; k++) {
      const tok = U === 'A' && (k === 3 || k === 4) ? readFlag() : readNum()
      if (tok === null) return d
      args.push(tok)
    }
    cmds.push([cur, ...args])
    if (cur === 'M') cur = 'L'
    else if (cur === 'm') cur = 'l'
  }

  let out = ''
  let lastCmd = ''
  for (const [cmd, ...args] of cmds) {
    const U = cmd.toUpperCase()
    const omitCmd =
      (cmd === lastCmd && U !== 'M') ||
      (lastCmd === 'M' && cmd === 'L') ||
      (lastCmd === 'm' && cmd === 'l')
    if (!omitCmd) out += cmd
    lastCmd = cmd
    let prev = omitCmd ? 'NUM' : ''
    for (let k = 0; k < args.length; k++) {
      if (U === 'A' && (k === 3 || k === 4)) {
        out += (k === 3 ? ' ' : '') + args[k]
        prev = 'FLAG'
      } else {
        const tok = formatNumber(args[k], decimals)
        if (prev === 'FLAG' || prev === '') {
          out += tok
        } else {
          const packable =
            tok.startsWith('-') || (tok.startsWith('.') && prev.includes('.') && !/[eE]/.test(prev))
          out += (packable ? '' : ' ') + tok
        }
        prev = tok
      }
    }
  }
  return out.length < d.length ? out : d
}

function parseIntegerRgb(color: string): number[] | undefined {
  const rgb = /^rgb\(\s*([+-]?\d+)\s*,\s*([+-]?\d+)\s*,\s*([+-]?\d+)\s*\)$/i.exec(color.trim())
  if (!rgb) return undefined
  const channels = rgb.slice(1).map(Number)
  return channels.every((channel) => channel >= 0 && channel <= 255) ? channels : undefined
}

function compactColor(color: string): string {
  const rgb = parseIntegerRgb(color)
  return rgb ? compactHex(rgb) : color
}

function compactHex(rgb: number[]): string {
  const hex = rgb.map((channel) => channel.toString(16).padStart(2, '0'))
  const short = hex.every(([a, b]) => a === b)
  return `#${(short ? hex.map(([digit]) => digit) : hex).join('')}`
}

function compactArtworkMarkup(svg: string, round: boolean): string {
  return minifySvg(
    svg.replace(SVG_MARKUP, (tag) => {
      if (tag.startsWith('<!--')) return ''
      if (tag.startsWith('<!')) return tag
      const isStop = /^<stop[\s/>]/.test(tag)
      return tag.replace(ATTRIBUTE, (attr, start, name, quote, value) => {
        if (isStop) {
          // SVG defaults on <stop>: offset="0" and stop-opacity="1".
          if (name === 'offset' && /^(?:0(?:\.0*)?%?)$/.test(value.trim())) return ''
          if (name === 'stop-opacity' && /^1(?:\.0*)?$/.test(value.trim())) return ''
        }
        if (COLOR_ATTRIBUTES.has(name)) return `${start}${quote}${compactColor(value)}${quote}`
        let decimals: number | undefined
        if (name === 'd') {
          const compacted = compactPathData(value, round ? 4 : undefined)
          return `${start}${quote}${compacted}${quote}`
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

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getAttr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${escapeRe(name)}\\s*=\\s*(["'])(.*?)\\1`, 's').exec(tag)
  return m?.[2]
}

// Keep styles visible to stop reduction, then normalize single-property styles for deduplication.
function normalizeStopColorStyles(svg: string): string {
  return svg.replace(SVG_MARKUP, (tag) => {
    if (!/^<stop[\s/>]/.test(tag) || /\sstop-color\s*=/.test(tag)) return tag
    return tag.replace(ATTRIBUTE, (attr, start, name, quote, value) => {
      if (name !== 'style') return attr
      const color = /^\s*stop-color\s*:\s*([^;]+?)\s*;?\s*$/.exec(value)?.[1]
      if (!color) return attr
      return `${start.replace(/\bstyle\s*=\s*$/, 'stop-color=')}${quote}${compactColor(color)}${quote}`
    })
  })
}

/**
 * Convert luminance masks painted exclusively by a dedicated all-white
 * linearGradient to `style="mask-type:alpha"`, dropping the repeated
 * `stop-color="#fff"` on every stop. Pixel-identical because luminance(#fff) === 1.
 */
function convertWhiteLuminanceMasks(svg: string): string {
  const maskRe = /<mask\b([^>]*)><rect\b([^>]*)\bfill="url\(#([^)]+)\)"([^>]*)\/><\/mask>/g
  const gradients = new Map<string, RegExpMatchArray>()
  for (const match of svg.matchAll(GRADIENT_BODY)) {
    const [, tag, attrs] = match
    if (tag !== 'linearGradient' || GRADIENT_HREF.test(attrs)) continue
    const id = getAttr(attrs, 'id')
    if (id) gradients.set(id, match)
  }

  let out = svg
  for (const m of svg.matchAll(maskRe)) {
    const [oldMask, maskAttrs] = m
    const gradId = m[3]
    if (/mask-type/.test(maskAttrs)) continue
    const id = escapeRe(gradId)
    const refRe = new RegExp(`url\\(\\s*(['"]|&quot;|&apos;)?#${id}\\1\\s*\\)`, 'g')
    const hrefRe = new RegExp(`\\s(?:xlink:)?href\\s*=\\s*(['"])#${id}\\1`)
    if ((svg.match(refRe)?.length ?? 0) !== 1 || hrefRe.test(svg)) continue
    const gm = gradients.get(gradId)
    if (!gm) continue
    const [oldGrad, tag, attrs, body] = gm
    const stops = body.match(STOP_ELEMENT) ?? []
    if (stops.length === 0 || stops.join('') !== body) continue
    const white = /\sstop-color\s*=\s*(["'])(?:#fff|#ffffff|white)\1/i
    if (!stops.every((stop) => !/\sstyle\s*=/.test(stop) && white.test(stop))) continue

    const newGrad = `<${tag}${attrs}>${stops.map((stop) => stop.replace(white, '')).join('')}</${tag}>`
    const newMask = /\sstyle="/.test(maskAttrs)
      ? oldMask.replace(/\sstyle="([^"]*)"/, ' style="$1;mask-type:alpha"')
      : oldMask.replace(/^<mask\b/, '<mask style="mask-type:alpha"')
    if (newGrad.length + newMask.length < oldGrad.length + oldMask.length) {
      out = out.replace(oldGrad, () => newGrad).replace(oldMask, () => newMask)
    }
  }

  return out
}

function parseStopColor(value: string): number[] | undefined {
  const color = value.trim().toLowerCase()
  if (color === 'black') return [0, 0, 0]
  if (color === 'white') return [255, 255, 255]
  if (/^#[0-9a-f]{3}$/.test(color)) {
    return Array.from(color.slice(1), (digit) => parseInt(digit + digit, 16))
  }
  if (/^#[0-9a-f]{6}$/.test(color)) {
    return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))
  }
  return parseIntegerRgb(color)
}

function parseStopNumber(value: string): number {
  const number = value.trim()
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/i.test(number)) return NaN
  return number.endsWith('%') ? Number(number.slice(0, -1)) / 100 : Number(number)
}

/**
 * Use the midpoint for simple opaque sRGB ramps. A span of eight levels
 * bounds the change to four per channel, including at the endpoints.
 * Queue's sweep still uses a different color for each wedge.
 */
function flattenSubtleGradients(svg: string): string {
  if (!svg.includes('<linearGradient') || /<(?:style|animate\w*|set)\b/.test(svg)) return svg

  // Only direct paint references can be replaced. Preserve masks, templates,
  // CSS references, fallback paints and nonstandard URL spellings intact.
  const paint = /(\s(?:fill|stroke)\s*=\s*)(["'])url\(#([^"'()\s]+)\)\2/g
  const direct = new Set(Array.from(svg.matchAll(paint), (m) => m[3]))
  const masks = svg.match(/<mask\b[^>]*(?<!\/)>[\s\S]*?<\/mask\s*>/g) ?? []
  const otherUses = svg.replace(paint, '') + masks.join('')
  const protectedIds = new Set(Array.from(otherUses.matchAll(/#([^\s'")&<>;]+)/g), (m) => m[1]))
  const colors = new Map<string, string>()
  const result = svg.replace(GRADIENT_BODY, (full, tag, attrs, body) => {
    if (tag !== 'linearGradient' || GRADIENT_HREF.test(attrs)) return full
    const id = getAttr(attrs, 'id')
    if (!id || !direct.has(id) || protectedIds.has(id)) return full
    if (/\s(?:style|class|color-interpolation|stop-opacity)\s*=/.test(full)) return full
    const stops: string[] = body.match(STOP_ELEMENT) ?? []
    if (stops.length !== 2 || stops.join('') !== body || /\sid\s*=/.test(body)) return full
    const [a, b] = stops.map((stop) => parseStopColor(getAttr(stop, 'stop-color') ?? ''))
    if (!a || !b || a.some((v, i) => Math.abs(v - b[i]) > 8)) return full
    const mid = a.map((v, i) => Math.round((v + b[i]) / 2))
    colors.set(id, compactHex(mid))
    return ''
  })
  if (!colors.size) return svg
  return result
    .replace(paint, (attr, start, quote, id) => {
      const color = colors.get(id)
      return color ? `${start}${quote}${color}${quote}` : attr
    })
    .replace(/<defs><\/defs>/g, '')
}

interface GradientStop {
  off: number
  channels: number[]
  raw: string
}

// A small continuous color error can change many adjacent 8-bit pixels together.
// Bound the sampled RGB error of each candidate span at the icon's 512 px check size.
function preservesGradientRgb(stops: GradientStop[], start: number, end: number): boolean {
  const samples = 512
  const left = stops[start]
  const right = stops[end]
  const firstSample = Math.ceil(left.off * samples - 0.5)
  const endSample = Math.ceil(right.off * samples - 0.5)
  const squaredErrorLimit = 0.25 ** 2 * (endSample - firstSample) * 3
  let segment = start
  let squaredError = 0

  const sample = (from: GradientStop, to: GradientStop, offset: number, channel: number) => {
    const t = (offset - from.off) / (to.off - from.off)
    const value = from.channels[channel] + (to.channels[channel] - from.channels[channel]) * t
    return Math.round(255 * value)
  }

  for (let i = firstSample; i < endSample; i++) {
    const offset = (i + 0.5) / samples
    while (stops[segment + 1].off <= offset) segment++
    for (let channel = 0; channel < 3; channel++) {
      const original = sample(stops[segment], stops[segment + 1], offset, channel)
      squaredError += (original - sample(left, right, offset, channel)) ** 2
    }
    if (squaredError >= squaredErrorLimit) return false
  }
  return true
}

/** Reduce rounded glass gradients via piecewise-linear subsetting within 1/255 per channel. */
function reduceGradientStops(svg: string): string {
  const EPS = 1 / 255
  return svg.replace(GRADIENT_BODY, (full, tag: string, attrs: string, body: string) => {
    if (GRADIENT_HREF.test(attrs)) return full
    const stops = body.match(STOP_ELEMENT) ?? []
    if (stops.length < 4 || stops.join('') !== body) return full

    const pts: GradientStop[] = []
    for (const stop of stops) {
      if (/\sstyle\s*=/.test(stop)) return full
      const rgb = parseStopColor(getAttr(stop, 'stop-color') ?? '#000')
      const rawOff = parseStopNumber(getAttr(stop, 'offset') ?? '0')
      const rawOp = parseStopNumber(getAttr(stop, 'stop-opacity') ?? '1')
      if (!rgb || !Number.isFinite(rawOff) || !Number.isFinite(rawOp)) return full
      const off = Math.min(1, Math.max(0, rawOff))
      const op = Math.min(1, Math.max(0, rawOp))
      pts.push({ off, channels: [...rgb.map((channel) => channel / 255), op], raw: stop })
    }
    for (let i = 1; i < pts.length; i++) if (pts[i].off < pts[i - 1].off) return full

    const n = pts.length
    const best = new Array<number>(n).fill(Infinity)
    const prev = new Array<number>(n).fill(-1)
    best[0] = 1
    for (let j = 1; j < n; j++) {
      for (let i = 0; i < j; i++) {
        const x0 = pts[i].off
        const y0 = pts[i].channels
        const x1 = pts[j].off
        const y1 = pts[j].channels
        let ok = true
        for (let k = i + 1; k < j; k++) {
          const t = x1 === x0 ? 0 : (pts[k].off - x0) / (x1 - x0)
          if (
            pts[k].channels.some((value, c) => Math.abs(y0[c] + (y1[c] - y0[c]) * t - value) > EPS)
          ) {
            ok = false
            break
          }
        }
        if (ok && best[i] + 1 < best[j] && (i + 1 === j || preservesGradientRgb(pts, i, j))) {
          best[j] = best[i] + 1
          prev[j] = i
        }
      }
    }
    if (best[n - 1] >= n) return full
    const keep: string[] = []
    for (let idx = n - 1; idx >= 0; idx = prev[idx]) keep.push(pts[idx].raw)
    keep.reverse()
    return `<${tag}${attrs}>${keep.join('')}</${tag}>`
  })
}

/**
 * Lossless in-icon deduplication for identical filter and gradient definitions,
 * identical gradient stop lists (via `href`), and repeated long `<path d="…"/>` strings
 * (via `<defs>` + `<use>`). Runs before `compactSvgIds` so any synthetic IDs
 * receive compact local names.
 */
function deduplicateSvgResources(svg: string): string {
  let out = svg

  // 1. Deduplicate identical <filter> definitions.
  const filterOwners = new Map<string, string>()
  const filterAliases = new Map<string, string>()
  out = out.replace(
    /<filter\b([^>]*)>([\s\S]*?)<\/filter>/g,
    (full, attrs: string, body: string) => {
      const id = getAttr(`<filter${attrs}>`, 'id')
      if (!id) return full
      const normAttrs = attrs.replace(/\sid=(["'])[^"']*\1/, '').trim()
      const key = `${normAttrs}\0${body}`
      const owner = filterOwners.get(key)
      if (owner) {
        filterAliases.set(id, owner)
        return ''
      }
      filterOwners.set(key, id)
      return full
    },
  )
  for (const [dup, owner] of filterAliases) {
    out = out.replace(
      new RegExp(`url\\(\\s*['"]?#${escapeRe(dup)}['"]?\\s*\\)`, 'g'),
      `url(#${owner})`,
    )
  }

  // 2. Alias identical gradients before sharing stop lists between different gradients.
  const gradOwners = new Map<string, string>()
  const gradAliases = new Map<string, string>()
  out = out.replace(GRADIENT_BODY, (full, tag: string, attrs: string, body: string) => {
    const id = getAttr(attrs, 'id')
    if (!id || GRADIENT_HREF.test(attrs) || !body.includes('<stop')) return full
    const pairs = Array.from(attrs.matchAll(ATTRIBUTE), ([, , name, , value]) => [name, value])
    const normalized = pairs.filter(([name]) => name !== 'id').sort()
    const key = JSON.stringify([tag, normalized, body])
    const owner = gradOwners.get(key)
    if (owner) {
      gradAliases.set(id, owner)
      return ''
    }
    gradOwners.set(key, id)
    return full
  })
  if (gradAliases.size > 0) out = rewriteSvgIds(out, (id) => gradAliases.get(id) ?? id)

  // SVG gradient href inherits omitted geometry/transform attributes from the
  // target (e.g. radialGradient fx/fy), so pick the candidate with the fewest
  // geometry attributes as owner and only link children that override every
  // geometry/transform attribute present on the owner.
  const GRAD_GEOM_ATTRS = [
    'x1',
    'y1',
    'x2',
    'y2',
    'cx',
    'cy',
    'r',
    'fx',
    'fy',
    'fr',
    'gradientTransform',
  ]
  interface GradOcc {
    start: number
    end: number
    tag: string
    attrs: string
    id: string
    geom: Set<string>
  }
  const gradsByKey = new Map<string, GradOcc[]>()
  for (const m of out.matchAll(GRADIENT_BODY)) {
    const [full, tag, attrs, body] = m
    if (body.length <= 40 || !body.includes('<stop') || GRADIENT_HREF.test(attrs)) continue
    const id = getAttr(attrs, 'id')
    if (!id) continue
    const units = getAttr(attrs, 'gradientUnits') ?? 'objectBoundingBox'
    const spread = getAttr(attrs, 'spreadMethod') ?? 'pad'
    const geom = new Set(GRAD_GEOM_ATTRS.filter((a) => getAttr(attrs, a) !== undefined))
    const key = `${tag}\0${units}\0${spread}\0${body}`
    const occ: GradOcc = { start: m.index!, end: m.index! + full.length, tag, attrs, id, geom }
    const list = gradsByKey.get(key)
    if (list) list.push(occ)
    else gradsByKey.set(key, [occ])
  }
  const gradEdits: { start: number; end: number; replacement: string }[] = []
  for (const group of gradsByKey.values()) {
    if (group.length < 2) continue
    // Prefer an owner whose geometry attribute set is smallest so maximum children can inherit safely.
    const sorted = [...group].sort((a, b) => a.geom.size - b.geom.size)
    const owner = sorted[0]
    for (const child of group) {
      if (child === owner) continue
      const safe = [...owner.geom].every((attr) => child.geom.has(attr))
      if (!safe) continue
      gradEdits.push({
        start: child.start,
        end: child.end,
        replacement: `<${child.tag}${child.attrs} href="#${owner.id}"/>`,
      })
    }
  }
  if (gradEdits.length > 0) {
    gradEdits.sort((a, b) => b.start - a.start)
    for (const e of gradEdits) {
      out = out.slice(0, e.start) + e.replacement + out.slice(e.end)
    }
  }

  // 3. Deduplicate repeated long self-closing <path ... d="..."/> elements outside <clipPath>.
  // Track element depth for <defs> and <clipPath>.
  interface PathOcc {
    start: number
    end: number
    tag: string
    d: string
    id?: string
    inDefs: boolean
    bareDef: boolean
  }
  const occsByD = new Map<string, PathOcc[]>()
  let defsDepth = 0
  let clipDepth = 0
  let firstDefsOpenEnd = -1
  let svgOpenEnd = -1

  for (const m of out.matchAll(/<\/?[A-Za-z](?:[^"'<>]|"[^"]*"|'[^']*')*>/g)) {
    const tag = m[0]
    const idx = m.index!
    if (svgOpenEnd < 0 && /^<svg[\s>]/.test(tag)) svgOpenEnd = idx + tag.length
    if (/^<defs[\s>]/.test(tag) && !tag.endsWith('/>')) {
      if (defsDepth === 0 && firstDefsOpenEnd < 0) firstDefsOpenEnd = idx + tag.length
      defsDepth++
      continue
    }
    if (/^<\/defs>/.test(tag)) {
      defsDepth = Math.max(0, defsDepth - 1)
      continue
    }
    if (/^<clipPath[\s>]/.test(tag) && !tag.endsWith('/>')) {
      clipDepth++
      continue
    }
    if (/^<\/clipPath>/.test(tag)) {
      clipDepth = Math.max(0, clipDepth - 1)
      continue
    }
    if (clipDepth > 0 || !/^<path\s/.test(tag) || !tag.endsWith('/>')) continue
    const d = getAttr(tag, 'd')
    if (!d || d.length < 60) continue
    const id = getAttr(tag, 'id')
    const stripped = tag
      .replace(/^<path\b/, '')
      .replace(/\/>$/, '')
      .replace(/\sd=(["'])[^"']*\1/, '')
      .replace(/\sid=(["'])[^"']*\1/, '')
      .trim()
    const occ: PathOcc = {
      start: idx,
      end: idx + tag.length,
      tag,
      d,
      id,
      inDefs: defsDepth > 0,
      bareDef: defsDepth > 0 && Boolean(id) && stripped === '',
    }
    const list = occsByD.get(d)
    if (list) list.push(occ)
    else occsByD.set(d, [occ])
  }

  const newDefs: string[] = []
  const edits: { start: number; end: number; replacement: string }[] = []
  let synthIndex = 0

  for (const [d, occs] of occsByD) {
    if (occs.length < 2) continue
    const existing = occs.find((o) => o.bareDef)
    const canonicalId = existing?.id ?? `__dedup_p${++synthIndex}`
    const targets = existing ? occs.filter((o) => o !== existing) : occs
    // Estimate net byte savings assuming compact IDs (~14 bytes per <use href="#..."/>).
    const defOverhead = existing ? 0 : d.length + 24
    const useOverhead = targets.length * 24
    const saved = targets.length * d.length - defOverhead - useOverhead
    if (saved <= 0) continue

    if (!existing) {
      newDefs.push(`<path id="${canonicalId}" d="${d}"/>`)
    }
    for (const o of targets) {
      const rest = o.tag
        .replace(/^<path\b/, '')
        .replace(/\/>$/, '')
        .replace(/\sd=(["'])[^"']*\1/, '')
      edits.push({
        start: o.start,
        end: o.end,
        replacement: `<use href="#${canonicalId}"${rest}/>`,
      })
    }
  }

  if (edits.length > 0) {
    // Apply edits from back to front so earlier indices stay valid.
    edits.sort((a, b) => b.start - a.start)
    for (const e of edits) {
      out = out.slice(0, e.start) + e.replacement + out.slice(e.end)
    }
    if (newDefs.length > 0) {
      if (firstDefsOpenEnd >= 0) {
        // Re-locate first non-self-closing <defs> opening end after edits.
        const dm = /<defs(?:\s[^>]*)?(?<!\/)>/.exec(out)
        if (dm) {
          const pos = dm.index + dm[0].length
          out = out.slice(0, pos) + newDefs.join('') + out.slice(pos)
        }
      } else if (svgOpenEnd >= 0) {
        const sm = /<svg\b[^>]*>/.exec(out)
        if (sm) {
          const pos = sm.index + sm[0].length
          out = out.slice(0, pos) + `<defs>${newDefs.join('')}</defs>` + out.slice(pos)
        }
      }
    }
  }

  return out
}

/**
 * Drop unpainted `<path fill="none" .../>` elements that have no stroke, no id,
 * and sit outside `<defs>`/`<mask>`/`<clipPath>` or stroked/filtered ancestors
 * (e.g. Xiaoyuzhou's geometry-anchor `rearOrbit` layer and Queue's `plate: 'none'`),
 * along with any empty unreferenced `<g>` wrappers left behind.
 */
function stripInvisiblePaths(svg: string): string {
  const tokenRe = /<(\/?)([A-Za-z][\w:-]*)((?:[^"'<>]|"[^"]*"|'[^']*')*)>/g
  const stack: { name: string; protected: boolean }[] = []
  const removals: { start: number; end: number }[] = []

  for (const m of svg.matchAll(tokenRe)) {
    const full = m[0]
    const closing = m[1] === '/'
    const name = m[2]
    const selfClosing = full.endsWith('/>')
    if (closing) {
      while (stack.length > 0 && stack[stack.length - 1].name !== name) stack.pop()
      if (stack.length > 0) stack.pop()
      continue
    }
    const parentProtected = stack.length > 0 && stack[stack.length - 1].protected
    if (selfClosing) {
      if (
        !parentProtected &&
        name === 'path' &&
        getAttr(full, 'fill')?.trim().toLowerCase() === 'none' &&
        !/\s(?:stroke|id|filter|mask|clip-path|style)\s*=/.test(full)
      ) {
        removals.push({ start: m.index!, end: m.index! + full.length })
      }
      continue
    }
    const selfProtected =
      parentProtected ||
      name === 'defs' ||
      name === 'mask' ||
      name === 'clipPath' ||
      /\s(?:stroke|filter|id)\s*=/.test(full) ||
      /\sstyle\s*=\s*(["'])[^"']*\bstroke\s*:/i.test(full)
    stack.push({ name, protected: selfProtected })
  }

  if (removals.length === 0) return svg
  let out = svg
  for (let i = removals.length - 1; i >= 0; i--) {
    out = out.slice(0, removals[i].start) + out.slice(removals[i].end)
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = out.replace(/<g(?:\s(?![^>]*\bid=)[^>]*)?><\/g>/g, '')
    if (next === out) break
    out = next
  }
  return out
}

export function serializeArtwork(
  source: string,
  idPrefix: string,
  variant: IconVariant,
  platform?: string,
) {
  const svg = sourceVariant(source, variant)
  const viewBox = extractViewBox(svg)
  // Only dedicated glass artwork gets the general glass rounding pass.
  const round =
    variant === 'glass' && viewBox === '0 0 32 32' && svg !== sourceVariant(source, 'flat')
  let compact = compactArtworkMarkup(svg, round)
  compact = stripInvisiblePaths(compact)
  if (round) compact = reduceGradientStops(compact)
  compact = normalizeStopColorStyles(compact)
  compact = convertWhiteLuminanceMasks(compact)
  compact = deduplicateSvgResources(compact)
  compact = flattenSubtleGradients(compact)
  if (variant === 'flat' && platform) {
    compact = compactFlatArtwork(compact, svg, platform, (d) => compactPathData(d, undefined))
  }
  compact = compactSvgIds(compact, idPrefix)
  return {
    viewBox,
    rootFill: extractRootFill(compact),
    content: extractSvgContent(compact),
  }
}
