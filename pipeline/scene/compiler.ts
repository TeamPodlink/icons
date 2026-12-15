/**
 * Pure string compiler: compile(scene, fit, derived) -> icon.svg string.
 *
 * Emits both variants in one SVG using the existing marker convention
 * (data-variant="glass", data-variant="flat", data-flat-*) so packages/icons'
 * variant pipeline works unchanged. Zero CanvasKit / DOM / filesystem imports.
 */

import { createHash } from 'node:crypto'
import { glassGeometry } from './types.ts'
import type {
  ArtworkFilterFit,
  ArtworkNode,
  CircleGeometry,
  ClipSpec,
  DerivedData,
  DerivedPath,
  EllipseGeometry,
  FadeFit,
  FillRule,
  FitData,
  FitPaintRef,
  LayerNode,
  LinearGradientPaint,
  MaskedGroupNode,
  MaskSpec,
  Paint,
  PaintSource,
  PathGeometry,
  RadialGradientPaint,
  RectElementGeometry,
  Scene,
  ShadowFit,
  ShapeNode,
  Transform,
  TransformSpec,
  VariantPaint,
} from './types.ts'

// XML forbids "--" inside comments (checked by pipeline/validate.mjs).
export const GENERATED_COMMENT =
  '<!-- Generated from scene.ts + fit.json + derived.json by node pipeline/scene/compile.ts. Do not edit by hand. -->'

function fmtNum(n: number): string {
  if (Object.is(n, -0) || n === 0) return '0'
  return String(n).replace(/^(-?)0\./, '$1.')
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}

function attr(name: string, value: string | undefined): string {
  return value === undefined ? '' : ` ${name}="${escapeAttr(value)}"`
}

function circleAttrs({ circle: [cx, cy, r] }: CircleGeometry): string {
  return ` cx="${fmtNum(cx)}" cy="${fmtNum(cy)}" r="${fmtNum(r)}"`
}

function ellipseAttrs({ ellipse: [cx, cy, rx, ry] }: EllipseGeometry): string {
  return ` cx="${fmtNum(cx)}" cy="${fmtNum(cy)}" rx="${fmtNum(rx)}" ry="${fmtNum(ry)}"`
}

export function formatTransform(spec: TransformSpec | undefined): string | undefined {
  if (!spec) return undefined
  if (Array.isArray(spec)) {
    const steps = spec.map((step) => formatTransform(step)).filter((x) => x !== undefined)
    return steps.length ? steps.join(' ') : undefined
  }
  const t = spec as Transform
  const parts: string[] = []
  if (t.translate) {
    const [tx, ty] = t.translate
    parts.push(ty === 0 ? `translate(${fmtNum(tx)})` : `translate(${fmtNum(tx)} ${fmtNum(ty)})`)
  }
  if (t.rotate !== undefined) {
    parts.push(
      typeof t.rotate === 'number'
        ? `rotate(${fmtNum(t.rotate)})`
        : `rotate(${t.rotate.map(fmtNum).join(' ')})`,
    )
  }
  if (t.scale !== undefined) {
    parts.push(
      typeof t.scale === 'number'
        ? `scale(${fmtNum(t.scale)})`
        : `scale(${t.scale.map(fmtNum).join(' ')})`,
    )
  }
  if (t.matrix) {
    parts.push(`matrix(${t.matrix.map(fmtNum).join(' ')})`)
  }
  return parts.length ? parts.join(' ') : undefined
}

function isFitRef(p: PaintSource): p is FitPaintRef {
  return typeof p === 'object' && p !== null && 'fit' in p
}

function isVariantSplit(vp: VariantPaint): vp is { glass: PaintSource; flat: PaintSource } {
  return typeof vp === 'object' && vp !== null && 'glass' in vp && 'flat' in vp
}

function isMaskSplit(
  m: MaskSpec | { glass?: MaskSpec; flat?: MaskSpec },
): m is { glass?: MaskSpec; flat?: MaskSpec } {
  return !('id' in m)
}

function resolvePaintSource(src: PaintSource, fit: FitData, context: string): Paint {
  if (!isFitRef(src)) return src
  const found = fit.paints?.[src.fit]
  if (found === undefined) {
    throw new Error(`${context}: missing fit.json paint "${src.fit}"`)
  }
  if (src.id !== undefined && typeof found === 'object' && found.kind !== 'solid') {
    return { ...found, id: src.id }
  }
  return found
}

export function resolveGlassPaint(paint: VariantPaint, fit: FitData, context: string): Paint {
  return resolvePaintSource(isVariantSplit(paint) ? paint.glass : paint, fit, context)
}

function resolveGeometry(
  geom: PathGeometry,
  derived: Pick<DerivedData, 'paths'>,
  context: string,
): { d: string; defaultFillRule?: 'evenodd' | 'nonzero' } {
  if ('d' in geom) return { d: geom.d }
  if ('rect' in geom) {
    const [x, y, w, h] = geom.rect
    return { d: `M${fmtNum(x)} ${fmtNum(y)}h${fmtNum(w)}v${fmtNum(h)}h${fmtNum(-w)}z` }
  }
  const entry = derived.paths?.[geom.derived]
  if (!entry) {
    throw new Error(`${context}: missing derived.json path "${geom.derived}"`)
  }
  return { d: entry.d, defaultFillRule: entry.fillRule }
}

