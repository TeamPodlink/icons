#!/usr/bin/env node
/**
 * Derive geometric paths for scene-source platforms using CanvasKit PathOps.
 *
 * This is the ONLY scene-pipeline step that imports canvaskit-wasm.
 *
 * Usage:
 *   node pipeline/scene/derive.ts --only <id>
 */

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CanvasKit, Path } from 'canvaskit-wasm'
import { CHECK, bitmap, buildBands, mul, parseTransform, pathOp, xform } from '../specular-flat/bands.mjs'
import { compactPath } from '../specular-flat/compact.mjs'
import { loadSceneInputs } from './compile.ts'
import { formatTransform, resolveGlassPaint, resolveOutline } from './compiler.ts'
import { glassGeometry } from './types.ts'
import {
  computeDerivedKey,
  DERIVER_VERSION,
  findMaskLayer,
  findSceneShape,
  rimBackdropRegionIds,
  rimTargetShapes,
} from './key.ts'
import type {
  DerivedData,
  DerivedPath,
  DerivedRim,
  FitData,
  LayerNode,
  MaskSpec,
  Paint,
  RimFit,
  Scene,
  ShapeStroke,
} from './types.ts'

type MaskType = NonNullable<MaskSpec['maskType']>
const IDENTITY = [1, 0, 0, 1, 0, 0]

async function initCanvasKitDirect() {
  const CanvasKitInit = (await import('canvaskit-wasm/full')).default
  const ckPath = import.meta.resolve('canvaskit-wasm/full')
  const binDir = new URL('.', ckPath).pathname
  return CanvasKitInit({ locateFile: (file: string) => binDir + file })
}

function outlinePath(ck: CanvasKit, outline: ReturnType<typeof resolveOutline>, context: string): Path {
  if ('circle' in outline) {
    const builder = new ck.PathBuilder()
    const path = builder.addCircle(...outline.circle).detach()
    builder.delete()
    return path
  }
  if ('ellipse' in outline) {
    const [cx, cy, rx, ry] = outline.ellipse
    const builder = new ck.PathBuilder()
    const path = builder.addOval(ck.LTRBRect(cx - rx, cy - ry, cx + rx, cy + ry)).detach()
    builder.delete()
    return path
  }
  const path = ck.Path.MakeFromSVGString(outline.d)
  if (!path) throw new Error(`${context}: failed to parse SVG path`)
  path.setFillType(outline.fillRule === 'evenodd' ? ck.FillType.EvenOdd : ck.FillType.Winding)
  return path
}

function strokeOptions(ck: CanvasKit, stroke: ShapeStroke) {
  const capMap = {
    butt: ck.StrokeCap.Butt,
    round: ck.StrokeCap.Round,
    square: ck.StrokeCap.Square,
  } as const
  const joinMap = {
    miter: ck.StrokeJoin.Miter,
    round: ck.StrokeJoin.Round,
    bevel: ck.StrokeJoin.Bevel,
  } as const
  return {
    width: stroke.width,
    miter_limit: 4,
    precision: 4,
    cap: capMap[stroke.lineCap ?? 'butt'],
    join: joinMap[stroke.lineJoin ?? 'miter'],
  }
}

