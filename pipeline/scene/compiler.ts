/**
 * Pure string compiler: compile(scene, fit, derived) -> icon.svg string.
 *
 * Emits both variants in one SVG using the existing marker convention
 * (data-variant="glass", data-variant="flat", data-flat-*) so packages/icons'
 * variant pipeline works unchanged. Zero CanvasKit / DOM / filesystem imports.
 */

import { glassGeometry } from './types.ts'
import type {
  CircleGeometry,
  ClipSpec,
  DerivedData,
  DerivedPath,
  FadeFit,
  FitData,
  FitPaintRef,
  LayerNode,
  LinearGradientPaint,
  MaskedGroupNode,
  MaskSpec,
  Paint,
  PaintSource,
  PathGeometry,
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
  if (src.id !== undefined && typeof found === 'object' && found.kind === 'linear') {
    return { ...found, id: src.id }
  }
  return found
}

function resolveGeometry(
  geom: PathGeometry,
  derived: DerivedData,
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

function serializeLinearGradient(
  grad: LinearGradientPaint,
  id: string,
  variant: 'both' | 'glass' | 'flat',
): string {
  const units = grad.units ?? 'userSpaceOnUse'
  const vAttr = variant === 'flat' ? ' data-variant="flat"' : ''
  const uAttr = units === 'userSpaceOnUse' ? ' gradientUnits="userSpaceOnUse"' : ''
  const stops = grad.stops
    .map(([offset, color, opacity], i) => {
      const oAttr = i === 0 && offset === 0 ? '' : ` offset="${fmtNum(offset)}"`
      const cAttr = ` stop-color="${escapeAttr(color)}"`
      const opAttr =
        opacity !== undefined && opacity < 1 ? ` stop-opacity="${fmtNum(opacity)}"` : ''
      return `<stop${oAttr}${cAttr}${opAttr}/>`
    })
    .join('')
  return (
    `<linearGradient id="${escapeAttr(id)}"${vAttr}` +
    ` x1="${fmtNum(grad.x1)}" y1="${fmtNum(grad.y1)}"` +
    ` x2="${fmtNum(grad.x2)}" y2="${fmtNum(grad.y2)}"${uAttr}>` +
    `${stops}</linearGradient>`
  )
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
  return (
    `<linearGradient id="${escapeAttr(fadeId)}" gradientUnits="userSpaceOnUse"` +
    ` x1="0" x2="0" y1="${fmtNum(fade.y1)}" y2="${fmtNum(fade.y2)}">${stops}</linearGradient>` +
    `<mask id="${escapeAttr(maskId)}" maskUnits="userSpaceOnUse" x="0" y="0" width="32" height="32"${styleAttr}>` +
    `<rect width="32" height="32" fill="url(#${escapeAttr(fadeId)})"/></mask>`
  )
}

function serializeShadowFilter(filterId: string, shadow: ShadowFit): string {
  if (shadow.kind === 'chromatic') {
    const [x, y, width, height] = shadow.bounds.map(fmtNum)
    const k = fmtNum(shadow.rgbScale)
    const alpha = fmtNum(shadow.opacity)
    return (
      `<filter id="${escapeAttr(filterId)}" x="${x}%" y="${y}%" width="${width}%" height="${height}%"` +
      ' color-interpolation-filters="sRGB">' +
      `<feGaussianBlur in="SourceGraphic" stdDeviation="${fmtNum(shadow.sigma)}"/>` +
      `<feOffset dy="${fmtNum(shadow.dy)}"/>` +
      `<feColorMatrix values="${k} 0 0 0 0 0 ${k} 0 0 0 0 0 ${k} 0 0 0 0 0 ${alpha} 0"/></filter>`
    )
  }
  const [x, y, width, height] = shadow.bounds ?? [-8, -8, 48, 48]
  const color = shadow.color ?? '#000'
  const head =
    `<filter id="${escapeAttr(filterId)}" filterUnits="userSpaceOnUse"` +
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
      `<feComposite in="c" in2="o" operator="in"/></filter>`
    )
  }
  return (
    head +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${fmtNum(shadow.sigma)}" result="b"/>` +
    `<feOffset in="b" dy="${fmtNum(shadow.dy)}" result="o"/>` +
    `<feFlood flood-color="${escapeAttr(color)}" flood-opacity="${fmtNum(shadow.opacity)}" result="c"/>` +
    `<feComposite in="c" in2="o" operator="in"/></filter>`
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

export function compile(scene: Scene, fit: FitData, derived: DerivedData): string {
  const viewBox = scene.viewBox ?? '0 0 32 32'

  // Group defs cleanly into canonical sections:
  // 1. artwork fills, clips, and layer masks (plate + layer paints)
  // 2. material effects (fade, mask, shadow per glass layer)
  // 3. specular rim paints (shade, light per glass layer)
  // 4. masked-group paints, blurs, clips & masks (e.g. refraction)
  const paintDefs: string[] = []
  const materialDefs: string[] = []
  const rimDefs: string[] = []
  const groupDefs: string[] = []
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
    let shape: string
    if ('circle' in clip.shape) {
      shape = `<circle${circleAttrs(clip.shape)}/>`
    } else {
      const geom = resolveGeometry(clip.shape, derived, `${context}/clip:${clip.id}`)
      const rule = clip.shape.fillRule ?? geom.defaultFillRule
      shape = `<path${attr('d', geom.d)}${rule && rule !== 'nonzero' ? attr('clip-rule', rule) : ''}/>`
    }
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
    registerDef(bucket, id, serializeLinearGradient(paint, id, variant))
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
    const gPaint = resolvePaintSource(vp.glass, fit, `${context} (glass)`)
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
    let extra = attr('transform', formatTransform(shape.transform))
    if (shape.stroke) {
      const p = resolvePaintSource(shape.stroke.paint, fit, `${context} (stroke)`)
      const r = resolveSinglePaint(p, bucket, `${baseId}-stroke`, 'both')
      extra +=
        attr('stroke', r.fill) +
        attr('stroke-opacity', r.opacity !== undefined ? fmtNum(r.opacity) : undefined) +
        attr('stroke-width', fmtNum(shape.stroke.width))
    }
    if ('circle' in shape) {
      return `<circle${fillAttrs}${circleAttrs(shape)}${extra}${variantAttr}/>`
    }
    const glassShape = glassGeometry(shape)
    const geom = resolveGeometry(glassShape as PathGeometry, derived, context)
    const fillRule = glassShape.fillRule ?? geom.defaultFillRule
    const ruleAttr = fillRule && fillRule !== 'nonzero' ? attr('fill-rule', fillRule) : ''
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
    } else {
      compileGroup(item)
    }
  }

  function compileLayer(layer: LayerNode): void {
    const ctx = `${scene.id}/layer:${layer.id}`
    const effects = layer.effects ?? {}
    const hasGlassMaterial = Boolean(effects.shadow || effects.fade || effects.rim)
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
    let artwork =
      layer.groupId || opacityStr || transformStr
        ? `<g${attr('id', layer.groupId)}${attr('opacity', opacityStr)}${attr('transform', transformStr)}>${shapesMarkup}</g>`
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
        `<use href="#${escapeAttr(`${scene.id}-material-${n}-layer`)}" filter="url(#${escapeAttr(filterId)})" data-variant="glass"/>`,
      )
    }

    if (effects.shadow || effects.fade) {
      layerGroupIds.set(layer.id, `${scene.id}-material-${n}-layer`)
      artwork = `<g id="${escapeAttr(`${scene.id}-material-${n}-layer`)}">${artwork}</g>`
    }
    if (effects.fade) {
      artwork = `<g mask="url(#${escapeAttr(`${scene.id}-material-${n}-mask`)})" data-flat-mask="">${artwork}</g>`
    }
    body.push(artwork)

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

  function compileGroup(group: MaskedGroupNode): void {
    const ctx = `${scene.id}/group:${group.id ?? 'anon'}`
    const shapesMarkup = group.shapes
      .map((s, i) => compileShape(s, groupDefs, `${scene.id}-g${++autoId}`, `${ctx}/shape[${i}]`))
      .join('')

    let inner = shapesMarkup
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
    body.push(
      `<g${attr('id', group.id)}${attr('transform', transformStr)}${flatIdAttr}${variantAttr}>${inner}</g>`,
    )
  }

  const allDefs = [...paintDefs, ...materialDefs, ...rimDefs, ...groupDefs]
  const defsMarkup = allDefs.length ? `<defs>${allDefs.join('')}</defs>` : ''

  return `${GENERATED_COMMENT}\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escapeAttr(viewBox)}">${defsMarkup}${body.join('')}</svg>\n`
}