export function resolveOutline(
  shape: (PathGeometry | CircleGeometry | EllipseGeometry | RectElementGeometry) & { fillRule?: FillRule },
  derived: Pick<DerivedData, 'paths'>,
  context: string,
): CircleGeometry | EllipseGeometry | { d: string; fillRule: FillRule } {
  if ('circle' in shape) return { circle: shape.circle }
  if ('ellipse' in shape) return { ellipse: shape.ellipse }
  const geom = 'rectElement' in shape
    ? resolveGeometry({ rect: shape.rectElement }, derived, context)
    : resolveGeometry(shape, derived, context)
  return { d: geom.d, fillRule: shape.fillRule ?? geom.defaultFillRule ?? 'nonzero' }
}

function serializeGradient(
  grad: LinearGradientPaint | RadialGradientPaint,
  id: string,
  variant: 'both' | 'glass' | 'flat',
  stopsHref?: string,
): string {
  const units = grad.units ?? 'userSpaceOnUse'
  const vAttr = variant === 'flat' ? ' data-variant="flat"' : ''
  const uAttr = units === 'userSpaceOnUse' ? ' gradientUnits="userSpaceOnUse"' : ''
  if (grad.kind === 'radial') {
    const head =
      `<radialGradient id="${escapeAttr(id)}"${vAttr}` +
      ` cx="${fmtNum(grad.cx)}" cy="${fmtNum(grad.cy)}" r="${fmtNum(grad.r)}"` +
      `${attr('gradientTransform', formatTransform(grad.transform))}`
    if (stopsHref !== undefined) {
      // href inherits every unset attribute, so units and transform are always written.
      if (!grad.transform) throw new Error(`gradient ${id}: stopsFrom requires a transform`)
      return `${head} gradientUnits="${units}" href="#${escapeAttr(stopsHref)}"/>`
    }
    const stops = (grad.stops ?? [])
      .map(([offset, color, opacity], i) => {
        const oAttr = i === 0 && offset === 0 ? '' : ` offset="${fmtNum(offset)}"`
        const cAttr = ` stop-color="${escapeAttr(color)}"`
        const opAttr =
          opacity !== undefined && opacity < 1 ? ` stop-opacity="${fmtNum(opacity)}"` : ''
        return `<stop${oAttr}${cAttr}${opAttr}/>`
      })
      .join('')
    return `${head}${uAttr}>${stops}</radialGradient>`
  }
  const stops = grad.stops
    .map(([offset, color, opacity], i) => {
      const oAttr = i === 0 && offset === 0 ? '' : ` offset="${fmtNum(offset)}"`
      const cAttr = ` stop-color="${escapeAttr(color)}"`
      const opAttr =
        opacity !== undefined && opacity < 1 ? ` stop-opacity="${fmtNum(opacity)}"` : ''
      return `<stop${oAttr}${cAttr}${opAttr}/>`
    })
    .join('')
  const coords = (['x1', 'y1', 'x2', 'y2'] as const)
    .map((name) => grad[name] === undefined ? '' : attr(name, fmtNum(grad[name])))
    .join('')
  return `<linearGradient id="${escapeAttr(id)}"${vAttr}${coords}${uAttr}>${stops}</linearGradient>`
}

function serializeFadeDefs(idPrefix: string, fade: FadeFit): string {
  const fadeId = `${idPrefix}-fade`
  const maskId = `${idPrefix}-mask`
  const maskType = fade.maskType ?? 'alpha'
  const stops = fade.stops
    .map(([offset, opacity]) => {
      const cAttr = maskType === 'luminance' ? ' stop-color="#fff"' : ''
      const opAttr = opacity < 1 ? ` stop-opacity="${fmtNum(opacity)}"` : ''
      return `<stop offset="${fmtNum(offset)}"${cAttr}${opAttr}/>`
    })
    .join('')
  const styleAttr = maskType === 'alpha' ? ' style="mask-type:alpha"' : ''
  const [x, y, w, h] = (fade.bounds ?? [0, 0, 32, 32]).map(fmtNum)
  const rectXY = (x === '0' ? '' : ` x="${x}"`) + (y === '0' ? '' : ` y="${y}"`)
  return (
    `<linearGradient id="${escapeAttr(fadeId)}" gradientUnits="userSpaceOnUse"` +
    ` x1="0" x2="0" y1="${fmtNum(fade.y1)}" y2="${fmtNum(fade.y2)}">${stops}</linearGradient>` +
    `<mask id="${escapeAttr(maskId)}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"${styleAttr}>` +
    `<rect${rectXY} width="${w}" height="${h}" fill="url(#${escapeAttr(fadeId)})"/></mask>`
  )
}

