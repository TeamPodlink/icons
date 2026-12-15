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

/**
 * One transform, or several applied left to right as written in SVG
 * (e.g. `translate(16 16) scale(.996) translate(-16 -16)` is three steps).
 */
export type TransformSpec = Transform | readonly Transform[]

/** [offset, color] or [offset, color, opacity]. */
export type GradientStop =
  | readonly [number, string]
  | readonly [number, string, number]

type GradientPaintFields = {
  id?: string
  units?: 'userSpaceOnUse' | 'objectBoundingBox'
  /** Element fill-opacity / stroke-opacity applied with this gradient (not part of the gradient def). */
  opacity?: number
}

export type LinearGradientPaint = GradientPaintFields & {
  kind: 'linear'
  /** SVG defaults x1, y1 and y2 to zero. Keep x2 explicit since its default is 100%. */
  x1?: number
  y1?: number
  x2: number
  y2?: number
  stops: readonly GradientStop[]
}

/** A `<radialGradient>`; `transform` becomes its gradientTransform. */
export type RadialGradientPaint = GradientPaintFields & {
  kind: 'radial'
  cx: number
  cy: number
  r: number
  transform?: TransformSpec
} & (
  | {
      stops: readonly GradientStop[]
      stopsFrom?: never
    }
  | {
      /** Fit paint name (with an explicit `id`) whose stops this gradient shares via href. */
      stopsFrom: string
      stops?: never
    }
)

export type SolidPaint = {
  kind: 'solid'
  color: string
  opacity?: number
}

export type Paint = string | SolidPaint | LinearGradientPaint | RadialGradientPaint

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

export type FillRule = 'evenodd' | 'nonzero'
export type GeometryVariant = 'both' | 'glass' | 'flat'

export type PathGeometry =
  | { d: string }
  | { rect: readonly [number, number, number, number] }
  | { derived: string }

/** A `<circle>` element: [cx, cy, r]. */
export type CircleGeometry = { circle: readonly [cx: number, cy: number, radius: number] }

/** An `<ellipse>` element: [cx, cy, rx, ry]. Chrome rasterizes it differently from arc paths. */
export type EllipseGeometry = { ellipse: readonly [cx: number, cy: number, rx: number, ry: number] }

/**
 * A `<rect>` element: [x, y, width, height]. Chrome antialiases it differently
 * from the same rectangle as a path (`rect`), so a source drawn with `<rect>`
 * keeps it to stay pixel-identical. Rims and keys read it as the `rect` path.
 */
export type RectElementGeometry = { rectElement: readonly [x: number, y: number, width: number, height: number] }

export type ShapeStroke = {
  paint: PaintSource
  width: number
  lineCap?: 'butt' | 'round' | 'square'
  lineJoin?: 'miter' | 'round' | 'bevel'
}

type ArtworkPath = {
  d: string
  /** Holes in the glass silhouette that the flat renders as separate, filled paths. */
  cutouts?: readonly { d: string; fill: string }[]
}

export type ShapeNode = (
  | ArtworkPath
  | Exclude<PathGeometry, { d: string }>
  | CircleGeometry
  | EllipseGeometry
  | RectElementGeometry
) & {
  /** Optional semantic identifier (referenced by rim.shapes or rim.backdropRegions). */
  id?: string
  fill: VariantPaint
  fillRule?: FillRule
  variant?: GeometryVariant
  /** Transform on the shape element itself (inside the layer/group transform). */
  transform?: TransformSpec
  /** Replace the shape transform for flat, or remove it with null (emits data-flat-transform). */
  flatTransform?: TransformSpec | null
  stroke?: ShapeStroke
  /** Paints layered over `fill` on the same `d`: one shared path in defs, one `<use>` per paint. */
  overlays?: readonly PaintSource[]
  /**
   * Flat-variant path data replacing `d` (emits data-flat-d). For glass
   * geometry refit to a Liquid Glass master while the flat keeps the drawn
   * construction. Rim derivation reads the glass `d`.
   */
  flatD?: string
}

export type ClipSpec = {
  id: string
  shape: (PathGeometry | CircleGeometry | EllipseGeometry) & { fillRule?: FillRule }
}

export type MaskSpec = {
  id: string
  bounds: readonly [number, number, number, number]
  maskType?: 'alpha' | 'luminance'
} & (
  | {
      shape: PathGeometry & {
        fill?: string
        fillRule?: FillRule
      }
    }
  | {
      /** Mask by an earlier layer's artwork (`<use>` of its material group; the layer needs shadow or fade). */
      layer: string
    }
)

