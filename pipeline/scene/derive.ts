#!/usr/bin/env node
/**
 * Derive geometric paths for scene-source platforms using CanvasKit PathOps.
 *
 * This is the ONLY scene-pipeline step that imports canvaskit-wasm.
 *
 * Usage:
 *   node pipeline/scene/derive.ts --only <id>
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { CHECK, bitmap, buildBands, mul, pathOp, xform } from '../specular-flat/bands.mjs'
import { compactPath } from '../specular-flat/compact.mjs'
import {
  computeDerivedKey,
  DERIVER_VERSION,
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
  RimFit,
  Scene,
  ShapeNode,
  Transform,
  TransformSpec,
} from './types.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const PLATFORMS_DIR = join(ROOT, 'platforms')

async function initCanvasKitDirect() {
  const CanvasKitInit = (await import('canvaskit-wasm/full')).default
  const ckPath = import.meta.resolve('canvaskit-wasm/full')
  const binDir = new URL('.', ckPath).pathname
  return CanvasKitInit({ locateFile: (file: string) => binDir + file })
}

function transformToMatrix(spec: TransformSpec | undefined, context: string): number[] {
  let m = [1, 0, 0, 1, 0, 0]
  if (!spec) return m
  if (Array.isArray(spec)) {
    throw new Error(`${context}: derive.ts does not support multi-step transforms`)
  }
  const t = spec as Transform
  if (t.translate) {
    m = mul(m, [1, 0, 0, 1, t.translate[0], t.translate[1]])
  }
  if (t.rotate !== undefined) {
    const [deg, cx, cy] = Array.isArray(t.rotate) ? t.rotate : [t.rotate, 0, 0]
    const r = (deg * Math.PI) / 180
    const c = Math.cos(r)
    const s = Math.sin(r)
    const R = [c, s, -s, c, 0, 0]
    m = Array.isArray(t.rotate)
      ? mul(mul(mul(m, [1, 0, 0, 1, cx, cy]), R), [1, 0, 0, 1, -cx, -cy])
      : mul(m, R)
  }
  if (t.scale !== undefined) {
    const [sx, sy] = Array.isArray(t.scale) ? t.scale : [t.scale, t.scale]
    m = mul(m, [sx, 0, 0, sy, 0, 0])
  }
  if (t.matrix) {
    m = mul(m, [...t.matrix])
  }
  return m
}

function buildShapePath(
  ck: any,
  shape: ShapeNode,
  transform: TransformSpec | undefined,
  context: string,
) {
  if (shape.transform) {
    throw new Error(`${context}: derive.ts does not support shape transforms`)
  }
  if ('circle' in shape) {
    throw new Error(`${context}: derive.ts does not support circle geometry`)
  }
  let d: string
  if ('d' in shape) d = shape.d
  else if ('rect' in shape) {
    const [x, y, w, h] = shape.rect
    d = `M${x} ${y}h${w}v${h}h${-w}z`
  } else {
    throw new Error(`${context}: derived shapes cannot be used as rim silhouette input`)
  }
  const raw = ck.Path.MakeFromSVGString(d)
  if (!raw) throw new Error(`${context}: failed to parse SVG path`)
  raw.setFillType(shape.fillRule === 'evenodd' ? ck.FillType.EvenOdd : ck.FillType.Winding)
  const transformed = xform(ck, raw, transformToMatrix(transform, context))
  raw.delete()
  return transformed
}

function buildLayerSilhouette(ck: any, sceneId: string, layer: LayerNode) {
  const ctx = `${sceneId}/layer:${layer.id}`
  if (layer.clip) {
    throw new Error(`${ctx}: derive.ts does not support clips on rim layers`)
  }
  if (layer.mask) {
    throw new Error(`${ctx}: derive.ts does not support masks on rim layers`)
  }
  if (Array.isArray(layer.transform)) {
    throw new Error(`${ctx}: derive.ts does not support multi-step transforms`)
  }
  let S = new ck.Path()
  for (const shape of rimTargetShapes(layer)) {
    const transformed = buildShapePath(ck, shape, layer.transform, ctx)
    const union = ck.Path.MakeFromOp(S, transformed, ck.PathOp.Union)
    if (!union) throw new Error(`${ctx}: silhouette union failed`)
    S.delete()
    transformed.delete()
    S = union
  }
  return S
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
        v !== (inPixels[i] | outPixels[i]) ||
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
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--only') only = argv[++i] ?? null
    else throw new Error(`unknown argument: ${argv[i]}`)
  }
  if (!only) throw new Error('usage: node pipeline/scene/derive.ts --only <id>')
  return { only }
}

async function main() {
  const { only } = parseArgs(process.argv.slice(2))
  const dir = join(PLATFORMS_DIR, only)
  const scenePath = join(dir, 'scene.ts')
  if (!existsSync(scenePath)) throw new Error(`platforms/${only}/scene.ts not found`)

  const scene = ((await import(pathToFileURL(scenePath).href)) as { default: Scene }).default
  const fitPath = join(dir, 'fit.json')
  const fit: FitData = existsSync(fitPath)
    ? (JSON.parse(readFileSync(fitPath, 'utf8')) as FitData)
    : {}
  const derivedPath = join(dir, 'derived.json')
  const existing: Partial<DerivedData> = existsSync(derivedPath)
    ? (JSON.parse(readFileSync(derivedPath, 'utf8')) as Partial<DerivedData>)
    : {}

  const ck = await initCanvasKitDirect()
  const rims: Record<string, DerivedRim> = {}

  for (const item of scene.items) {
    if (item.kind !== 'layer' || !item.effects?.rim) continue
    const rimFit = fit.layers?.[item.id]?.rim ?? {}
    const d = rimFit.d ?? 0.125
    const e = rimFit.e ?? d / 2
    const maxMiss = rimFit.maxMiss ?? 12

    const S = buildLayerSilhouette(ck, only, item)
    const { shade, light } = buildBands(ck, S, {
      name: `${only}/${item.id}`,
      d,
      e,
      maxMiss,
    })
    const entry: DerivedRim = {}
    const source = `specular-flat/bands (generated, ${DERIVER_VERSION})`
    const regionIds = rimBackdropRegionIds(item)

    if (regionIds.length) {
      const regionPaths = regionIds.map((regionId) => {
        const ref = findSceneShape(scene, regionId)
        return {
          id: regionId,
          path: buildShapePath(ck, ref.shape, ref.transform, `${only}/${item.id}/backdrop:${regionId}`),
        }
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
    if (rimFit.light !== null) {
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
    key: computeDerivedKey(scene, fit, DERIVER_VERSION),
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