function serializeShadowFilter(filterId: string, shadow: ShadowFit, flatOnly = false): string {
  const vAttr = flatOnly ? ' data-variant="flat"' : ''
  if (shadow.kind === 'chromatic') {
    const [x, y, width, height] = shadow.bounds.map(fmtNum)
    const k = fmtNum(shadow.rgbScale)
    const alpha = fmtNum(shadow.opacity)
    return (
      `<filter id="${escapeAttr(filterId)}"${vAttr} x="${x}%" y="${y}%" width="${width}%" height="${height}%"` +
      ' color-interpolation-filters="sRGB">' +
      `<feGaussianBlur in="SourceGraphic" stdDeviation="${fmtNum(shadow.sigma)}"/>` +
      `<feOffset dy="${fmtNum(shadow.dy)}"/>` +
      `<feColorMatrix values="${k} 0 0 0 0 0 ${k} 0 0 0 0 0 ${k} 0 0 0 0 0 ${alpha} 0"/></filter>`
    )
  }
  const [x, y, width, height] = shadow.bounds ?? [-8, -8, 48, 48]
  const color = shadow.color ?? '#000'
  // knockout: no shadow under the layer itself, where a fade would show it through.
  const knockout = shadow.knockout
    ? ' result="s"/><feComposite in="s" in2="SourceAlpha" operator="out"/>'
    : '/>'
  const head =
    `<filter id="${escapeAttr(filterId)}"${vAttr} filterUnits="userSpaceOnUse"` +
    ` x="${fmtNum(x)}" y="${fmtNum(y)}" width="${fmtNum(width)}" height="${fmtNum(height)}"` +
    `${attr('color-interpolation-filters', shadow.colorInterpolation)}>`
  if (shadow.kind === 'rim') {
    return (
      head +
      `<feGaussianBlur in="SourceAlpha" stdDeviation="${fmtNum(shadow.rimSigma)}" result="i"/>` +
      `<feComposite in="SourceAlpha" in2="i" operator="out" result="r"/>` +
      `<feGaussianBlur in="r" stdDeviation="${fmtNum(shadow.sigma)}" result="b"/>` +
      `<feOffset in="b" dy="${fmtNum(shadow.dy)}" result="o"/>` +
      `<feFlood flood-color="${escapeAttr(color)}" flood-opacity="${fmtNum(shadow.opacity)}" result="c"/>` +
      `<feComposite in="c" in2="o" operator="in"${knockout}</filter>`
    )
  }
  const dxAttr = shadow.dx ? ` dx="${fmtNum(shadow.dx)}"` : ''
  return (
    head +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${fmtNum(shadow.sigma)}" result="b"/>` +
    `<feOffset in="b"${dxAttr} dy="${fmtNum(shadow.dy)}" result="o"/>` +
    `<feFlood flood-color="${escapeAttr(color)}" flood-opacity="${fmtNum(shadow.opacity)}" result="c"/>` +
    `<feComposite in="c" in2="o" operator="in"${knockout}</filter>`
  )
}

function serializeArtworkFilter(id: string, filter: ArtworkFilterFit, flatOnly: boolean): string {
  if (filter.kind === 'drop') {
    return serializeShadowFilter(id, filter, flatOnly)
  }
  const [x, y, width, height] = filter.bounds.map(fmtNum)
  const head =
    `<filter${attr('id', id)}${flatOnly ? ' data-variant="flat"' : ''}` +
    ` x="${x}" y="${y}" width="${width}" height="${height}" color-interpolation-filters="sRGB"`
  if (filter.kind === 'inset') {
    const shadows = filter.shadows
      .map(
        ({ color, opacity, sigma, dy }, i) =>
          `<feFlood${attr('flood-color', color)}${attr('flood-opacity', opacity === undefined ? undefined : fmtNum(opacity))} result="f${i}"/>` +
          `<feComposite in="f${i}" in2="SourceAlpha" operator="out" result="inv${i}"/>` +
          `<feGaussianBlur in="inv${i}" stdDeviation="${fmtNum(sigma)}" result="b${i}"/>` +
          `<feOffset in="b${i}" dy="${fmtNum(dy)}" result="o${i}"/>` +
          `<feComposite in="o${i}" in2="SourceAlpha" operator="in" result="s${i}"/>`,
      )
      .join('')
    const merge = filter.shadows.map((_, i) => `<feMergeNode in="s${i}"/>`).join('')
    return `${head}>${shadows}<feMerge><feMergeNode in="SourceGraphic"/>${merge}</feMerge></filter>`
  }

  // Match the hard-alpha mask made by the Figma export before coloring the effect.
  const start = head + ' filterUnits="userSpaceOnUse"><feFlood flood-opacity="0" result="clear"/>'
  const hardAlpha =
    '<feColorMatrix in="SourceAlpha" result="hardAlpha" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0"/>'
  const [dx, dy] = filter.offset.map(fmtNum)
  const offset = `<feOffset dx="${dx}" dy="${dy}"/>`
  const alpha = fmtNum(filter.opacity)
  if (filter.kind === 'hardAlphaDrop') {
    return (
      start +
      hardAlpha +
      offset +
      `<feGaussianBlur stdDeviation="${fmtNum(filter.sigma)}"/>` +
      `<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${alpha} 0"/>` +
      '<feBlend in2="clear" mode="multiply" result="shadow"/>' +
      '<feBlend in="SourceGraphic" in2="shadow"/></filter>'
    )
  }
  return (
    start +
    '<feBlend in="SourceGraphic" in2="clear" result="shape"/>' +
    hardAlpha +
    offset +
    '<feComposite in2="hardAlpha" k2="-1" k3="1" operator="arithmetic"/>' +
    `<feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 ${alpha} 0"/>` +
    '<feBlend in2="shape" mode="screen"/></filter>'
  )
}

