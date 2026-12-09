import { createHash } from 'node:crypto'
import type { FitData, LayerNode, Scene, ShapeNode, Transform } from './types.ts'

/** Bump when derive.ts geometry generation changes. */
export const DERIVER_VERSION = 'scene-derive-v1'

/** Deterministic JSON serialization with sorted object keys. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return '[' + value.map((v) => (v === undefined ? 'null' : canonicalize(v))).join(',') + ']'
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort()
  return '{' + keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`).join(',') + '}'
}

/** Shapes in a rim-bearing layer that form its specular rim silhouette. */
export function rimTargetShapes(layer: LayerNode): readonly ShapeNode[] {
  const rim = layer.effects?.rim
  if (typeof rim === 'object' && rim.shapes) {
    return rim.shapes.map((shapeId) => {
      const found = layer.shapes.find((s) => s.id === shapeId)
      if (!found) {
        throw new Error(`layer ${layer.id}: rim.shapes references unknown shape "${shapeId}"`)
      }
      if (found.variant === 'flat') {
        throw new Error(`layer ${layer.id}: rim.shapes cannot reference flat-only shape "${shapeId}"`)
      }
      return found
    })
  }
  return layer.shapes.filter((s) => s.variant !== 'flat')
}

/** Backdrop region shape ids (back to front) declared on a layer's rim effect. */
export function rimBackdropRegionIds(layer: LayerNode): readonly string[] {
  const rim = layer.effects?.rim
  return typeof rim === 'object' && rim.backdropRegions ? rim.backdropRegions : []
}

/** Resolve a named shape anywhere in the scene together with its enclosing transform. */
export function findSceneShape(
  scene: Scene,
  shapeId: string,
): { shape: ShapeNode; transform?: Transform } {
  let match: { shape: ShapeNode; transform?: Transform } | null = null
  for (const item of scene.items) {
    for (const shape of item.shapes) {
      if (shape.id !== shapeId) continue
      if (match) {
        throw new Error(`${scene.id}: duplicate shape id "${shapeId}"`)
      }
      match = { shape, transform: item.transform }
    }
  }
  if (!match) {
    throw new Error(`${scene.id}: unknown backdrop region shape "${shapeId}"`)
  }
  return match
}

function shapeGeometryInput(shape: ShapeNode, context: string) {
  if ('d' in shape) {
    return { d: shape.d, fillRule: shape.fillRule ?? 'nonzero' }
  }
  if ('rect' in shape) {
    return { rect: shape.rect, fillRule: shape.fillRule ?? 'nonzero' }
  }
  throw new Error(`${context}: derived shapes cannot be used as rim geometry input`)
}

/**
 * Extract only the inputs derive.ts actually consumes:
 * - artwork paths/transforms of rim-bearing layers
 * - rim parameters (d, e, maxMiss, enabled flags)
 * - backdrop inputs (backdrop label and backdropRegion geometries/transforms)
 * - deriverVersion
 *
 * Excludes all paints, shadow parameters, fade ramps, opacity, and non-geometry metadata.
 */
export function extractDeriveInputs(
  scene: Scene,
  fit: FitData,
  deriverVersion: string = DERIVER_VERSION,
) {
  const layers = []
  for (const item of scene.items) {
    if (item.kind !== 'layer' || !item.effects?.rim) continue
    const rimFit = fit.layers?.[item.id]?.rim ?? {}
    const d = rimFit.d ?? 0.125
    const e = rimFit.e ?? d / 2
    const maxMiss = rimFit.maxMiss ?? 12
    const shapes = rimTargetShapes(item).map((s) =>
      shapeGeometryInput(s, `${scene.id}/layer:${item.id}`),
    )
    const backdropRegions = rimBackdropRegionIds(item).map((regionId) => {
      const ref = findSceneShape(scene, regionId)
      return {
        id: regionId,
        transform: ref.transform ?? null,
        shape: shapeGeometryInput(ref.shape, `${scene.id}/layer:${item.id}/backdrop:${regionId}`),
        enabled: rimFit.shadeRegions?.[regionId] !== null,
      }
    })
    layers.push({
      id: item.id,
      transform: item.transform ?? null,
      shapes,
      backdropRegions,
      rim: {
        d,
        e,
        maxMiss,
        backdrop: rimFit.backdrop ?? null,
        shadeEnabled: rimFit.shade !== null,
        lightEnabled: rimFit.light !== null,
      },
    })
  }
  return { deriverVersion, layers }
}

/** Geometry-scoped content-addressed lock key covering only derive.ts inputs. */
export function computeDerivedKey(
  scene: Scene,
  fit: FitData,
  deriverVersion: string = DERIVER_VERSION,
): string {
  return createHash('sha256')
    .update(canonicalize(extractDeriveInputs(scene, fit, deriverVersion)))
    .digest('hex')
}
