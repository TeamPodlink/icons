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

function compactArtworkMarkup(svg: string, round: boolean): string {
  return minifySvg(
    svg.replace(SVG_MARKUP, (tag) => {
      if (tag.startsWith('<!--')) return ''
      if (tag.startsWith('<!')) return tag
      const isStop = /^<stop[\s/>]/.test(tag)
      return tag.replace(ATTRIBUTE, (attr, start, name, quote, value) => {
        if (isStop) {
          // Normalize single-property `style="stop-color:..."` so stops deduplicate cleanly.
          if (name === 'style' && !/\sstop-color\s*=/.test(tag)) {
            const m = /^\s*stop-color\s*:\s*([^;]+?)\s*;?\s*$/.exec(value)
            if (m)
              return `${start.replace(/\bstyle\s*=\s*$/, 'stop-color=')}${quote}${m[1]}${quote}`
            return attr
          }
          // SVG defaults on <stop>: offset="0" and stop-opacity="1".
          if (name === 'offset' && /^(?:0(?:\.0*)?%?)$/.test(value.trim())) return ''
          if (name === 'stop-opacity' && /^1(?:\.0*)?$/.test(value.trim())) return ''
        }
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
  const m = new RegExp(`\\s${escapeRe(name)}\\s*=\\s*(["'])([^"']*)\\1`).exec(tag)
  return m?.[2]
}

/**
 * Convert luminance masks painted exclusively by a dedicated all-white
 * linearGradient to `style="mask-type:alpha"`, dropping the repeated
 * `stop-color="#fff"` on every stop. Pixel-identical because luminance(#fff) === 1.
 */
function convertWhiteLuminanceMasks(svg: string): string {
  const maskRe = /<mask\b([^>]*)><rect\b([^>]*)\bfill="url\(#([^)]+)\)"([^>]*)\/><\/mask>/g
  const replacements: { gradId: string; newGrad: string; oldMask: string; newMask: string }[] = []

  for (const m of svg.matchAll(maskRe)) {
    const [oldMask, maskAttrs] = m
    const gradId = m[3]
    if (/mask-type/.test(maskAttrs)) continue
    const refRe = new RegExp(`url\\(\\s*['"]?#${escapeRe(gradId)}['"]?\\s*\\)`, 'g')
    const hrefRe = new RegExp(`\\b(?:xlink:)?href\\s*=\\s*["']#${escapeRe(gradId)}["']`)
    if ((svg.match(refRe)?.length ?? 0) !== 1 || hrefRe.test(svg)) continue
    const gradRe = new RegExp(
      `<linearGradient\\b[^>]*\\bid="${escapeRe(gradId)}"[^>]*>([\\s\\S]*?)</linearGradient>`,
    )
    const gm = gradRe.exec(svg)
    if (!gm || /\b(?:xlink:)?href=/.test(gm[0])) continue
    const stops = [...gm[1].matchAll(/<stop\b([^>]*?)\/>/g)]
    if (stops.length === 0) continue
    const allWhite = stops.every(
      (s) => !/\sstyle=/.test(s[1]) && /\sstop-color=["'](?:#fff|#ffffff|white)["']/i.test(s[1]),
    )
    if (!allWhite) continue

    const newGrad = gm[0].replace(/\sstop-color=["'](?:#fff|#ffffff|white)["']/gi, '')
    const newMask = /\sstyle="/.test(maskAttrs)
      ? oldMask.replace(/\sstyle="([^"]*)"/, ' style="$1;mask-type:alpha"')
      : oldMask.replace(/^<mask\b/, '<mask style="mask-type:alpha"')
    if (newGrad.length + newMask.length < gm[0].length + oldMask.length) {
      replacements.push({ gradId, newGrad, oldMask, newMask })
    }
  }

  let out = svg
  for (const r of replacements) {
    const gradRe = new RegExp(
      `<linearGradient\\b[^>]*\\bid="${escapeRe(r.gradId)}"[^>]*>[\\s\\S]*?</linearGradient>`,
    )
    out = out.replace(gradRe, () => r.newGrad).replace(r.oldMask, () => r.newMask)
  }
  return out
}

/**
 * Reduce mono-color opacity ramps on rounded glass artwork via exact DP
 * piecewise-linear subsetting within 1/255 alpha error (matching the
 * Apple/Overcast fade refit bar).
 */
function reduceMonoOpacityStops(svg: string): string {
  const EPS = 1 / 255
  return svg.replace(
    /(<(?:linear|radial)Gradient\b[^>]*>)([\s\S]*?)(<\/(?:linear|radial)Gradient>)/g,
    (full, open: string, body: string, close: string) => {
      if (/\b(?:xlink:)?href=/.test(open)) return full
      const stopMatches = [...body.matchAll(/<stop\b([^>]*?)\/>/g)]
      if (stopMatches.length < 4) return full
      // Ensure body contains only <stop .../> elements.
      if (stopMatches.map((m) => m[0]).join('') !== body) return full

      const colors = new Set<string>()
      const pts: { off: number; op: number; raw: string }[] = []
      for (const sm of stopMatches) {
        if (/\sstyle=/.test(sm[1])) return full
        const col = (getAttr(sm[0], 'stop-color') ?? '#000').toLowerCase()
        colors.add(col)
        const offRaw = getAttr(sm[0], 'offset') ?? '0'
        const rawOff = offRaw.endsWith('%') ? Number(offRaw.slice(0, -1)) / 100 : Number(offRaw)
        const rawOp = Number(getAttr(sm[0], 'stop-opacity') ?? '1')
        if (!Number.isFinite(rawOff) || !Number.isFinite(rawOp)) return full
        const off = Math.min(1, Math.max(0, rawOff))
        const op = Math.min(1, Math.max(0, rawOp))
        pts.push({ off, op, raw: sm[0] })
      }
      if (colors.size !== 1) return full
      for (let i = 1; i < pts.length; i++) if (pts[i].off < pts[i - 1].off) return full

      const n = pts.length
      const best = new Array<number>(n).fill(Infinity)
      const prev = new Array<number>(n).fill(-1)
      best[0] = 1
      for (let j = 1; j < n; j++) {
        for (let i = 0; i < j; i++) {
          const x0 = pts[i].off
          const y0 = pts[i].op
          const x1 = pts[j].off
          const y1 = pts[j].op
          let ok = true
          for (let k = i + 1; k < j; k++) {
            const t = x1 === x0 ? 0 : (pts[k].off - x0) / (x1 - x0)
            if (Math.abs(y0 + (y1 - y0) * t - pts[k].op) > EPS) {
              ok = false
              break
            }
          }
          if (ok && best[i] + 1 < best[j]) {
            best[j] = best[i] + 1
            prev[j] = i
          }
        }
      }
      if (best[n - 1] >= n) return full
      const keep: string[] = []
      for (let idx = n - 1; idx >= 0; idx = prev[idx]) keep.push(pts[idx].raw)
      keep.reverse()
      return `${open}${keep.join('')}${close}`
    },
  )
}

/**
 * Lossless in-icon deduplication for identical <filter> definitions, identical
 * gradient stop lists (via `href`), and repeated long `<path d="…"/>` strings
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

  // 2. Deduplicate identical gradient stop lists via href="#owner".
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
    key: string
    geom: Set<string>
  }
  const gradsByKey = new Map<string, GradOcc[]>()
  for (const m of out.matchAll(/<(linearGradient|radialGradient)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const [full, tag, attrs, body] = m
    if (body.length <= 40 || !body.includes('<stop') || /\b(?:xlink:)?href=/.test(attrs)) continue
    const openTag = `<${tag}${attrs}>`
    const id = getAttr(openTag, 'id')
    if (!id) continue
    const units = getAttr(openTag, 'gradientUnits') ?? 'objectBoundingBox'
    const spread = getAttr(openTag, 'spreadMethod') ?? 'pad'
    const geom = new Set(GRAD_GEOM_ATTRS.filter((a) => getAttr(openTag, a) !== undefined))
    const key = `${tag}\0${units}\0${spread}\0${body}`
    const occ: GradOcc = { start: m.index!, end: m.index! + full.length, tag, attrs, id, key, geom }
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

export function serializeArtwork(source: string, idPrefix: string, variant: IconVariant) {
  const svg = sourceVariant(source, variant)
  const viewBox = extractViewBox(svg)
  // Keep full precision for flat artwork and its shared glass fallback.
  const round =
    variant === 'glass' && viewBox === '0 0 32 32' && svg !== sourceVariant(source, 'flat')
  let compact = compactArtworkMarkup(svg, round)
  compact = stripInvisiblePaths(compact)
  compact = convertWhiteLuminanceMasks(compact)
  if (round) compact = reduceMonoOpacityStops(compact)
  compact = deduplicateSvgResources(compact)
  compact = compactSvgIds(compact, idPrefix)
  return {
    viewBox,
    rootFill: extractRootFill(compact),
    content: extractSvgContent(compact),
  }
}