function serializeMaskDef(
  mask: MaskSpec,
  derived: DerivedData,
  variant: 'both' | 'flat',
  context: string,
  layerHref: (layerId: string) => string,
): string {
  const [x, y, width, height] = mask.bounds
  const vAttr = variant === 'flat' ? ' data-variant="flat"' : ''
  const styleAttr = mask.maskType === 'alpha' ? ' style="mask-type:alpha"' : ''
  let content: string
  if ('layer' in mask) {
    const href = layerHref(mask.layer)
    content = `<use href="#${escapeAttr(href)}"/>`
  } else {
    const geom = resolveGeometry(mask.shape, derived, `${context}/mask:${mask.id}`)
    const fillRule = mask.shape.fillRule ?? geom.defaultFillRule
    const pAttrs =
      attr('fill', mask.shape.fill) +
      attr('fill-rule', fillRule && fillRule !== 'nonzero' ? fillRule : undefined) +
      attr('d', geom.d)
    content = `<path${pAttrs}/>`
  }
  return (
    `<mask id="${escapeAttr(mask.id)}"${vAttr} maskUnits="userSpaceOnUse"` +
    ` x="${fmtNum(x)}" y="${fmtNum(y)}" width="${fmtNum(width)}" height="${fmtNum(height)}"${styleAttr}>` +
    `${content}</mask>`
  )
}

type ResolvedFill = {
  fill: string
  opacity?: number
}

/** Rewrite only reviewed, single-fill paths in place, preserving the surrounding paint order and filters. */
function applyRoundStrokes(svg: string, fits: NonNullable<ArtworkNode['roundStrokes']>): string {
  const pending = new Set(Object.keys(fits))
  const simplePath = /<path (?:fill="([^"]+)"|style="fill:([^";]+);") d="[^"]+"\s*\/>/g
  const result = svg.replace(simplePath, (tag, fill, styleFill) => {
    const key = createHash('sha256').update(tag.replace(/\r\n/g, '\n')).digest('hex').slice(0, 16)
    const fit = fits[key]
    if (!fit) return tag
    if (!pending.delete(key)) throw new Error(`artwork: ambiguous stroke source ${key}`)
    return `<path fill="none" stroke="${fill ?? styleFill}" stroke-width="${fit.width}" stroke-linecap="round" d="${escapeAttr(fit.d)}"/>`
  })
  if (pending.size) throw new Error(`artwork: stale stroke sources ${[...pending].join(', ')}`)
  return result
}

/** Inline a vendored SVG: strip the root element, prefix ids, optionally drop blur filters. */
export function inlineArtwork(svg: string, prefix: string, dropFilters?: 'blur'): { rootAttrs: string; inner: string } {
  const root = /<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(svg.trim())
  if (!root) throw new Error('artwork: not an <svg> document')
  const rootAttrs = [...root[1].matchAll(/\s(fill|stroke|opacity)="([^"]*)"/g)].map((m) => m[0]).join('')
  let inner = root[2]
  if (dropFilters === 'blur') {
    const dropped = new Set<string>()
    inner = inner.replace(/<filter\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/filter>/g, (whole, id: string) => {
      const sharp = whole.replace(/<feGaussianBlur\b[^>]*\/>/g, '')
      // A filter left with only flood + blend passes its source through unchanged.
      const primitives = sharp.match(/<fe[A-Za-z]+/g) ?? []
      if (primitives.every((p) => p === '<feFlood' || p === '<feBlend')) {
        dropped.add(id)
        return ''
      }
      return sharp
    })
    inner = inner.replace(/\sfilter="url\(#([^)]+)\)"/g, (whole, id: string) => (dropped.has(id) ? '' : whole))
  }
  inner = inner
    .replace(/\sid="([^"]+)"/g, ` id="${prefix}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${prefix}-$1)`)
    .replace(/(\s(?:xlink:)?href=")#([^"]+)"/g, `$1#${prefix}-$2"`)
  return { rootAttrs, inner }
}

