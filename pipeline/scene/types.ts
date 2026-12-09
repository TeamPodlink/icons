/**
 * Scene-source types and small authoring helpers.
 *
 * Erasable TypeScript only (no enums, namespaces, parameter properties, or JSX)
 * so Node can import platform scene.ts files directly via native type stripping.
 */

export type Transform = {
  translate?: readonly [number, number]
  scale?: number | readonly [number, number]
  rotate?: number | readonly [number, number, number]
  matrix?: readonly [number, number, number, number, number, number]
}

/** [offset, color] or [offset, color, opacity]. */
export type GradientStop =
  | readonly [number, string]
  | readonly [number, string, number]

export type LinearGradientPaint = {
  kind: 'linear'
  id?: string
  x1: number
  y1: number
  x2: number
  y2: number
  units?: 'userSpaceOnUse' | 'objectBoundingBox'
  stops: readonly GradientStop[]
}

export type SolidPaint = {
  kind: 'solid'
  color: string
  opacity?: number
}

export type Paint = string | SolidPaint | LinearGradientPaint

export type FitPaintRef = {
  fit: string
  /** Explicit SVG gradient id (e.g. "apple-ring1", "apple-refraction-outer"). */
  id?: string
}

export type PaintSource = Paint | FitPaintRef

export type VariantPaint =
  | PaintSource
  | {
      glass: PaintSource
      flat: PaintSource
    }

export type PathGeometry =
  | { d: string }
  | { rect: readonly [number, number, number, number] }
  | { derived: string }

export type ShapeNode = PathGeometry & {
  /** Optional semantic identifier (referenced by rim.shapes or rim.backdropRegions). */
  id?: string
  fill: VariantPaint
  fillRule?: 'evenodd' | 'nonzero'
  variant?: 'both' | 'glass' | 'flat'
}

export type MaskSpec = {
  id: string
  bounds: readonly [number, number, number, number]
  maskType?: 'alpha' | 'luminance'
  shape: PathGeometry & {
    fill?: string
    fillRule?: 'evenodd' | 'nonzero'
  }
}

export type RimEffect =
  | boolean
  | {
      /** Shape ids in this layer that form the rim silhouette (default: all non-flat shapes). */
      shapes?: readonly string[]
      /** Shape ids (back to front) that partition the outside shade band into backdrop regions. */
      backdropRegions?: readonly string[]
    }

export type LayerEffects = {
  shadow?: boolean
  fade?: boolean
  rim?: RimEffect
}

export type LayerNode = {
  kind: 'layer'
  /** Short semantic layer identifier (keys into fit.layers and derived.rims). */
  id: string
  /** Optional SVG id on the inner artwork group (e.g. "pocketcasts-glyph"). */
  groupId?: string
  /** Optional group opacity applied to the layer's artwork (both variants). */
  opacity?: number
  transform?: Transform
  shapes: readonly ShapeNode[]
  effects?: LayerEffects
}

export type MaskedGroupNode = {
  kind: 'group'
  id?: string
  /** Set to null to strip `id` in the flat variant (emits data-flat-id=""). */
  flatId?: string | null
  variant?: 'both' | 'glass' | 'flat'
  transform?: Transform
  mask?: MaskSpec | { glass?: MaskSpec; flat?: MaskSpec }
  shapes: readonly ShapeNode[]
}

export type SceneItem = LayerNode | MaskedGroupNode

export type Scene = {
  id: string
  viewBox?: string
  note?: string
  plate: VariantPaint
  items: readonly SceneItem[]
}

// ───────────────────────── fit.json types ─────────────────────────

export type DropShadowFit = {
  kind: 'drop'
  sigma: number
  dy: number
  color?: string
  opacity: number
  bounds?: readonly [number, number, number, number]
}

export type RimShadowFit = {
  kind: 'rim'
  rimSigma: number
  sigma: number
  dy: number
  color?: string
  opacity: number
  bounds?: readonly [number, number, number, number]
}

export type ShadowFit = DropShadowFit | RimShadowFit

export type FadeFit = {
  y1: number
  y2: number
  maskType?: 'alpha' | 'luminance'
  /** [offset, stopOpacity] pairs. */
  stops: readonly (readonly [number, number])[]
}

export type RimFit = {
  /** Band width in 32-unit viewBox coordinates (default 0.125 = 4 px of 1024). */
  d?: number
  /** Cross-axis margin in 32-unit coordinates (default d / 2). */
  e?: number
  /** Bitmap check tolerance in 3x3 blocks at 64 px/unit (default 12). */
  maxMiss?: number
  /** Backdrop description for rim derivation (e.g. "plate"). */
  backdrop?: string
  /** Paint for the outside shade band (null disables shade). */
  shade?: Paint | null
  /** Per-region shade paints keyed by backdropRegion shape id (null skips that region). */
  shadeRegions?: Record<string, Paint | null>
  /** Paint for the inside light band (null disables light). */
  light?: Paint | null
}

export type LayerFit = {
  shadow?: ShadowFit
  fade?: FadeFit
  rim?: RimFit
}

export type FitData = {
  paints?: Record<string, Paint>
  layers?: Record<string, LayerFit>
}

// ───────────────────────── derived.json types ─────────────────────────

export type DerivedPath = {
  d: string
  fillRule?: 'evenodd' | 'nonzero'
  source: string
}

export type DerivedRim = {
  shade?: DerivedPath
  shadeRegions?: Record<string, DerivedPath>
  light?: DerivedPath
}

export type DerivedData = {
  key: string
  deriverVersion: string
  rims?: Record<string, DerivedRim>
  paths?: Record<string, DerivedPath>
}

// ───────────────────────── authoring helpers ─────────────────────────

export function verticalGradient(
  y1: number,
  y2: number,
  stops: readonly GradientStop[],
  id?: string,
): LinearGradientPaint {
  return {
    kind: 'linear',
    ...(id !== undefined ? { id } : {}),
    x1: 0,
    y1,
    x2: 0,
    y2,
    units: 'userSpaceOnUse',
    stops,
  }
}

export function fitPaint(fit: string, id?: string): FitPaintRef {
  return id !== undefined ? { fit, id } : { fit }
}