export type RimEffect =
  | boolean
  | {
      /** Shape ids in this layer that form the rim silhouette (default: all non-flat shapes). */
      shapes?: readonly string[]
      /** Shape ids (back to front) that partition the outside shade band into backdrop regions. */
      backdropRegions?: readonly string[]
      /** Imported path keys for extra bands in derived.paths. */
      insideShade?: string
      edgeLight?: string
    }

export type LayerEffects = {
  shadow?: boolean
  fade?: boolean
  rim?: RimEffect
  translucentEdge?: boolean
}

export type LayerNode = {
  kind: 'layer'
  /** Short semantic layer identifier (keys into fit.layers and derived.rims). */
  id: string
  /** Optional SVG id on the inner artwork group (e.g. "pocketcasts-glyph"). */
  groupId?: string
  /** Optional group opacity applied to the layer's artwork (both variants). */
  opacity?: number
  transform?: TransformSpec
  /** Apply shadow and fade inside `transform`, so their fit values are in layer units. */
  localEffects?: boolean
  /** Artwork-local mask or clip, also applied before casting the shadow. */
  mask?: MaskSpec
  clip?: ClipSpec
  shapes: readonly ShapeNode[]
  effects?: LayerEffects
}

export type MaskedGroupNode = {
  kind: 'group'
  id?: string
  /** Set to null to strip `id` in the flat variant (emits data-flat-id=""). */
  flatId?: string | null
  variant?: GeometryVariant
  transform?: TransformSpec
  mask?: MaskSpec | { glass?: MaskSpec; flat?: MaskSpec }
  clip?: ClipSpec
  /** Apply a Gaussian blur filter from fit.groups[id].blur around the group's shapes. */
  blur?: boolean
  /** Artwork filter id in fit.filters, optionally selected per facet. */
  filter?: string | { glass?: string; flat?: string }
} & (
  | { shapes: readonly ShapeNode[]; children?: never }
  | { shapes?: never; children: readonly (ShapeNode | MaskedGroupNode)[] }
)

/**
 * A vendored official SVG (e.g. a brand's own shaded artwork),
 * with its ids prefixed and its root attributes moved onto a wrapper group.
 */
export type ArtworkNode = {
  kind: 'artwork'
  /** File path relative to platforms/<id>/. */
  file: string
  /** Prefix for every id in the file (`<prefix>-<id>`). */
  idPrefix: string
  variant?: GeometryVariant
  transform?: TransformSpec
  /** 'blur' removes every feGaussianBlur, and any filter that then does nothing. */
  dropFilters?: 'blur'
  /** Reviewed centerlines, keyed by the first 16 hex digits of SHA-256 of the source path tag. */
  roundStrokes?: Readonly<Record<string, { d: string; width: number }>>
}

export type SceneItem = LayerNode | MaskedGroupNode | ArtworkNode

export type Scene = {
  id: string
  viewBox?: string
  note?: string
  plate: VariantPaint
  items: readonly SceneItem[]
  /** Source item IDs for derived.paths. Defaults to the rim inputs. */
  derivedPathInputs?: readonly string[]
}

// ───────────────────────── fit.json types ─────────────────────────

export type DropShadowFit = {
  kind: 'drop'
  sigma: number
  dx?: number
  dy: number
  color?: string
  opacity: number
  bounds?: readonly [number, number, number, number]
  /** Filter color-interpolation-filters (default: unset, i.e. linearRGB). */
  colorInterpolation?: 'sRGB' | 'linearRGB'
  /** Cut the shadow out under the layer's own silhouette (a faded layer would show it through). */
  knockout?: boolean
}

export type RimShadowFit = {
  kind: 'rim'
  rimSigma: number
  sigma: number
  dy: number
  color?: string
  opacity: number
  bounds?: readonly [number, number, number, number]
  /** Filter color-interpolation-filters (default: unset, i.e. linearRGB). */
  colorInterpolation?: 'sRGB' | 'linearRGB'
  /** Cut the shadow out under the layer's own silhouette (a faded layer would show it through). */
  knockout?: boolean
}

export type ChromaticShadowFit = {
  kind: 'chromatic'
  sigma: number
  dy: number
  rgbScale: number
  opacity: number
  /** Filter bounds as percentages of the painted artwork's bounding box. */
  bounds: readonly [number, number, number, number]
}