/** Check whether a paint produces visible coverage (for masks and rim silhouettes). */
function paintsCoverage(ck: CanvasKit, fit: FitData, paint: Paint, maskType: MaskType): boolean {
  if (typeof paint !== 'string') {
    if ((paint.opacity ?? 1) <= 0) return false
    if (paint.kind === 'solid') return paintsCoverage(ck, fit, paint.color, maskType)
    const stops =
      paint.kind === 'radial' && paint.stopsFrom !== undefined
        ? (() => {
            const from = fit.paints?.[paint.stopsFrom]
            return typeof from === 'object' && from.kind !== 'solid' ? (from.stops ?? []) : []
          })()
        : (paint.stops ?? [])
    return stops.some(([, color, opacity = 1]) => opacity > 0 && paintsCoverage(ck, fit, color, maskType))
  }
  const color = paint.trim().toLowerCase()
  if (color === 'none' || color === 'transparent') return false
  if (color === 'black') return maskType === 'alpha'
  if (!/^(#|rgba?\([^)]*,)/.test(color)) return true
  const [r, g, b, a] = ck.parseColorString(color)
  return a > 0 && (maskType === 'alpha' || r > 0 || g > 0 || b > 0)
}

function buildLayerSilhouette(
  ck: CanvasKit,
  scene: Scene,
  layer: LayerNode,
  fit: FitData,
  derived: DerivedData,
  parent = IDENTITY,
  maskType?: MaskType,
): Path {
  const context = `${scene.id}/layer:${layer.id}`
  const transform = mul(parent, parseTransform(formatTransform(layer.transform)))
  let silhouette = new ck.Path()

  function combine(path: Path, matrix: number[], op: 'Union' | 'Intersect') {
    const transformed = xform(ck, path, matrix)
    const result = pathOp(ck, silhouette, transformed, op)
    silhouette.delete()
    transformed.delete()
    silhouette = result
  }

  const shapes = maskType
    ? layer.shapes.filter((shape) => shape.variant !== 'flat').map(glassGeometry)
    : rimTargetShapes(layer)
  if (maskType && layer.opacity === 0) return silhouette
  const coverageMode: MaskType = maskType ?? 'alpha'
  for (const shape of shapes) {
    const raw = outlinePath(ck, resolveOutline(shape, derived, context), context)
    const matrix = mul(transform, parseTransform(formatTransform(shape.transform)))
    if (paintsCoverage(ck, fit, resolveGlassPaint(shape.fill, fit, context), coverageMode)) {
      combine(raw, matrix, 'Union')
    }
    const stroke = shape.stroke
    if (stroke && stroke.width > 0 && paintsCoverage(ck, fit, resolveGlassPaint(stroke.paint, fit, context), coverageMode)) {
      const outline = raw.makeStroked(strokeOptions(ck, stroke))
      if (!outline) throw new Error(`${context}: failed to outline stroke`)
      combine(outline, matrix, 'Union')
      outline.delete()
    }
    raw.delete()
  }
  if (layer.clip) {
    const clip = outlinePath(ck, resolveOutline(layer.clip.shape, derived, context), context)
    combine(clip, transform, 'Intersect')
    clip.delete()
  }
  if (layer.mask) {
    const mask = layer.mask
    const type = mask.maskType ?? 'luminance'
    const coverage =
      'layer' in mask
        ? buildLayerSilhouette(ck, scene, findMaskLayer(scene, layer, mask.layer), fit, derived, transform, type)
        : paintsCoverage(ck, fit, mask.shape.fill ?? '#000', type)
          ? outlinePath(ck, resolveOutline(mask.shape, derived, context), context)
          : new ck.Path()
    combine(coverage, 'layer' in mask ? IDENTITY : transform, 'Intersect')
    coverage.delete()
    const bounds = outlinePath(ck, resolveOutline({ rect: mask.bounds }, derived, context), context)
    combine(bounds, transform, 'Intersect')
    bounds.delete()
  }
  return silhouette
}

/** Divide the outside shade band across overlapping backdrop regions, from front to back. */
function partitionShadeRegions(
  ck: any,
  band: any,
  regions: readonly { id: string; path: any }[],
): { base: any; regions: Record<string, any> } {
  const [left, top, right, bottom] = band.getBounds()
  const x0 = Math.floor(left * CHECK) - 1
  const y0 = Math.floor(top * CHECK) - 1
  const box = {
    x0,
    y0,
    w: Math.ceil(right * CHECK) - x0 + 1,
    h: Math.ceil(bottom * CHECK) - y0 + 1,
  }
  let remainder = band
  const pieces: Record<string, any> = {}
  for (const { id, path: region } of [...regions].reverse()) {
    const within = pathOp(ck, remainder, region, 'Intersect')
    if (within.isEmpty()) {
      within.delete()
      continue
    }
    const outside = pathOp(ck, remainder, region, 'Difference')
    const expected = bitmap(ck, remainder, box)
    const cover = bitmap(ck, region, box)
    const inPixels = bitmap(ck, within, box)
    const outPixels = bitmap(ck, outside, box)
    const partition = expected.map(
      (v: number, i: number) =>
        Number(v !== (inPixels[i] | outPixels[i])) ||
        (cover[i] ? outPixels[i] : inPixels[i]) ||
        (inPixels[i] && outPixels[i]),
    )
    for (let y = 1; y < box.h - 1; y++) {
      for (let x = 1; x < box.w - 1; x++) {
        const i = y * box.w + x
        if (
          partition[i] &&
          [-box.w, 0, box.w].every((row) => [-1, 0, 1].every((col) => partition[i + row + col]))
        ) {
          throw new Error(`backdrop region "${id}" disagrees with the bitmap check`)
        }
      }
    }
    pieces[id] = within
    if (remainder !== band) remainder.delete()
    remainder = outside
  }
  return { base: remainder, regions: pieces }
}

function toDerivedPath(ck: any, path: any, source: string, compact: RimFit['compact']): DerivedPath {
  return {
    d: compactPath(path.toSVGString(), compact),
    fillRule: path.getFillType() === ck.FillType.EvenOdd ? 'evenodd' : 'nonzero',
    source,
  }
}

function parseArgs(argv: string[]) {
  let only: string | null = null
  let replaceImported = false
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--only') only = argv[++i] ?? null
    else if (argv[i] === '--replace-imported') replaceImported = true
    else throw new Error(`unknown argument: ${argv[i]}`)
  }
  if (!only) throw new Error('usage: node pipeline/scene/derive.ts --only <id>')
  return { only, replaceImported }
}

async function main() {
  const { only, replaceImported } = parseArgs(process.argv.slice(2))
  const { dir, scene, fit, derived: existing } = await loadSceneInputs(only)
  // Imported rims were fitted by hand or by other tools; regenerating them shifts pixels.
  const imported = Object.entries(existing.rims ?? {}).filter(([, rim]) =>
    JSON.stringify(rim).includes('(imported'),
  )
  if (imported.length && !replaceImported) {
    throw new Error(
      `${only}: rims ${imported.map(([id]) => id).join(', ')} are imported; ` +
        'pass --replace-imported to regenerate them (re-check RMSE against the Liquid Glass render)',
    )
  }
  const derivedPath = join(dir, 'derived.json')

  const ck = await initCanvasKitDirect()
  const rims: Record<string, DerivedRim> = {}

  for (const item of scene.items) {
    if (item.kind !== 'layer' || !item.effects?.rim) continue
    const rimFit = fit.layers?.[item.id]?.rim ?? {}
    const d = rimFit.d ?? 0.125
    const e = rimFit.e ?? d / 2
    const maxMiss = rimFit.maxMiss ?? 12

    const S = buildLayerSilhouette(ck, scene, item, fit, existing)
    const options = { name: `${only}/${item.id}`, d, e, maxMiss }
    const { shade, light } = buildBands(ck, S, options)
    const entry: DerivedRim = {}
    const source = `specular-flat/bands (generated, ${DERIVER_VERSION})`
    const regionIds = rimBackdropRegionIds(item)

    if (regionIds.length) {
      const regionPaths = regionIds.map((regionId) => {
        const ref = findSceneShape(scene, regionId)
        if (ref.shape.stroke) {
          // Expand the stroke in local coordinates. A hollow ring only shades
          // the painted band, and a transformed stroke scales with its owner.
          const layer: LayerNode = {
            kind: 'layer',
            id: regionId,
            transform: ref.transform,
            shapes: [ref.shape],
          }
          return { id: regionId, path: buildLayerSilhouette(ck, scene, layer, fit, existing) }
        }
        const context = `${only}/${item.id}/backdrop:${regionId}`
        const raw = outlinePath(ck, resolveOutline(ref.shape, existing, context), context)
        const matrix = parseTransform(formatTransform(ref.transform))
        const path = xform(ck, raw, mul(matrix, parseTransform(formatTransform(ref.shape.transform))))
        raw.delete()
        return { id: regionId, path }
      })
      const partitioned = partitionShadeRegions(ck, shade, regionPaths)
      if (rimFit.shade !== null && !partitioned.base.isEmpty()) {
        entry.shade = toDerivedPath(ck, partitioned.base, source, rimFit.compact)
      }
      const shadeRegions: Record<string, DerivedPath> = {}
      for (const regionId of regionIds) {
        const rp = partitioned.regions[regionId]
        if (rp && rimFit.shadeRegions?.[regionId] !== null) {
          shadeRegions[regionId] = toDerivedPath(ck, rp, source, rimFit.compact)
        }
      }
      if (Object.keys(shadeRegions).length) {
        entry.shadeRegions = shadeRegions
      }
      if (partitioned.base !== shade) partitioned.base.delete()
      for (const rp of Object.values(partitioned.regions)) rp.delete()
      for (const r of regionPaths) r.path.delete()
    } else if (rimFit.shade !== null) {
      entry.shade = toDerivedPath(ck, shade, source, rimFit.compact)
    }

    let lightLen = 0
    if (Array.isArray(rimFit.light)) {
      // Each imported pass has its own contour, which a paint list alone cannot recover.
      const passes = existing.rims?.[item.id]?.light
      if (!Array.isArray(passes) || passes.length !== rimFit.light.length) {
        throw new Error(`${only}/${item.id}: missing fitted light band geometry`)
      }
      entry.light = passes
      lightLen = passes.reduce((bytes, pass) => bytes + pass.d.length, 0)
    } else if (rimFit.light !== null) {
      const lightEntry = toDerivedPath(ck, light, source, rimFit.compact)
      entry.light = lightEntry
      lightLen = lightEntry.d.length
    }
    rims[item.id] = entry
    S.delete()
    shade.delete()
    light.delete()
    const regionInfo = entry.shadeRegions
      ? ', regions ' +
        Object.entries(entry.shadeRegions)
          .map(([k, v]) => `${k} ${v.d.length} B`)
          .join(', ')
      : ''
    console.log(
      `derived ${only}/${item.id}: shade ${entry.shade?.d.length ?? 0} B${regionInfo}, light ${lightLen} B`,
    )
  }

  const nextDerived: DerivedData = {
    key: computeDerivedKey(scene, fit, DERIVER_VERSION, existing),
    deriverVersion: DERIVER_VERSION,
    ...(Object.keys(rims).length ? { rims } : {}),
    ...(existing.paths ? { paths: existing.paths } : {}),
  }

  writeFileSync(derivedPath, JSON.stringify(nextDerived, null, 2) + '\n')
  console.log(`wrote platforms/${only}/derived.json (key ${nextDerived.key.slice(0, 12)})`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
