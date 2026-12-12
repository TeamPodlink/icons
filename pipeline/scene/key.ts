import { createHash } from 'node:crypto'
import { resolveGlassPaint, resolveOutline } from './compiler.ts'
import { glassGeometry } from './types.ts'
import type {
  ClipSpec,
  DerivedData,
  FitData,
  LayerNode,
  MaskedGroupNode,
  Scene,
  ShapeNode,
  TransformSpec,
} from './types.ts'

type PathInputs = Pick<DerivedData, 'paths'>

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
      return glassGeometry(found)
    })
  }
  return layer.shapes.filter((s) => s.variant !== 'flat').map(glassGeometry)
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
): { shape: ShapeNode; transform?: TransformSpec } {
  const matches: { shape: ShapeNode; transform?: TransformSpec }[] = []
  function visit(item: LayerNode | MaskedGroupNode, parent?: TransformSpec): void {
    const transform =
      parent && item.transform ? [parent, item.transform].flat() : (parent ?? item.transform)
    const children = item.kind === 'layer' ? item.shapes : (item.children ?? item.shapes)
    for (const child of children) {
      if ('kind' in child) {
        visit(child, transform)
      } else if (child.id === shapeId) {
        if (matches.length) {
          throw new Error(`${scene.id}: duplicate shape id "${shapeId}"`)
        }
        matches.push({ shape: glassGeometry(child), transform })
      }
    }
  }
  for (const item of scene.items) if (item.kind !== 'artwork') visit(item)
  const [match] = matches
  if (!match) {
    throw new Error(`${scene.id}: unknown backdrop region shape "${shapeId}"`)
  }
  return match
}

function strokeGeometryInput(shape: ShapeNode) {
  if (!shape.stroke) return undefined
  return {
    width: shape.stroke.width,
    lineCap: shape.stroke.lineCap,
    lineJoin: shape.stroke.lineJoin,
    fillNone: shape.fill === 'none' ? true : undefined,
  }
}

function shapeGeometryInput(shape: ShapeNode, derived: PathInputs, context: string) {
  // Optional fields are omitted when absent, so keys of scenes that do not use
  // them stay unchanged.
  const stroke = strokeGeometryInput(shape)
  if ('d' in shape) {
    return { d: shape.d, fillRule: shape.fillRule ?? 'nonzero', transform: shape.transform, stroke }
  }
  if ('rect' in shape) {
    return { rect: shape.rect, fillRule: shape.fillRule ?? 'nonzero', transform: shape.transform, stroke }
  }
  if ('circle' in shape) {
    return { circle: shape.circle, transform: shape.transform, stroke }
  }
  if ('ellipse' in shape) {
    return { ellipse: shape.ellipse, transform: shape.transform, stroke }
  }
  return { ...resolveOutline(shape, derived, context), transform: shape.transform, stroke }
}

function clipGeometryInput(clip: ClipSpec | undefined, derived: PathInputs, context: string) {
  if (!clip) return undefined
  const s = clip.shape
  if ('d' in s) return { d: s.d, clipRule: s.fillRule ?? 'nonzero' }
  if ('rect' in s) return { rect: s.rect, clipRule: s.fillRule ?? 'nonzero' }
  if ('circle' in s) return { circle: s.circle }
  if ('ellipse' in s) return { ellipse: s.ellipse }
  return resolveOutline(s, derived, context)
}

export function findMaskLayer(scene: Scene, owner: LayerNode, id: string): LayerNode {
  const layer = scene.items
    .slice(0, scene.items.indexOf(owner))
    .find((item): item is LayerNode => item.kind === 'layer' && item.id === id)
  if (!layer || !(layer.effects?.shadow || layer.effects?.fade)) {
    throw new Error(`${scene.id}: mask references layer "${id}", which must come earlier and have shadow or fade`)
  }
  return layer
}

function layerMaskInput(scene: Scene, layer: LayerNode, fit: FitData, derived: PathInputs): unknown {
  const mask = layer.mask
  if (!mask) return undefined
  const context = `${scene.id}/layer:${layer.id}/mask:${mask.id}`
  const { bounds, maskType } = mask
  if ('shape' in mask) {
    return { bounds, maskType, shape: resolveOutline(mask.shape, derived, context), fill: mask.shape.fill }
  }
  const ref = findMaskLayer(scene, layer, mask.layer)
  return {
    bounds,
    maskType,
    layer: {
      transform: ref.transform,
      opacity: ref.opacity,
      clip: clipGeometryInput(ref.clip, derived, context),
      mask: layerMaskInput(scene, ref, fit, derived),
      shapes: ref.shapes
        .filter((shape) => shape.variant !== 'flat')
        .map((shape) => ({
          geometry: shapeGeometryInput(glassGeometry(shape), derived, context),
          fill: resolveGlassPaint(shape.fill, fit, context),
          stroke: shape.stroke && {
            width: shape.stroke.width,
            lineCap: shape.stroke.lineCap,
            lineJoin: shape.stroke.lineJoin,
            paint: resolveGlassPaint(shape.stroke.paint, fit, context),
          },
        })),
    },
  }
}