export type ShadowFit = DropShadowFit | RimShadowFit | ChromaticShadowFit

export type FadeFit = {
  y1: number
  y2: number
  maskType?: 'alpha' | 'luminance'
  /** userSpaceOnUse mask region and ramp rect [x, y, width, height] (default [0, 0, 32, 32]). */
  bounds?: readonly [number, number, number, number]
  /** [offset, stopOpacity] pairs. */
  stops: readonly (readonly [number, number])[]
}

/** A tinted, blurred inset on a translucent glass layer. Dimensions are in viewBox units. */
export type TranslucentEdgeFit = {
  sigma: number
  dy?: number
  paint: Paint
}

export type BlurFit = {
  sigma: number
  /** userSpaceOnUse filter region [x, y, width, height] (default [0, 0, 32, 32]). */
  bounds?: readonly [number, number, number, number]
  /** Filter color-interpolation-filters (default: unset, i.e. linearRGB). */
  colorInterpolation?: 'sRGB' | 'linearRGB'
}

/** Filters intrinsic to the artwork (e.g. Queue emboss, Tunestr Figma filters, JioSaavn halos). */
export type ArtworkFilterFit =
  | DropShadowFit
  | {
      kind: 'inset'
      /** Bounding-box fractions [x, y, width, height]. */
      bounds: readonly [number, number, number, number]
      shadows: readonly { color: string; opacity?: number; sigma: number; dy: number }[]
    }
  | ({
      /** User-space [x, y, width, height]. */
      bounds: readonly [number, number, number, number]
      offset: readonly [dx: number, dy: number]
      opacity: number
    } & (
      | { kind: 'hardAlphaDrop'; sigma: number }
      | { kind: 'hardAlphaHighlight' }
    ))

export type RimFit = {
  /** Band width in 32-unit viewBox coordinates (default 0.125 = 4 px of 1024). */
  d?: number
  /** Cross-axis margin in 32-unit coordinates (default d / 2). */
  e?: number
  /** Bitmap check tolerance in 3x3 blocks at 64 px/unit (default 12). */
  maxMiss?: number
  /** Path fitting limits in viewBox units and output precision in decimal places. */
  compact?: { tol?: number; bias?: number; prec?: number }
  /** Backdrop description for rim derivation (e.g. "plate"). */
  backdrop?: string
  /** Paint for the outside shade band (null disables shade). */
  shade?: Paint | null
  /** Per-region shade paints keyed by backdropRegion shape id (null skips that region). */
  shadeRegions?: Record<string, Paint | null>
  /**
   * Paint for the inside light band (null disables light). A list paints
   * several light bands in order; derived.rims.<id>.light is then a list of
   * the same length.
   */
  light?: Paint | null | readonly Paint[]
  /** Paints for supplemental imported bands. */
  insideShade?: Paint
  edgeLight?: Paint
}

export type LayerFit = {
  shadow?: ShadowFit
  fade?: FadeFit
  rim?: RimFit
  translucentEdge?: TranslucentEdgeFit
}

export type FitData = {
  paints?: Record<string, Paint>
  layers?: Record<string, LayerFit>
  groups?: Record<string, { blur: BlurFit }>
  filters?: Record<string, ArtworkFilterFit>
}

// ───────────────────────── derived.json types ─────────────────────────

export type DerivedPath = {
  d: string
  fillRule?: FillRule
  source: string
}

export type DerivedRim = {
  shade?: DerivedPath
  shadeRegions?: Record<string, DerivedPath>
  light?: DerivedPath | readonly DerivedPath[]
}

export type DerivedData = {
  key: string
  deriverVersion: string
  rims?: Record<string, DerivedRim>
  paths?: Record<string, DerivedPath>
}

// ───────────────────────── authoring helpers ─────────────────────────

/** Return the compound path shared by the glass renderer and rim deriver. */
export function glassGeometry(shape: ShapeNode): ShapeNode {
  if (!('d' in shape) || !shape.cutouts?.length) return shape
  const { cutouts, ...artwork } = shape
  const holes = cutouts.map(({ d }) => (/^\s*m/.test(d) ? `M0 0 ${d}` : d))
  return { ...artwork, d: [shape.d, ...holes].join(' '), fillRule: 'evenodd' }
}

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
