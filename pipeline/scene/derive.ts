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
import { buildBands, mul, xform } from '../specular-flat/bands.mjs'
import { compactPath } from '../specular-flat/compact.mjs'
import { computeDerivedKey, DERIVER_VERSION } from './key.ts'
import type { DerivedData, DerivedRim, FitData, LayerNode, Scene, Transform } from './types.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const PLATFORMS_DIR = join(ROOT, 'platforms')

async function initCanvasKitDirect() {
  const CanvasKitInit = (await import('canvaskit-wasm/full')).default
  const ckPath = import.meta.resolve('canvaskit-wasm/full')
  const binDir = new URL('.', ckPath).pathname
  return CanvasKitInit({ locateFile: (file: string) => binDir + file })
}

function transformToMatrix(t: Transform | undefined): number[] {
  let m = [1, 0, 0, 1, 0, 0]
  if (!t) return m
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

function buildLayerSilhouette(ck: any, layer: LayerNode) {
  let S = new ck.Path()
  const m = transformToMatrix(layer.transform)
  for (const shape of layer.shapes) {
    if (shape.variant === 'flat') continue
    let d: string
    if ('d' in shape) d = shape.d
    else if ('rect' in shape) {
      const [x, y, w, h] = shape.rect
      d = `M${x} ${y}h${w}v${h}h${-w}z`
    } else {
      throw new Error(`layer ${layer.id}: derived shapes cannot be used as rim silhouette input`)
    }
    const raw = ck.Path.MakeFromSVGString(d)
    if (!raw) throw new Error(`layer ${layer.id}: failed to parse SVG path`)
    raw.setFillType(shape.fillRule === 'evenodd' ? ck.FillType.EvenOdd : ck.FillType.Winding)
    const transformed = xform(ck, raw, m)
    raw.delete()
    const union = ck.Path.MakeFromOp(S, transformed, ck.PathOp.Union)
    if (!union) throw new Error(`layer ${layer.id}: silhouette union failed`)
    S.delete()
    transformed.delete()
    S = union
  }
  return S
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

    const S = buildLayerSilhouette(ck, item)
    const { shade, light } = buildBands(ck, S, {
      name: `${only}/${item.id}`,
      d,
      e,
      maxMiss,
    })
    const entry: DerivedRim = {}
    const source = `specular-flat/bands (${DERIVER_VERSION})`
    if (rimFit.shade !== null) {
      entry.shade = {
        d: compactPath(shade.toSVGString()),
        fillRule: shade.getFillType() === ck.FillType.EvenOdd ? 'evenodd' : 'nonzero',
        source,
      }
    }
    if (rimFit.light !== null) {
      entry.light = {
        d: compactPath(light.toSVGString()),
        fillRule: light.getFillType() === ck.FillType.EvenOdd ? 'evenodd' : 'nonzero',
        source,
      }
    }
    rims[item.id] = entry
    S.delete()
    shade.delete()
    light.delete()
    console.log(
      `derived ${only}/${item.id}: shade ${entry.shade?.d.length ?? 0} B, light ${entry.light?.d.length ?? 0} B`,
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