/**
 * Extract only the inputs derive.ts actually consumes:
 * - artwork paths, transforms, clips and masks of rim-bearing layers
 * - rim parameters (d, e, maxMiss, compaction, enabled flags)
 * - backdrop inputs (backdrop label and backdropRegion geometries/transforms)
 * - deriverVersion
 *
 * Excludes material paints, shadows and fades. Artwork used as a mask supplies its own paint.
 */
export function extractDeriveInputs(
  scene: Scene,
  fit: FitData,
  deriverVersion = DERIVER_VERSION,
  derived: PathInputs = {},
) {
  const layers = []
  for (const item of scene.items) {
    if (item.kind !== 'layer' || !item.effects?.rim) continue
    const rimFit = fit.layers?.[item.id]?.rim ?? {}
    const d = rimFit.d ?? 0.125
    const e = rimFit.e ?? d / 2
    const maxMiss = rimFit.maxMiss ?? 12
    const shapes = rimTargetShapes(item).map((s) =>
      shapeGeometryInput(s, derived, `${scene.id}/layer:${item.id}`),
    )
    const backdropRegions = rimBackdropRegionIds(item).map((regionId) => {
      const ref = findSceneShape(scene, regionId)
      return {
        id: regionId,
        transform: ref.transform ?? null,
        // Invalidate only partitions previously made from a stroke's centerline.
        strokeCoverage: ref.shape.stroke ? 'painted' : undefined,
        shape: shapeGeometryInput(ref.shape, derived, `${scene.id}/layer:${item.id}/backdrop:${regionId}`),
        enabled: rimFit.shadeRegions?.[regionId] !== null,
      }
    })
    const clip = clipGeometryInput(item.clip, derived, `${scene.id}/layer:${item.id}`)
    layers.push({
      id: item.id,
      transform: item.transform ?? null,
      ...(clip ? { clip } : {}),
      mask: layerMaskInput(scene, item, fit, derived),
      shapes,
      backdropRegions,
      rim: {
        d,
        e,
        maxMiss,
        compact: rimFit.compact,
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
  deriverVersion = DERIVER_VERSION,
  derived: PathInputs = {},
): string {
  return hashInputs(extractDeriveInputs(scene, fit, deriverVersion, derived))
}

function collectSourceShapes(
  item: LayerNode | MaskedGroupNode,
  derived: PathInputs,
  id: string,
  parent?: TransformSpec,
): unknown[] {
  const transform: TransformSpec | undefined =
    parent && item.transform ? [parent, item.transform].flat() : (parent ?? item.transform)
  const children = item.kind === 'layer' ? item.shapes : (item.children ?? item.shapes)
  const out: unknown[] = []
  for (const child of children) {
    if ('kind' in child) {
      out.push(...collectSourceShapes(child, derived, id, transform))
    } else if (child.variant !== 'flat' && !('derived' in child)) {
      const glass = glassGeometry(child)
      const mergedTransform: TransformSpec | undefined =
        parent && transform
          ? glass.transform
            ? [transform, glass.transform].flat()
            : transform
          : glass.transform
      out.push(shapeGeometryInput({ ...glass, transform: mergedTransform }, derived, id))
    }
  }
  return out
}

/** Externally derived paths can declare their own source items. */
export function computeDerivedPathKey(scene: Scene, derived: PathInputs, rimKey: string): string {
  if (!scene.derivedPathInputs?.length) return rimKey
  const sources = scene.derivedPathInputs.map((id) => {
    const item = scene.items.find(
      (entry): entry is LayerNode | MaskedGroupNode => entry.kind !== 'artwork' && entry.id === id,
    )
    if (!item) throw new Error(`${scene.id}: unknown derived path source item "${id}"`)
    return {
      id,
      transform: item.transform,
      clip: clipGeometryInput(item.clip, derived, id),
      shapes: collectSourceShapes(item, derived, id),
    }
  })
  return hashInputs(sources)
}

function hashInputs(inputs: unknown): string {
  return createHash('sha256')
    .update(canonicalize(inputs))
    .digest('hex')
}