export function compile(
  scene: Scene,
  fit: FitData,
  derived: DerivedData,
  /** Vendored artwork file contents keyed by ArtworkNode.file. */
  assets: Record<string, string> = {},
): string {
  const viewBox = scene.viewBox ?? '0 0 32 32'

  // Group defs cleanly into canonical sections:
  // 1. artwork fills, clips, and layer masks (plate + layer paints)
  // 2. material effects (fade, shadow, and translucent edge per glass layer)
  // 3. specular rim paints (shade, light per glass layer)
  // 4. masked-group paints, blurs, artwork filters, clips & masks (e.g. refraction)
  const paintDefs: string[] = []
  const materialDefs: string[] = []
  const rimDefs: string[] = []
  const groupDefs: string[] = []
  const artworkFilters = new Map<string, boolean>()
  const usedIds = new Set<string>()
  const defMarkup = new Map<string, string>()
  let autoId = 0
  /** Layer id -> the id of its `-material-<n>-layer` group (layers with shadow or fade). */
  const layerGroupIds = new Map<string, string>()

  function registerDef(bucket: string[], id: string, markup: string): void {
    if (usedIds.has(id)) {
      // The same def requested twice (e.g. one gradient behind two light bands) is shared.
      if (defMarkup.get(id) === markup) return
      throw new Error(`${scene.id}: duplicate SVG def id "${id}"`)
    }
    usedIds.add(id)
    defMarkup.set(id, markup)
    bucket.push(markup)
  }

  function layerHref(layerId: string): string {
    const href = layerGroupIds.get(layerId)
    if (!href) {
      throw new Error(
        `${scene.id}: mask references layer "${layerId}", which must come earlier and have shadow or fade`,
      )
    }
    return href
  }

  function wrapClip(clip: ClipSpec, inner: string, bucket: string[], context: string): string {
    const geom = resolveOutline(clip.shape, derived, `${context}/clip:${clip.id}`)
    const shape =
      'circle' in geom
        ? `<circle${circleAttrs(geom)}/>`
        : 'ellipse' in geom
          ? `<ellipse${ellipseAttrs(geom)}/>`
          : `<path${attr('d', geom.d)}${geom.fillRule !== 'nonzero' ? attr('clip-rule', geom.fillRule) : ''}/>`
    registerDef(bucket, clip.id, `<clipPath${attr('id', clip.id)}>${shape}</clipPath>`)
    return `<g${attr('clip-path', `url(#${clip.id})`)}>${inner}</g>`
  }

  function resolveSinglePaint(
    paint: Paint,
    bucket: string[],
    fallbackId: string,
    variant: 'both' | 'glass' | 'flat',
  ): ResolvedFill {
    if (typeof paint === 'string') return { fill: paint }
    if (paint.kind === 'solid') {
      return {
        fill: paint.color,
        ...(paint.opacity !== undefined && paint.opacity < 1 ? { opacity: paint.opacity } : {}),
      }
    }
    const id = paint.id ?? fallbackId
    let stopsHref: string | undefined
    if (paint.kind === 'radial' && paint.stopsFrom !== undefined) {
      const from = fit.paints?.[paint.stopsFrom]
      if (typeof from !== 'object' || from.kind === 'solid' || from.id === undefined) {
        throw new Error(
          `${scene.id}: stopsFrom "${paint.stopsFrom}" must name a fit gradient with an explicit id`,
        )
      }
      stopsHref = from.id
    }
    registerDef(bucket, id, serializeGradient(paint, id, variant, stopsHref))
    return {
      fill: `url(#${id})`,
      ...(paint.opacity !== undefined && paint.opacity < 1 ? { opacity: paint.opacity } : {}),
    }
  }

  function resolveVariantFillAttrs(
    vp: VariantPaint,
    bucket: string[],
    baseId: string,
    context: string,
  ): string {
    if (!isVariantSplit(vp)) {
      const p = resolvePaintSource(vp, fit, context)
      const r = resolveSinglePaint(p, bucket, baseId, 'both')
      return attr('fill', r.fill) + attr('fill-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined)
    }
    const gPaint = resolveGlassPaint(vp, fit, `${context} (glass)`)
    const fPaint = resolvePaintSource(vp.flat, fit, `${context} (flat)`)
    const g = resolveSinglePaint(gPaint, bucket, baseId, 'glass')
    const f = resolveSinglePaint(fPaint, bucket, `${baseId}-flat`, 'flat')
    let out = attr('fill', g.fill)
    if (g.opacity !== undefined) out += attr('fill-opacity', fmtNum(g.opacity))
    if (f.fill !== g.fill) out += attr('data-flat-fill', f.fill)
    if (f.opacity !== g.opacity) {
      out += attr('data-flat-fill-opacity', f.opacity !== undefined ? fmtNum(f.opacity) : '')
    }
    return out
  }

  function compileShape(
    shape: ShapeNode,
    bucket: string[],
    baseId: string,
    context: string,
  ): string {
    const fillAttrs = resolveVariantFillAttrs(shape.fill, bucket, baseId, context)
    const variantAttr =
      shape.variant && shape.variant !== 'both' ? attr('data-variant', shape.variant) : ''
    let transform = attr('transform', formatTransform(shape.transform))
    if (shape.flatTransform !== undefined) {
      transform += attr('data-flat-transform', formatTransform(shape.flatTransform ?? undefined) ?? '')
    }
    let stroke = ''
    if (shape.stroke) {
      const p = resolvePaintSource(shape.stroke.paint, fit, `${context} (stroke)`)
      const r = resolveSinglePaint(p, bucket, `${baseId}-stroke`, 'both')
      stroke =
        attr('stroke', r.fill) +
        attr('stroke-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined) +
        attr('stroke-width', fmtNum(shape.stroke.width)) +
        attr('stroke-linecap', shape.stroke.lineCap) +
        attr('stroke-linejoin', shape.stroke.lineJoin)
    }
    let extra = transform + stroke
    const geom = resolveOutline(glassGeometry(shape), derived, context)
    if ('circle' in geom) {
      return `<circle${fillAttrs}${circleAttrs(geom)}${extra}${variantAttr}/>`
    }
    if ('ellipse' in geom) {
      return `<ellipse${fillAttrs}${ellipseAttrs(geom)}${extra}${variantAttr}/>`
    }
    if ('rectElement' in shape) {
      if (shape.overlays?.length) throw new Error(`${context}: overlays cannot combine with rectElement`)
      const [x, y, w, h] = shape.rectElement.map(fmtNum)
      const ruleAttr = shape.fillRule === 'evenodd' ? attr('fill-rule', 'evenodd') : ''
      return `<rect${fillAttrs}${ruleAttr} x="${x}" y="${y}" width="${w}" height="${h}"${extra}${variantAttr}/>`
    }
    const ruleAttr = geom.fillRule !== 'nonzero' ? attr('fill-rule', geom.fillRule) : ''
    if (shape.overlays?.length) {
      if (
        ('d' in shape && shape.cutouts?.length) ||
        shape.flatD !== undefined ||
        shape.flatTransform !== undefined
      ) {
        throw new Error(`${context}: overlays cannot combine with cutouts, flatD or flatTransform`)
      }
      const geomId = `${baseId}-geometry`
      registerDef(bucket, geomId, `<path id="${escapeAttr(geomId)}"${ruleAttr}${attr('d', geom.d)}${transform}/>`)
      const href = ` href="#${escapeAttr(geomId)}"`
      const uses = shape.overlays.map((src, i, paints) => {
        const r = resolveSinglePaint(
          resolvePaintSource(src, fit, `${context} (overlay ${i + 1})`),
          bucket,
          `${baseId}-overlay-${i + 1}`,
          'both',
        )
        const opacity = attr('fill-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined)
        // Stroke the finished shape once. A stroke on the shared path would repeat on every fill.
        const edge = i === paints.length - 1 ? stroke : ''
        return `<use${href}${attr('fill', r.fill)}${opacity}${edge}${variantAttr}/>`
      })
      return `<use${href}${fillAttrs}${variantAttr}/>${uses.join('')}`
    }
    if ('d' in shape && shape.cutouts?.length) {
      const flatRule = shape.fillRule === 'evenodd' ? 'evenodd' : ''
      const paths = shape.cutouts.map(({ fill, d }) => `<path${attr('fill', fill)}${attr('d', d)}/>`).join('')
      return (
        `<path${fillAttrs}${ruleAttr}${attr('d', geom.d)}${extra}${variantAttr}` +
        `${attr('data-flat-d', shape.d)}${attr('data-flat-fill-rule', flatRule)}/>` +
        `<g opacity="0" data-flat-opacity=""${variantAttr}>${paths}</g>`
      )
    }
    if (shape.flatD !== undefined) extra += attr('data-flat-d', shape.flatD)
    return `<path${fillAttrs}${ruleAttr}${attr('d', geom.d)}${extra}${variantAttr}/>`
  }

  const body: string[] = []

  // 1. Plate (full-bleed 32x32 background)
  const plateAttrs = resolveVariantFillAttrs(
    scene.plate,
    paintDefs,
    `${scene.id}-plate`,
    `${scene.id}/plate`,
  )
  body.push(`<path${plateAttrs} d="M0 0h32v32H0z"/>`)

  // 2. Scene items in paint order
  let materialIndex = 0
  for (const item of scene.items) {
    if (item.kind === 'layer') {
      compileLayer(item)
    } else if (item.kind === 'artwork') {
      const text = assets[item.file]
      if (text === undefined) throw new Error(`${scene.id}: artwork file "${item.file}" was not loaded`)
      const artwork = item.roundStrokes ? applyRoundStrokes(text, item.roundStrokes) : text
      const { rootAttrs, inner } = inlineArtwork(artwork, item.idPrefix, item.dropFilters)
      const variantAttr = item.variant && item.variant !== 'both' ? attr('data-variant', item.variant) : ''
      body.push(`<g${variantAttr}${attr('transform', formatTransform(item.transform))}${rootAttrs}>${inner}</g>`)
    } else {
      body.push(compileGroup(item))
    }
  }
  for (const [id, flatOnly] of artworkFilters) {
    const spec = fit.filters?.[id]
    if (!spec) throw new Error(`${scene.id}: filter "${id}" is missing from fit.filters`)
    registerDef(groupDefs, id, serializeArtworkFilter(id, spec, flatOnly))
  }

  function compileLayer(layer: LayerNode): void {
    const ctx = `${scene.id}/layer:${layer.id}`
    const effects = layer.effects ?? {}
    const hasMaterialArtwork = effects.shadow || effects.fade
    const hasGlassMaterial = hasMaterialArtwork || effects.rim
    const n = hasGlassMaterial ? ++materialIndex : 0
    const layerFit = fit.layers?.[layer.id]

    let shapesMarkup = layer.shapes
      .map((s, i) => {
        const suffix = layer.shapes.length > 1 ? `-${i + 1}` : ''
        return compileShape(s, paintDefs, `${scene.id}-${layer.id}${suffix}`, `${ctx}/shape[${i}]`)
      })
      .join('')
    if (layer.clip) shapesMarkup = wrapClip(layer.clip, shapesMarkup, paintDefs, ctx)
    if (layer.mask) {
      registerDef(paintDefs, layer.mask.id, serializeMaskDef(layer.mask, derived, 'both', ctx, layerHref))
      shapesMarkup = `<g${attr('mask', `url(#${layer.mask.id})`)}>${shapesMarkup}</g>`
    }

    const transformStr = formatTransform(layer.transform)
    const opacityStr =
      layer.opacity !== undefined && layer.opacity < 1 ? fmtNum(layer.opacity) : undefined
    // localEffects: shadow and fade sit inside the layer transform (fit values in layer units).
    const local = Boolean(layer.localEffects && transformStr && hasMaterialArtwork)
    const innerTransform = local ? undefined : transformStr
    const artworkId = hasMaterialArtwork
      ? `${scene.id}-material-${n}-layer`
      : `${scene.id}-${layer.id}-edge-layer`
    let artwork =
      layer.groupId || opacityStr || innerTransform
        ? `<g${attr('id', layer.groupId)}${attr('opacity', opacityStr)}${attr('transform', innerTransform)}>${shapesMarkup}</g>`
        : shapesMarkup

    if (effects.fade) {
      if (!layerFit?.fade) throw new Error(`${ctx}: effects.fade is enabled but fit.layers.${layer.id}.fade is missing`)
      const prefix = `${scene.id}-material-${n}`
      registerDef(materialDefs, `${prefix}-fade`, serializeFadeDefs(prefix, layerFit.fade))
      usedIds.add(`${prefix}-mask`)
    }

    if (effects.shadow) {
      if (!layerFit?.shadow) throw new Error(`${ctx}: effects.shadow is enabled but fit.layers.${layer.id}.shadow is missing`)
      const filterId = `${scene.id}-material-${n}-shadow`
      registerDef(materialDefs, filterId, serializeShadowFilter(filterId, layerFit.shadow))
      body.push(
        `<use href="#${escapeAttr(artworkId)}"${attr('transform', local ? transformStr : undefined)} filter="url(#${escapeAttr(filterId)})" data-variant="glass"/>`,
      )
    }

    if (hasMaterialArtwork) {
      if (!local) layerGroupIds.set(layer.id, artworkId)
      artwork = `<g id="${escapeAttr(artworkId)}">${artwork}</g>`
    } else if (effects.translucentEdge) {
      artwork = `<g id="${escapeAttr(artworkId)}" data-flat-id="">${artwork}</g>`
    }
    if (effects.fade) {
      artwork = `<g${attr('transform', local ? transformStr : undefined)} mask="url(#${escapeAttr(`${scene.id}-material-${n}-mask`)})" data-flat-mask="">${artwork}</g>`
    } else if (local) {
      artwork = `<g${attr('transform', transformStr)}>${artwork}</g>`
    }
    body.push(artwork)

    if (effects.translucentEdge) {
      // S × (1 − shifted blur(S)), using the artwork's pre-fade alpha S.
      // Tint the inset before the hard specular rim is painted.
      const edge = layerFit?.translucentEdge
      if (!edge) throw new Error(`${ctx}: effects.translucentEdge is enabled but fit.layers.${layer.id}.translucentEdge is missing`)
      const prefix = `${scene.id}-${layer.id}-edge`
      const filterId = `${prefix}-filter`
      const maskId = `${prefix}-mask`
      const [x, y, width, height] = viewBox.trim().split(/[\s,]+/).map(Number)
      const bounds = ` x="${x}" y="${y}" width="${width}" height="${height}"`
      const blur = `<feGaussianBlur in="SourceAlpha" stdDeviation="${fmtNum(edge.sigma)}" result="blur"/>`
      const offset = edge.dy ? `<feOffset in="blur" dy="${fmtNum(edge.dy)}" result="shift"/>` : ''
      registerDef(materialDefs, filterId,
        `<filter${attr('id', filterId)} filterUnits="userSpaceOnUse"${bounds}>${blur}${offset}` +
        `<feComposite in="SourceAlpha" in2="${offset ? 'shift' : 'blur'}" operator="out"/></filter>`,
      )
      const ref = `<use${attr('href', `#${artworkId}`)}${attr('transform', local ? transformStr : undefined)}/>`
      registerDef(materialDefs, maskId,
        `<mask${attr('id', maskId)} maskUnits="userSpaceOnUse" mask-type="alpha"${bounds}>` +
        `<g${attr('filter', `url(#${filterId})`)}>${ref}</g></mask>`,
      )
      const paint = resolveSinglePaint(edge.paint, materialDefs, `${prefix}-paint`, 'glass')
      body.push(
        `<rect${bounds}${attr('fill', paint.fill)}` +
        `${attr('fill-opacity', paint.opacity === undefined ? undefined : fmtNum(paint.opacity))}` +
        `${attr('mask', `url(#${maskId})`)} data-variant="glass"/>`,
      )
    }

    if (effects.rim) {
      const rimFit = layerFit?.rim
      if (!rimFit) throw new Error(`${ctx}: effects.rim is enabled but fit.layers.${layer.id}.rim is missing`)
      const derivedRim = derived.rims?.[layer.id]
      if (!derivedRim) throw new Error(`${ctx}: effects.rim is enabled but derived.rims.${layer.id} is missing`)
      const rimId = `${scene.id}-specular-${n}`
      const rimPaths: string[] = []
      if (rimFit.shade !== null && rimFit.shade !== undefined && derivedRim.shade) {
        const r = resolveSinglePaint(rimFit.shade, rimDefs, `${rimId}-shade`, 'glass')
        const fr = derivedRim.shade.fillRule ?? 'evenodd'
        rimPaths.push(
          `<path${attr('fill', r.fill)}${attr('fill-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined)}${fr !== 'nonzero' ? attr('fill-rule', fr) : ''}${attr('d', derivedRim.shade.d)}/>`,
        )
      }
      const regionIds = typeof effects.rim === 'object' ? (effects.rim.backdropRegions ?? []) : []
      regionIds.forEach((regionId, i) => {
        const regionPaint = rimFit.shadeRegions?.[regionId]
        const regionPath = derivedRim.shadeRegions?.[regionId]
        if (regionPaint !== null && regionPaint !== undefined && regionPath) {
          const r = resolveSinglePaint(regionPaint, rimDefs, `${rimId}-region-${i + 1}-shade`, 'glass')
          const fr = regionPath.fillRule ?? 'evenodd'
          rimPaths.push(
            `<path${attr('fill', r.fill)}${attr('fill-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined)}${fr !== 'nonzero' ? attr('fill-rule', fr) : ''}${attr('d', regionPath.d)}/>`,
          )
        }
      })
      function appendImportedBand(pathKey: string, paint: Paint | undefined, suffix: string): void {
        if (paint === undefined) throw new Error(`${ctx}: missing paint for rim band "${pathKey}"`)
        const { d, defaultFillRule } = resolveGeometry({ derived: pathKey }, derived, ctx)
        const r = resolveSinglePaint(paint, rimDefs, `${rimId}-${suffix}`, 'glass')
        const rule = defaultFillRule ?? 'evenodd'
        rimPaths.push(
          `<path${attr('fill', r.fill)}${attr('fill-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined)}${rule !== 'nonzero' ? attr('fill-rule', rule) : ''}${attr('d', d)}/>`,
        )
      }
      const rim = typeof effects.rim === 'object' ? effects.rim : undefined
      if (rim?.insideShade) appendImportedBand(rim.insideShade, rimFit.insideShade, 'inside')
      if (rimFit.light !== null && rimFit.light !== undefined && derivedRim.light) {
        const lightPaints: readonly Paint[] = Array.isArray(rimFit.light)
          ? rimFit.light
          : [rimFit.light as Paint]
        const lightPaths: readonly DerivedPath[] = Array.isArray(derivedRim.light)
          ? derivedRim.light
          : [derivedRim.light as DerivedPath]
        if (lightPaints.length !== lightPaths.length) {
          throw new Error(
            `${ctx}: fit rim.light has ${lightPaints.length} paint(s) but derived rim.light has ${lightPaths.length} path(s)`,
          )
        }
        lightPaints.forEach((paint, i) => {
          const r = resolveSinglePaint(paint, rimDefs, `${rimId}-light`, 'glass')
          const fr = lightPaths[i].fillRule ?? 'evenodd'
          rimPaths.push(
            `<path${attr('fill', r.fill)}${attr('fill-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined)}${fr !== 'nonzero' ? attr('fill-rule', fr) : ''}${attr('d', lightPaths[i].d)}/>`,
          )
        })
      }
      if (rim?.edgeLight) appendImportedBand(rim.edgeLight, rimFit.edgeLight, 'edge-light')
      if (rimPaths.length) {
        body.push(`<g id="${escapeAttr(rimId)}" data-variant="glass">${rimPaths.join('')}</g>`)
      }
    }
  }

  function compileGroup(group: MaskedGroupNode): string {
    const ctx = `${scene.id}/group:${group.id ?? 'anon'}`
    let inner = (group.children ?? group.shapes)
      .map((child, i) =>
        'kind' in child
          ? compileGroup(child)
          : compileShape(child, groupDefs, `${scene.id}-g${++autoId}`, `${ctx}/shape[${i}]`),
      )
      .join('')
    if (group.blur) {
      const blur = group.id && fit.groups?.[group.id]?.blur
      if (!blur) throw new Error(`${ctx}: blur is enabled but fit.groups.${group.id ?? '<missing id>'}.blur is missing`)
      const id = `${group.id}-blur`
      const [x, y, width, height] = (blur.bounds ?? [0, 0, 32, 32]).map(fmtNum)
      registerDef(
        groupDefs,
        id,
        `<filter id="${escapeAttr(id)}" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${width}" height="${height}"` +
          `${attr('color-interpolation-filters', blur.colorInterpolation)}><feGaussianBlur stdDeviation="${fmtNum(blur.sigma)}"/></filter>`,
      )
      inner = `<g${attr('filter', `url(#${id})`)}>${inner}</g>`
    }
    if (group.clip) inner = wrapClip(group.clip, inner, groupDefs, ctx)
    if (group.mask) {
      if (isMaskSplit(group.mask)) {
        const gMask = group.mask.glass
        const fMask = group.mask.flat
        if (gMask) registerDef(groupDefs, gMask.id, serializeMaskDef(gMask, derived, 'both', ctx, layerHref))
        if (fMask) registerDef(groupDefs, fMask.id, serializeMaskDef(fMask, derived, 'flat', ctx, layerHref))
        const maskAttr = gMask ? attr('mask', `url(#${gMask.id})`) : ''
        const flatMaskAttr = attr('data-flat-mask', fMask ? `url(#${fMask.id})` : '')
        inner = `<g${maskAttr}${flatMaskAttr}>${inner}</g>`
      } else {
        registerDef(groupDefs, group.mask.id, serializeMaskDef(group.mask, derived, 'both', ctx, layerHref))
        inner = `<g mask="url(#${escapeAttr(group.mask.id)})">${inner}</g>`
      }
    }

    const transformStr = formatTransform(group.transform)
    const flatIdAttr =
      group.flatId === null
        ? ' data-flat-id=""'
        : group.flatId !== undefined
          ? attr('data-flat-id', group.flatId)
          : ''
    const variantAttr =
      group.variant && group.variant !== 'both' ? attr('data-variant', group.variant) : ''
    const filterAttrs = compileGroupFilter(group.filter)
    return `<g${attr('id', group.id)}${attr('transform', transformStr)}${flatIdAttr}${variantAttr}${filterAttrs}>${inner}</g>`
  }

  function compileGroupFilter(filter: MaskedGroupNode['filter']): string {
    if (!filter) return ''
    const glass = typeof filter === 'string' ? filter : filter.glass
    const flat = typeof filter === 'string' ? filter : filter.flat
    if (glass) artworkFilters.set(glass, false)
    if (flat && !artworkFilters.has(flat)) artworkFilters.set(flat, true)
    return (
      attr('filter', glass ? `url(#${glass})` : undefined) +
      (glass !== flat ? attr('data-flat-filter', flat ? `url(#${flat})` : '') : '')
    )
  }

  const allDefs = [...paintDefs, ...materialDefs, ...rimDefs, ...groupDefs]
  const defsMarkup = allDefs.length ? `<defs>${allDefs.join('')}</defs>` : ''

  return `${GENERATED_COMMENT}\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeAttr(viewBox)}">${defsMarkup}${body.join('')}</svg>\n`
}
